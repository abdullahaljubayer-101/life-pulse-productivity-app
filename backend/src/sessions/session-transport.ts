import { Inject, Injectable } from "@nestjs/common";
import { appVersionHeader, deviceHeader, tabHeader } from "@life-pulse/shared";
import type { CookieOptions, Request, Response } from "express";
import { SETTINGS } from "../config/config.module.ts";
import type { Settings } from "../config/settings.ts";
import type { Session } from "../ports/session-repository.ts";
import type { OpenSession } from "./sessions.service.ts";

const cookieNames = { session: "session", guest: "guest", device: "device" };
const year = 365 * 24 * 60 * 60_000;

/**
 * How a token travels. The web app never sees one: it is in a cookie that JavaScript cannot read. The phone app gets it
 * in the answer, keeps it in the secure store and sends it as a bearer token.
 *
 * The two ways never mix. A cookie from the phone or a bearer token from a browser is ignored, so a stolen token of one
 * kind does not open the other door.
 *
 * A browser has two cookies for a session, so a guest of a demo in one tab does not log out the person in another one.
 */
@Injectable()
export class SessionTransport {
  constructor(@Inject(SETTINGS) private readonly settings: Settings) {}

  /** Only the phone app sends its version. */
  clientOf(request: Request): Session["client"] {
    return request.header(appVersionHeader) === undefined ? "web" : "phone";
  }

  /** The tab of a guest says so itself. */
  isFromGuest(request: Request): boolean {
    return this.clientOf(request) === "web" && request.header(tabHeader) === "guest";
  }

  readToken(request: Request): string | null {
    if (this.clientOf(request) === "web") return this.readCookie(request, this.sessionCookie(request));
    return /^Bearer ([\w-]{20,100})$/.exec(request.header("Authorization") ?? "")?.[1] ?? null;
  }

  /** Returns the token for the answer. For the web app that is `null`, because it is in the cookie. */
  give(request: Request, response: Response, { token, expiresAt }: OpenSession): string | null {
    if (this.clientOf(request) === "phone") return token;
    response.cookie(this.fullName(this.sessionCookie(request)), token, { ...this.cookieOptions, expires: expiresAt });
    return null;
  }

  /** The browser forgets a cookie at its end, so it has to hear when a session lasts longer. */
  prolong(request: Request, response: Response, expiresAt: Date): void {
    const token = this.readToken(request);
    if (token) this.give(request, response, { token, expiresAt });
  }

  forget(request: Request, response: Response): void {
    if (this.clientOf(request) === "web") response.clearCookie(this.fullName(this.sessionCookie(request)), this.cookieOptions);
  }

  readDeviceToken(request: Request): string | null {
    if (this.clientOf(request) === "web") return this.readCookie(request, cookieNames.device);
    return request.header(deviceHeader) ?? null;
  }

  giveDeviceToken(request: Request, response: Response, token: string): string | null {
    if (this.clientOf(request) === "phone") return token;
    response.cookie(this.fullName(cookieNames.device), token, { ...this.cookieOptions, maxAge: year });
    return null;
  }

  private sessionCookie(request: Request): string {
    return this.isFromGuest(request) ? cookieNames.guest : cookieNames.session;
  }

  /**
   * With the prefix, no other address can set this cookie, not even a subdomain. It needs https, and a computer has none,
   * so it is only used on the live site.
   */
  private fullName(name: string): string {
    return this.settings.isOnVercel ? `__Host-${name}` : name;
  }

  private get cookieOptions(): CookieOptions {
    return { httpOnly: true, secure: this.settings.isOnVercel, sameSite: "lax", path: "/" };
  }

  private readCookie(request: Request, name: string): string | null {
    const start = `${this.fullName(name)}=`;
    const parts = request.headers.cookie?.split(";").map((part) => part.trim()) ?? [];
    return parts.find((part) => part.startsWith(start))?.slice(start.length) || null;
  }
}
