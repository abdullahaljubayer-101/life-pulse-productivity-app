import { createHmac } from "node:crypto";
import type { ChannelPass, RealtimeBroadcaster } from "../../ports/realtime-broadcaster.ts";

interface Options {
  url: string;
  /** Sends messages. */
  secretKey: string;
  /** Signs the passes. The shared project still trusts it. */
  jwtSecret: string;
  /** For the apps. */
  publishableKey: string;
}

/**
 * Private channels of Supabase Realtime. The rules in database/realtime.sql let somebody listen only on the channels
 * that stand in the pass, and let nobody send.
 */
export class SupabaseRealtimeBroadcaster implements RealtimeBroadcaster {
  readonly address;
  private readonly options: Options;

  // Written out, because the test servers run this file without a build.
  constructor(options: Options) {
    this.options = options;
    this.address = { url: options.url, key: options.publishableKey };
  }

  createPass(personId: string, channels: string[], seconds: number): Promise<ChannelPass> {
    const now = Math.floor(Date.now() / 1000);
    const token = signToken(this.options.jwtSecret, {
      // The role of a visitor. In the shared project, this pass opens nothing more than the publishable key does.
      role: "anon",
      life_pulse_channels: channels,
      // Not as "sub", because the rules of my other apps could take that for one of their people.
      life_pulse_person: personId,
      iat: now,
      exp: now + seconds,
    });
    return Promise.resolve({ token, expiresAt: new Date((now + seconds) * 1000) });
  }

  async send(channel: string, event: string, data: Record<string, unknown>): Promise<void> {
    const { url, secretKey } = this.options;
    const path = `/realtime/v1/api/broadcast/${encodeURIComponent(channel)}/events/${encodeURIComponent(event)}?private=true`;
    const { ok, status } = await fetch(new URL(path, url), {
      method: "POST",
      headers: { apikey: secretKey, "Content-Type": "application/json" },
      body: JSON.stringify(data),
      // A message is saved already. Nobody should wait long for the live part.
      signal: AbortSignal.timeout(5_000),
    });
    // Without the answer of the service, which could repeat the name of the channel.
    if (!ok) throw new Error(`Supabase Realtime could not send (status ${status})`);
  }
}

function signToken(secret: string, claims: object): string {
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
  const content = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}`;
  return `${content}.${createHmac("sha256", secret).update(content).digest("base64url")}`;
}
