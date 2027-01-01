import type { Server } from "node:http";
import { Controller, Get, type INestApplication } from "@nestjs/common";
import { errorSchema } from "@life-pulse/shared";
import request, { type Response } from "supertest";
import type { MemoryEmailSender } from "../../src/adapters/memory/email-sender.ts";
import type { BackgroundTasks } from "../../src/ports/background-tasks.ts";
import { BACKGROUND_TASKS } from "../../src/ports/tokens.ts";
import { Current } from "../../src/sessions/session.guard.ts";
import type { CurrentSession } from "../../src/sessions/sessions.service.ts";

type App = INestApplication<Server>;

/** Tells who is signed in. */
@Controller("test")
export class WhoController {
  @Get("who")
  who(@Current() { user }: CurrentSession) {
    return { name: user.name, email: user.email, subject: user.authSubject };
  }
}

/** Sends requests like one of the two apps, and keeps what it gets like a browser or a phone. */
export interface Device {
  send(method: "get" | "post" | "put" | "patch" | "delete", path: string, body?: object): Promise<Response>;
  /** Sends a form with a photo and some texts. */
  sendPhoto(path: string, file: Uint8Array, fields?: Record<string, string>): Promise<Response>;
  /** Uploads a file as `photo`, like a form does. */
  upload(path: string, file: Uint8Array): Promise<Response>;
  /** The name of the person who is signed in, or `null`. */
  who(): Promise<string | null>;
}

export interface Browser extends Device {
  cookies: Map<string, string>;
}

/** Another tab, for the guest of a demo. All tabs have the same cookies. */
export const openGuestTab = (app: App, { cookies }: Browser): Browser => openBrowser(app, undefined, { cookies, tab: "guest" });

/** The network counts only when the app runs with `isOnVercel`. */
export function openBrowser(app: App, network = "203.0.113.1", { cookies = new Map<string, string>(), tab }: { cookies?: Map<string, string>; tab?: string } = {}): Browser {
  const headers = () => ({
    "X-Life-Pulse": "1",
    ...(tab && { "X-Session": tab }),
    "x-real-ip": network,
    Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
  });
  const device: Device = {
    async send(method, path, body) {
      const answer = await request(app.getHttpServer())[method](`/api${path}`).set(headers()).send(body);
      for (const cookie of (answer.headers["set-cookie"] ?? []) as unknown as string[]) {
        const [, name = "", value = ""] = /^([^=]+)=([^;]*)/.exec(cookie) ?? [];
        if (value) cookies.set(name, value);
        else cookies.delete(name);
      }
      return answer;
    },
    sendPhoto: (path, file, fields = {}) => request(app.getHttpServer()).post(`/api${path}`).set(headers()).field(fields).attach("photo", Buffer.from(file), "photo"),
    upload: (path, file) => request(app.getHttpServer()).put(`/api${path}`).set(headers()).attach("photo", Buffer.from(file), "photo"),
    who: () => whoIsOn(device),
  };
  return Object.assign(device, { cookies });
}

export function openPhone(app: App, network = "203.0.113.1"): Device {
  let token: string | null = null;
  let deviceToken: string | null = null;
  const headers = () => ({
    "X-App-Version": "0.1.0",
    "x-real-ip": network,
    ...(token && { Authorization: `Bearer ${token}` }),
    ...(deviceToken && { "X-Device": deviceToken }),
  });
  const device: Device = {
    async send(method, path, body) {
      const answer = await request(app.getHttpServer())[method](`/api${path}`).set(headers()).send(body);
      const given = answer.body as { token?: string; deviceToken?: string };
      token = given.token ?? token;
      deviceToken = given.deviceToken ?? deviceToken;
      return answer;
    },
    sendPhoto: (path, file, fields = {}) => request(app.getHttpServer()).post(`/api${path}`).set(headers()).field(fields).attach("photo", Buffer.from(file), "photo"),
    upload: (path, file) => request(app.getHttpServer()).put(`/api${path}`).set(headers()).attach("photo", Buffer.from(file), "photo"),
    who: () => whoIsOn(device),
  };
  return device;
}

async function whoIsOn(device: Device): Promise<string | null> {
  const answer = await device.send("get", "/test/who");
  return answer.status === 200 ? (answer.body as { name: string }).name : null;
}

/** What went wrong, in short: the code of the error and its message. */
export function refusalOf({ body }: Response) {
  const { code, message, fields } = errorSchema.parse(body).error;
  return { code, message, fields };
}

/** The code in the newest email to this address. Emails go out in the background, so this waits for them. */
export async function codeFor(app: App, emails: MemoryEmailSender, email: string): Promise<string> {
  await app.get<BackgroundTasks>(BACKGROUND_TASKS).finish();
  const newest = emails.sent.findLast(({ to }) => to === email);
  const [code] = /\b\d{6}\b/.exec(newest?.text ?? "") ?? [];
  if (!code) throw new Error(`No code was sent to ${email}`);
  return code;
}
