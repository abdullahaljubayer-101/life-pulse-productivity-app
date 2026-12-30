import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { ownSiteHeader } from "@life-pulse/shared";
import type { Request } from "express";
import { AppError } from "../common/errors/app-error.ts";
import { SessionTransport } from "./session-transport.ts";

const onlyRead = ["GET", "HEAD", "OPTIONS"];

/**
 * Stops another site from changing something in the name of somebody who is signed in here, also called CSRF.
 * The cookie rule `SameSite=Lax` already helps. This also covers old browsers, and the sign-in itself.
 * The phone app has no cookie, so nothing can be sent in its name.
 */
@Injectable()
export class OwnSiteGuard implements CanActivate {
  constructor(private readonly transport: SessionTransport) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (onlyRead.includes(request.method) || this.transport.clientOf(request) === "phone") return true;
    if (request.header(ownSiteHeader) !== "1" || !comesFromOwnSite(request)) {
      throw new AppError("not_allowed", "This request did not come from Life Pulse.");
    }
    return true;
  }
}

/** Browsers write these headers themselves, and no script can change them. */
function comesFromOwnSite(request: Request): boolean {
  const site = request.header("Sec-Fetch-Site");
  if (site !== undefined) return site === "same-origin";
  // Older browsers only send the address of the page.
  const { origin, host } = request.headers;
  return origin === undefined || URL.parse(origin)?.host === host;
}
