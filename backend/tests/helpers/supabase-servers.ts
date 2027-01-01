import { createHmac } from "node:crypto";
import { createServer, request, type Server } from "node:http";
import { connect as connectTo, type AddressInfo } from "node:net";
import { REALTIME_SUBSCRIBE_STATES, RealtimeClient } from "@supabase/realtime-js";
import { connect } from "../../src/adapters/supabase/client.ts";

/** The servers of Supabase from tests/supabase, started with `npm run supabase`. Without them, their tests are skipped. */
const servers = { auth: process.env.TEST_AUTH_URL, storage: process.env.TEST_STORAGE_URL, realtime: process.env.TEST_REALTIME_URL };
export const hasSupabaseServers = Boolean(servers.auth && servers.storage);

/** The database of the server for live channels, as the person who runs the SQL files of the shared project. */
export const realtimeDatabaseUrl = process.env.TEST_REALTIME_DATABASE_URL;
export const hasRealtimeServer = Boolean(servers.realtime && realtimeDatabaseUrl);

/** The secret is in tests/supabase/compose.yaml and opens nothing but these servers. */
export const testJwtSecret = "only-for-tests-on-this-computer-0123456789";
export const testSecretKey = signToken(testJwtSecret, { role: "service_role", aud: "authenticated" });
export const testPublishableKey = signToken(testJwtSecret, { role: "anon" });

export function signToken(secret: string, content: object): string {
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
  const claims = { exp: Math.floor(Date.now() / 1000) + 3600, ...content };
  const signed = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}`;
  return `${signed}.${createHmac("sha256", secret).update(signed).digest("base64url")}`;
}

/** One server for live channels can serve many projects, and finds them by this name. */
const realtimeHost = "realtime-dev.localhost";

/** In a Supabase project, all servers answer at one address, each below a path of its own. This one does the same. Without a port, it takes a free one. */
export async function startProject(port = 0): Promise<{ url: string; close: () => void }> {
  const server: Server = createServer((incoming, answer) => {
    const [, name, rest] = /^\/(auth|storage|realtime)\/v1(.*)$/.exec(incoming.url ?? "") ?? [];
    if (!name) return void answer.writeHead(404).end();
    const target = servers[name as keyof typeof servers]! + rest;
    const headers = { ...incoming.headers, ...(name === "realtime" && { host: realtimeHost }) };
    const forwarded = request(target, { method: incoming.method, headers }, (reply) => {
      answer.writeHead(reply.statusCode ?? 500, reply.headers);
      reply.pipe(answer);
    });
    incoming.pipe(forwarded);
  });
  server.on("upgrade", (incoming, socket) => {
    const { hostname, port } = new URL(servers.realtime!);
    const target = connectTo(Number(port), hostname, () => {
      const headers = Object.entries({ ...incoming.headers, host: realtimeHost }).map(([name, value]) => `${name}: ${String(value)}`);
      const path = incoming.url!.replace("/realtime/v1", "/socket");
      target.write(`GET ${path} HTTP/1.1\r\n${headers.join("\r\n")}\r\n\r\n`);
      socket.pipe(target).pipe(socket);
    });
    socket.on("error", () => target.destroy());
    target.on("error", () => socket.destroy());
  });
  await new Promise<void>((resolve) => server.listen(port, resolve));
  return { url: `http://localhost:${(server.address() as AddressInfo).port}`, close: () => void server.close() };
}

/** Private, and only for the types that a test needs. */
export async function createTestBucket(url: string, allowedMimeTypes = ["image/webp", "image/png"]): Promise<string> {
  const bucket = `test-${crypto.randomUUID()}`;
  const { error } = await connect({ url, secretKey: testSecretKey }).storage.createBucket(bucket, {
    public: false,
    allowedMimeTypes,
  });
  if (error) throw error;
  return bucket;
}

type Listener = (event: string, data: Record<string, unknown>) => void;

/** What an app does with its pass. Rejects when the server refuses it. */
export function joinChannel(url: string, token: string, channel: string, listener: Listener, isPrivate = true): Promise<() => void> {
  const client = new RealtimeClient(`${url.replace("http", "ws")}/realtime/v1`, { params: { apikey: testPublishableKey } });
  void client.setAuth(token);
  const joined = client.channel(channel, { config: { private: isPrivate } });
  joined.on("broadcast", { event: "*" }, ({ event, payload }) => listener(event, payload as Record<string, unknown>));
  return new Promise((resolve, reject) => {
    joined.subscribe((status, error) => {
      if (status === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) return resolve(() => void client.disconnect());
      void client.disconnect();
      reject(error ?? new Error(status));
    });
  });
}
