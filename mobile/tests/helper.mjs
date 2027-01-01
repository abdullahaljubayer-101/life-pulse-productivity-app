// Helps the phone tests with everything that is not on the phone. Each address of http://localhost:3002 is one thing:
//
//   /code?to=<email>&count=<number>  The code from the newest email, like somebody who looks into the mailbox
//   /internet?is=on|off|cut|full     What becomes of the requests of the phone, see below
//   /account                         Makes an account with a few plans
//   /email                           The email of this account
//   /web?do=<name>                   Changes something in that account, like on the website
//
// The phone asks port 3001, and this file passes it on to the API. So the internet can stop without a button on the phone.
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createServer, request as askApi } from "node:http";
import { connect, createServer as createTcpServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { fullAccount } from "./full-account.mjs";

const apiPort = Number(process.env.API_PORT);
const api = `http://127.0.0.1:${apiPort}/api`;

// The internet of the phone. With "cut", a request still arrives, and then the line is dead before the answer. With "full",
// the person has as many plans as the API allows. Nobody can add so many in one test, so they come from here.
let internet = "on";
let cutCount = 0;
const lines = new Set();
createTcpServer((phone) => {
  if (internet === "off") return phone.destroy();
  const server = connect(internet === "full" ? fullPort : apiPort, "127.0.0.1");
  lines.add(phone);
  phone.on("close", () => {
    lines.delete(phone);
    server.destroy();
  });
  server.on("close", () => phone.destroy());
  for (const line of [phone, server]) line.on("error", () => line.destroy());
  phone.pipe(server);
  server.on("data", (answer) => {
    if (internet !== "cut") return void phone.write(answer);
    cutCount += 1;
    phone.destroy();
  });
}).listen(3001);

const fullPort = 3004;
createServer((request, response) => {
  if (request.url !== "/api/sync") {
    const { method, url: path, headers } = request;
    const passedOn = askApi({ host: "127.0.0.1", port: apiPort, method, path, headers }, (answer) => {
      response.writeHead(answer.statusCode, answer.headers);
      answer.pipe(response);
    });
    passedOn.on("error", () => response.destroy());
    request.pipe(passedOn);
    return;
  }
  let text = "";
  request.on("data", (part) => (text += part));
  request.on("end", () => {
    const { cursor, changes } = JSON.parse(text);
    const answer = fullAccount(new Date().toISOString().slice(0, 10));
    const none = Object.fromEntries(Object.keys(answer.rows).map((kind) => [kind, []]));
    response.setHeader("content-type", "application/json");
    const results = changes.map(({ id }) => ({ id, result: "saved" }));
    response.end(JSON.stringify(cursor ? { ...answer, results, rows: none, isWhole: false } : { ...answer, results }));
  });
}).listen(fullPort, "127.0.0.1");

async function setInternet(is) {
  if (is !== internet) {
    internet = is;
    cutCount = 0;
    // The lines that are open already would go on.
    for (const line of lines) line.destroy();
  }
  // Maestro does not wait long for an answer, so it asks again when nothing was cut until then.
  for (let second = 0; is === "cut" && cutCount === 0; second++) {
    if (second === 15) return "nothing yet";
    await wait(1_000);
  }
  return is;
}

const folder = new URL("../../backend/.emails/", import.meta.url);
function codesFor(address) {
  try {
    const files = readdirSync(folder).filter((name) => name.endsWith(".json")).sort();
    return files
      .map((name) => JSON.parse(readFileSync(new URL(name, folder), "utf8")))
      .filter(({ to, subject }) => to === address && /^\d{6} /.test(subject))
      .map(({ subject }) => subject.slice(0, 6));
  } catch {
    // The folder comes with the first email.
    return [];
  }
}
async function readCode(address, count) {
  for (let second = 0; second < 20; second++) {
    const codes = codesFor(address);
    if (codes.length >= count) return codes.at(-1);
    await wait(1_000);
  }
  throw new Error("No email came");
}

// The same person in a browser.
const password = "right password 1";
let email = "";
let cookie = "";
async function ask(method, path, body) {
  const answer = await fetch(`${api}${path}`, {
    method,
    headers: { "x-life-pulse": "1", cookie, ...(body && { "content-type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
  const cookies = answer.headers.getSetCookie().map((line) => line.split(";")[0]);
  if (cookies.length > 0) cookie = cookies.join("; ");
  const text = await answer.text();
  if (!answer.ok) throw new Error(`${method} ${path}: ${answer.status} ${text}`);
  return text && JSON.parse(text);
}
async function makeAccount() {
  email = `offline-${Date.now()}@example.com`;
  cookie = "";
  const { codeId } = await ask("POST", "/auth/sign-up", { name: "Tisha", email });
  const code = await readCode(email, 1);
  await ask("POST", "/auth/sign-up/confirm", { codeId, code, password });
  const { profile } = await ask("GET", "/session");
  await ask("DELETE", "/me/sample-data");
  const day = new Date().toLocaleDateString("en-CA", { timeZone: profile.timeZone });
  for (const title of ["Buy rice", "Old plan"]) await ask("POST", "/todos", { title, dueDay: day, dueTime: "18:00" });
  await ask("POST", "/habits", { name: "Drink water", goal: 8, unit: "glasses" });
}
const todos = () => ask("GET", "/todos").then(({ todos }) => todos);
const habits = () => ask("GET", "/habits").then(({ habits }) => habits);
const byName = (rows, pattern) => {
  const row = rows.find(({ title, name }) => pattern.test(title ?? name));
  if (!row) throw new Error(`There is no ${pattern}`);
  return row;
};

const onTheWeb = {
  /** Other parts of the same things, and the end of one that was changed on the phone. */
  async change() {
    const all = await todos();
    await ask("PATCH", `/todos/${byName(all, /^Buy rice$/).id}`, { priority: "high" });
    await ask("DELETE", `/todos/${byName(all, /^Old plan$/).id}`);
    await ask("POST", "/todos", { title: "From the web" });
    const water = byName(await habits(), /^Drink water$/);
    await ask("POST", `/habits/${water.id}/days/${water.days.at(-1).day}/taps`, { tapId: randomUUID(), add: 1 });
  },
  /** What the server knows, in one line that is easy to compare. */
  async look() {
    const all = (await todos()).map(({ title, priority }) => `${title}${priority === "high" ? " (high)" : ""}`).sort();
    const water = byName(await habits(), /^Drink water$/).days.at(-1).count;
    const { money } = await ask("GET", "/home");
    return `${all.join(", ")}; water ${water}; spent ${money.spent}`;
  },
  /** There is room for 20 habits. */
  async "fill-habits"() {
    for (let count = (await habits()).length; count < 20; count++) await ask("POST", "/habits", { name: `Web ${count}` });
  },
  async "free-habit"() {
    await ask("DELETE", `/habits/${byName(await habits(), /^Web /).id}`);
  },
  async "end-logins"() {
    await ask("POST", "/auth/sign-out-everywhere");
    cookie = "";
    await ask("POST", "/auth/sign-in", { email, password });
  },
};

const jobs = {
  "/code": (given) => readCode(given.get("to"), Number(given.get("count"))),
  "/internet": (given) => setInternet(given.get("is")),
  "/account": makeAccount,
  "/email": () => email,
  "/web": (given) => onTheWeb[given.get("do")](),
};
createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url, "http://localhost");
  try {
    response.end((await jobs[pathname](searchParams)) ?? "done");
  } catch (error) {
    console.error(pathname, error);
    response.writeHead(500).end(String(error));
  }
}).listen(3002);
