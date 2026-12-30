import { createHmac } from "node:crypto";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { connect } from "../../src/adapters/supabase/client.ts";

/** The servers of Supabase from tests/supabase, started with `npm run supabase`. Without them, their tests are skipped. */
const servers = { auth: process.env.TEST_AUTH_URL, storage: process.env.TEST_STORAGE_URL };
export const hasSupabaseServers = Boolean(servers.auth && servers.storage);

/** The secret is in tests/supabase/compose.yaml and opens nothing but these servers. */
export const testSecretKey = signToken("only-for-tests-on-this-computer-0123456789");

function signToken(secret: string): string {
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
  const claims = { role: "service_role", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 };
  const content = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}`;
  return `${content}.${createHmac("sha256", secret).update(content).digest("base64url")}`;
}

/** In a Supabase project, all servers answer at one address, each below a path of its own. This one does the same. */
export async function startProject(): Promise<{ url: string; close: () => void }> {
  const server: Server = createServer((incoming, answer) => {
    const [, name, rest] = /^\/(auth|storage)\/v1(.*)$/.exec(incoming.url ?? "") ?? [];
    if (!name) return void answer.writeHead(404).end();
    const target = servers[name as keyof typeof servers]! + rest;
    const forwarded = request(target, { method: incoming.method, headers: incoming.headers }, (reply) => {
      answer.writeHead(reply.statusCode ?? 500, reply.headers);
      reply.pipe(answer);
    });
    incoming.pipe(forwarded);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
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
