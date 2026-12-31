// Gives the phone tests the code from the newest email to an address, like somebody who looks into the mailbox.
// Without a mail account, the API writes its emails into a folder. GET /?to=<address>&count=<how many codes so far>
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { setTimeout as wait } from "node:timers/promises";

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

createServer(async (request, response) => {
  const { searchParams } = new URL(request.url, "http://localhost");
  for (let second = 0; second < 20; second++) {
    const codes = codesFor(searchParams.get("to"));
    if (codes.length >= Number(searchParams.get("count"))) return response.end(codes.at(-1));
    await wait(1_000);
  }
  response.writeHead(404).end("No email came");
}).listen(3002);
