// Helps the phone tests with everything that is not on the phone. Each address of http://localhost:3002 is one thing:
//
//   /code?to=<email>&count=<number>  The code from the newest email, like somebody who looks into the mailbox
//   /internet?is=on|off|cut|full     What becomes of the requests of the phone, see below
//   /account                         Makes an account with a few plans
//   /email                           The email of this account
//   /web?do=<name>                   Changes something in that account, like on the website
//   /rafi?do=<name>&text=<text>      What Rafi does on the web, who is in a group with this account
//
// The phone asks port 3001, and this file passes it on to the API. So the internet can stop without a button on the phone.
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createServer, request as askApi } from "node:http";
import { connect, createServer as createTcpServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { fullAccount } from "./full-account.mjs";
import { setLive, startLive } from "./live-server.mjs";

const apiPort = Number(process.env.API_PORT);
const api = `http://127.0.0.1:${apiPort}/api`;
if (!process.env.TEST_REALTIME_URL) startLive();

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
    setLive(is !== "off");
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

// Two people in a browser. The first one is also on the phone.
const password = "right password 1";
function person(name) {
  let email = "";
  let cookie = "";
  async function ask(method, path, body) {
    const isForm = body instanceof FormData;
    const answer = await fetch(`${api}${path}`, {
      method,
      headers: { "x-life-pulse": "1", cookie, ...(body && !isForm && { "content-type": "application/json" }) },
      body: isForm ? body : body && JSON.stringify(body),
    });
    const cookies = answer.headers.getSetCookie().map((line) => line.split(";")[0]);
    if (cookies.length > 0) cookie = cookies.join("; ");
    const text = await answer.text();
    if (!answer.ok) throw new Error(`${method} ${path}: ${answer.status} ${text}`);
    return text && JSON.parse(text);
  }
  return {
    ask,
    email: () => email,
    async signUp() {
      email = `${name.toLowerCase()}-${Date.now()}@example.com`;
      cookie = "";
      const { codeId } = await ask("POST", "/auth/sign-up", { name, email });
      await ask("POST", "/auth/sign-up/confirm", { codeId, code: await readCode(email, 1), password });
      await ask("DELETE", "/me/sample-data");
    },
    async signIn() {
      cookie = "";
      await ask("POST", "/auth/sign-in", { email, password });
    },
  };
}
const tisha = person("Tisha");
const rafi = person("Rafi");
const { ask } = tisha;
async function makeAccount() {
  await tisha.signUp();
  const { profile } = await ask("GET", "/session");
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
    await tisha.signIn();
  },
};

/** The group of Rafi, and its project with two to-dos. */
let flat = { id: "", projectId: "" };
const inFlat = (method, path, body) => rafi.ask(method, `/groups/${flat.id}${path}`, body);
const messages = async () => (await inFlat("GET", "/messages")).messages;
const byRafi = {
  /** The code with which the phone joins. */
  async invite() {
    await rafi.signUp();
    const { group } = await rafi.ask("POST", "/groups", { name: "Flat 4B" });
    const project = await rafi.ask("POST", "/projects", { name: "Kitchen", groupId: group.id });
    flat = { id: group.id, projectId: project.id };
    for (const title of ["Clean the fridge", "Buy a new lamp"]) await rafi.ask("POST", "/todos", { title, projectId: project.id });
    // So the phone sees at once that somebody is there.
    await inFlat("POST", "/seen");
    return (await inFlat("PUT", "/invite")).code;
  },
  /** For some seconds, and the answer comes at once, so the phone can look. */
  async type() {
    void (async () => {
      for (let time = 0; time < 5; time++) {
        await inFlat("POST", "/typing");
        await wait(3_500);
      }
    })().catch((error) => console.error("type", error));
  },
  write: (text) => inFlat("POST", "/messages", { id: randomUUID(), text }).then(() => "done"),
  async read() {
    const { number } = (await messages()).at(-1);
    await inFlat("PUT", "/read", { number });
  },
  async photo(text) {
    const form = new FormData();
    form.append("id", randomUUID());
    form.append("text", text);
    form.append("photo", new Blob([readFileSync(new URL("photo.jpg", import.meta.url))], { type: "image/jpeg" }), "photo.jpg");
    await inFlat("POST", "/photos", form);
  },
  /** Gives the first to-do with this title to Tisha. */
  async give(title) {
    const { group } = await inFlat("GET", "");
    const { todos } = await rafi.ask("GET", `/projects/${flat.projectId}`);
    await rafi.ask("PATCH", `/todos/${todos.find((one) => one.title === title).id}`, { assigneeId: group.members.find(({ name }) => name === "Tisha").id });
  },
  /** What was written, in one line that is easy to compare. */
  async look() {
    const line = ({ author, text, photo, kind, reactions, isDeleted }) =>
      `${author.name}: ${isDeleted ? "(deleted)" : [text, photo && "(photo)", kind === "todo" && "(to-do)", ...reactions.map(({ emoji }) => emoji)].filter(Boolean).join(" ")}`;
    return (await messages()).filter(({ kind }) => kind !== "notice").map(line).join("; ");
  },
  async remove() {
    const { group } = await inFlat("GET", "");
    await inFlat("DELETE", `/members/${group.members.find(({ name }) => name === "Tisha").id}`);
  },
};

const jobs = {
  "/code": (given) => readCode(given.get("to"), Number(given.get("count"))),
  "/internet": (given) => setInternet(given.get("is")),
  "/account": makeAccount,
  "/email": () => tisha.email(),
  "/web": (given) => onTheWeb[given.get("do")](),
  "/rafi": (given) => byRafi[given.get("do")](given.get("text") ?? ""),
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
