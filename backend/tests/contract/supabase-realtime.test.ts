import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { RealtimeClient } from "@supabase/realtime-js";
import pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SupabaseRealtimeBroadcaster } from "../../src/adapters/supabase/realtime-broadcaster.ts";
import {
  hasRealtimeServer,
  joinChannel,
  realtimeDatabaseUrl,
  signToken,
  startProject,
  testJwtSecret,
  testPublishableKey,
  testSecretKey,
} from "../helpers/supabase-servers.ts";
import { describeRealtimeBroadcaster } from "./realtime-broadcaster.contract.ts";

const rules = readFileSync(join(import.meta.dirname, "../../database/realtime.sql"), "utf8");

describe.skipIf(!hasRealtimeServer)("with the real server for live channels of Supabase", () => {
  let project: Awaited<ReturnType<typeof startProject>>;
  let admin: pg.Client;
  let broadcaster: SupabaseRealtimeBroadcaster;
  const person = randomUUID();
  const newChannel = () => `life-pulse:${randomUUID()}:key`;
  const passFor = async (...channels: string[]) => (await broadcaster.createPass(person, channels, 60)).token;
  const rulesInTheDatabase = async () => {
    const { rows } = await admin.query<object>("select policyname, permissive, roles, cmd, qual, with_check from pg_policies where tablename = 'messages' order by policyname");
    return rows;
  };

  beforeAll(async () => {
    project = await startProject();
    admin = new pg.Client({ connectionString: realtimeDatabaseUrl });
    await admin.connect();
    await admin.query(rules);
    broadcaster = new SupabaseRealtimeBroadcaster({
      url: project.url,
      secretKey: testSecretKey,
      jwtSecret: testJwtSecret,
      publishableKey: testPublishableKey,
    });
    // After a quiet time, the server first has to make its tables for today, and refuses everybody until then.
    await vi.waitFor(async () => {
      const channel = newChannel();
      (await joinChannel(project.url, await passFor(channel), channel, () => undefined))();
    }, 25_000);
  });
  afterAll(async () => {
    await admin.end();
    project.close();
  });

  describeRealtimeBroadcaster("Supabase Realtime", () =>
    Promise.resolve({ broadcaster, listen: (token, channel, listener) => joinChannel(project.url, token, channel, listener) }),
  );

  // The server answers a refusal only after 5 seconds, so these run together.
  const refused: [string, (channel: string) => Promise<string> | string][] = [
    ["the public key alone", () => testPublishableKey],
    ["a pass for another group", () => passFor(newChannel())],
    ["a pass that is over", async (channel) => (await broadcaster.createPass(person, [channel], -5)).token],
    ["a pass with another signature", (channel) => signToken("x".repeat(40), { role: "anon", life_pulse_channels: [channel] })],
    ["a login of another app", () => signToken(testJwtSecret, { role: "authenticated", sub: randomUUID() })],
  ];
  const expectRefusals = async (channel: string) => {
    const tries = await Promise.allSettled(refused.map(async ([, token]) => joinChannel(project.url, await token(channel), channel, () => undefined)));
    expect(tries.map(({ status }, place) => [refused[place]![0], status])).toEqual(refused.map(([name]) => [name, "rejected"]));
  };

  it("lets nobody in without the right pass", () => expectRefusals(newChannel()));

  it("lets nobody send, not even a member, and a public channel with the same name is another one", async () => {
    const channel = newChannel();
    const token = await passFor(channel);
    const [member, outsider] = [vi.fn(), vi.fn()];
    const stops = [await joinChannel(project.url, token, channel, member), await joinChannel(project.url, testPublishableKey, channel, outsider, false)];
    await sendLikeAnApp(project.url, token, channel);
    await sendLikeAnApp(project.url, testPublishableKey, channel, false);
    for (const key of [token, testPublishableKey]) {
      await fetch(`${project.url}/realtime/v1/api/broadcast/${encodeURIComponent(channel)}/events/fake?private=true`, {
        method: "POST",
        headers: { apikey: key, "Content-Type": "application/json" },
        body: "{}",
      });
    }
    await broadcaster.send(channel, "real", {});
    await vi.waitFor(() => expect(member).toHaveBeenCalled());
    expect(member.mock.calls).toEqual([["real", {}]]);
    expect(outsider.mock.calls.filter(([event]) => event === "real")).toEqual([]);
    for (const stop of stops) stop();
  });

  it("ends with the pass, and goes on with a new one", async () => {
    const channel = newChannel();
    const [old, renewed] = [vi.fn(), vi.fn()];
    const short = async () => (await broadcaster.createPass(person, [channel], 3)).token;
    await joinChannel(project.url, await short(), channel, old);
    const client = new RealtimeClient(`${project.url.replace("http", "ws")}/realtime/v1`, { params: { apikey: testPublishableKey } });
    await client.setAuth(await short());
    await new Promise((resolve) => client.channel(channel, { config: { private: true } }).on("broadcast", { event: "*" }, renewed).subscribe(resolve));
    await client.setAuth(await passFor(channel));

    await new Promise((resolve) => setTimeout(resolve, 5_000));
    await broadcaster.send(channel, "message", {});
    await vi.waitFor(() => expect(renewed).toHaveBeenCalled());
    expect(old).not.toHaveBeenCalled();
    void client.disconnect();
  });

  it("says that it could not send, without the name of the channel", async () => {
    const closed = new SupabaseRealtimeBroadcaster({ url: project.url, secretKey: "wrong", jwtSecret: testJwtSecret, publishableKey: testPublishableKey });
    const sending = closed.send("life-pulse:secret-name:key", "message", {});
    await expect(sending).rejects.toThrow("could not send");
    await expect(sending).rejects.not.toThrow("secret-name");
  });

  describe("next to my other apps", () => {
    const closeOtherApp = () =>
      admin.query('drop policy if exists "another app: everybody reads" on realtime.messages; drop policy if exists "another app: everybody sends" on realtime.messages');
    // Also before, because a run that was stopped in the middle leaves them there.
    beforeAll(closeOtherApp);
    afterEach(closeOtherApp);

    it("the file with the rules can run again, and changes nothing then", async () => {
      const before = await rulesInTheDatabase();
      await admin.query(rules);
      expect(await rulesInTheDatabase()).toEqual(before);
      expect(before).toHaveLength(2);
    });

    it("changes of a table still arrive on a normal channel", async () => {
      const client = new RealtimeClient(`${project.url.replace("http", "ws")}/realtime/v1`, { params: { apikey: testPublishableKey } });
      const heard = vi.fn<(row: object) => void>();
      const channel = client.channel("news").on("postgres_changes", { event: "INSERT", schema: "another_app", table: "news" }, ({ new: row }) => heard(row));
      const isReady = new Promise<void>((resolve) => channel.on("system", {}, ({ status }: { status: string }) => status === "ok" && resolve()));
      channel.subscribe();
      await isReady;
      await admin.query("insert into another_app.news (id, title) values ($1, 'Hello') on conflict (id) do nothing", [Math.floor(Math.random() * 1e9)]);
      await vi.waitFor(() => expect(heard).toHaveBeenCalledWith(expect.objectContaining({ title: "Hello" })), 10_000);
      void client.disconnect();
    });

    it("a wide rule of another app opens its own channels, and none of Life Pulse", async () => {
      await admin.query(`
        create policy "another app: everybody reads" on realtime.messages for select to public using (true);
        create policy "another app: everybody sends" on realtime.messages for insert to public with check (true)`);
      (await joinChannel(project.url, testPublishableKey, "room-1", () => undefined))();
      await expectRefusals(newChannel());
    });
  });
});

/** Over an open connection, like a changed app could try. */
async function sendLikeAnApp(url: string, token: string, channel: string, isPrivate = true): Promise<void> {
  const client = new RealtimeClient(`${url.replace("http", "ws")}/realtime/v1`, { params: { apikey: testPublishableKey } });
  await client.setAuth(token);
  const joined = client.channel(channel, { config: { private: isPrivate, broadcast: { ack: true } } });
  await new Promise((resolve) => joined.subscribe(resolve));
  await joined.send({ type: "broadcast", event: "fake", payload: {} });
  void client.disconnect();
}
