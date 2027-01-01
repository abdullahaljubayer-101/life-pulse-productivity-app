// A very small stand-in for Supabase Realtime, only for the iPhone tests. The Macs of GitHub have no Docker, so the real
// server cannot run there. The app itself is the real one, with its own package and its own connection. Android uses the
// real server, see start-api.sh.
import { createHash, createHmac } from "node:crypto";
import { createServer } from "node:http";

const port = 54321;
/** They open nothing but this file. */
export const liveSettings = {
  url: `http://localhost:${port}`,
  secretKey: "secret key of the phone tests",
  jwtSecret: "jwt secret of the phone tests",
  publishableKey: "public key of the phone tests",
};

/** Each phone with the channels that it may hear. */
const phones = new Map();
/** Without internet, the phone hears nothing and cannot connect. */
let isOn = true;
export function setLive(on) {
  isOn = on;
  if (!on) for (const socket of phones.keys()) socket.destroy();
}

/** The channels of a pass, or none when the pass is wrong or over. */
function channelsOf(pass) {
  const [head, body, signature] = String(pass).split(".");
  const right = createHmac("sha256", liveSettings.jwtSecret).update(`${head}.${body}`).digest("base64url");
  if (signature !== right) return [];
  const { exp, life_pulse_channels: channels } = JSON.parse(Buffer.from(body, "base64url").toString());
  return exp * 1000 > Date.now() ? channels : [];
}

/** The API sends here. */
const server = createServer((request, response) => {
  const [, channel, event] = /^\/realtime\/v1\/api\/broadcast\/([^/]+)\/events\/([^/?]+)\?private=true$/.exec(request.url) ?? [];
  if (!channel || request.headers.apikey !== liveSettings.secretKey) return void response.writeHead(403).end();
  let text = "";
  request.on("data", (part) => (text += part));
  request.on("end", () => {
    const topic = `realtime:${decodeURIComponent(channel)}`;
    const message = JSON.stringify([null, null, topic, "broadcast", { type: "broadcast", event: decodeURIComponent(event), payload: JSON.parse(text) }]);
    for (const [socket, topics] of phones) if (topics.has(topic)) write(socket, message);
    response.writeHead(202).end();
  });
});

/** The phones connect here. */
server.on("upgrade", (request, socket) => {
  if (!isOn) return void socket.destroy();
  const answer = createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${answer}\r\n\r\n`);
  phones.set(socket, new Set());
  socket.on("close", () => phones.delete(socket));
  socket.on("error", () => socket.destroy());
  let rest = Buffer.alloc(0);
  socket.on("data", (part) => {
    rest = Buffer.concat([rest, part]);
    for (let frame = readFrame(rest); frame; frame = readFrame(rest)) {
      rest = rest.subarray(frame.size);
      if (frame.kind === 8) socket.end(Buffer.from([0x88, 0]));
      if (frame.kind === 1) hear(socket, JSON.parse(frame.text));
    }
  });
});
export const startLive = () => void server.listen(port);

function hear(socket, [joinRef, ref, topic, event, payload]) {
  const reply = (status, response = {}) => write(socket, JSON.stringify([joinRef, ref, topic, "phx_reply", { status, response }]));
  const topics = phones.get(socket);
  if (event === "phx_join") {
    const mayListen = payload.config?.private && channelsOf(payload.access_token).some((name) => topic === `realtime:${name}`);
    if (!mayListen) return reply("error", { reason: "Unauthorized" });
    topics.add(topic);
    return reply("ok", { postgres_changes: [] });
  }
  if (event === "phx_leave") topics.delete(topic);
  if (event === "phx_leave" || event === "heartbeat") reply("ok");
  // Nobody except the API sends anything, and a new pass needs no answer.
}

/** One text of a phone. A phone always hides its bytes with a mask. */
function readFrame(bytes) {
  if (bytes.length < 2) return null;
  const kind = bytes[0] & 15;
  const short = bytes[1] & 127;
  const start = short < 126 ? 2 : short === 126 ? 4 : 10;
  if (bytes.length < start + 4) return null;
  const length = short < 126 ? short : short === 126 ? bytes.readUInt16BE(2) : Number(bytes.readBigUInt64BE(2));
  const size = start + 4 + length;
  if (bytes.length < size) return null;
  const mask = bytes.subarray(start, start + 4);
  const text = Buffer.from(bytes.subarray(start + 4, size).map((byte, place) => byte ^ mask[place % 4])).toString();
  return { kind, size, text };
}
function write(socket, text) {
  const content = Buffer.from(text);
  const head = content.length < 126 ? Buffer.from([0x81, content.length]) : Buffer.alloc(content.length < 65_536 ? 4 : 10);
  if (head.length > 2) {
    head[0] = 0x81;
    head[1] = head.length === 4 ? 126 : 127;
    if (head.length === 4) head.writeUInt16BE(content.length, 2);
    else head.writeBigUInt64BE(BigInt(content.length), 2);
  }
  socket.write(Buffer.concat([head, content]));
}
