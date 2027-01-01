import { createParamDecorator, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import { AppError } from "../common/errors/app-error.ts";
import { SessionTransport } from "./session-transport.ts";
import { SessionsService, type CurrentSession } from "./sessions.service.ts";

type SignedInRequest = Request & { current?: CurrentSession };

/** For a route that anybody may use. Every other route needs a session, so a forgotten decorator closes a door. */
export const Public = Reflector.createDecorator<void, true>({ transform: () => true });

/** For a route that anybody may use, but that answers differently when somebody is signed in. */
export const SessionIfAny = Reflector.createDecorator<void, true>({ transform: () => true });

/** For a route that needs a login of its own. Takes the sentence that a demo visitor sees. */
export const OnlyRealAccounts = Reflector.createDecorator<string>();

/** For a route that a guest of a demo may use too. A guest is only here for one group, so every other route is closed. */
export const GuestsToo = Reflector.createDecorator<void, true>({ transform: () => true });

/** Who sends the request: `profile(@Current() { user }: CurrentSession)` */
export const Current = createParamDecorator((_data: unknown, context: ExecutionContext): CurrentSession => {
  const { current } = context.switchToHttp().getRequest<SignedInRequest>();
  if (!current) throw new Error("This route is public, so it has no session");
  return current;
});

/** The same for a route with `@SessionIfAny()`, where it can be nobody. */
export const CurrentIfAny = createParamDecorator(
  (_data: unknown, context: ExecutionContext): CurrentSession | null =>
    context.switchToHttp().getRequest<SignedInRequest>().current ?? null,
);

/** Finds out who sends the request, and refuses it when nobody is signed in. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
    private readonly transport: SessionTransport,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride(Public, targets)) return true;

    const http = context.switchToHttp();
    const request = http.getRequest<SignedInRequest>();
    const token = this.transport.readToken(request);
    const current = token ? await this.sessions.read(token, this.transport.clientOf(request)) : null;
    if (!current && this.reflector.getAllAndOverride(SessionIfAny, targets)) return true;
    if (!current) throw new AppError("not_signed_in", "Please log in first.");

    const reason = this.reflector.getAllAndOverride(OnlyRealAccounts, targets);
    if (reason !== undefined && current.user.kind === "demo") throw new AppError("demo_limited", reason);

    if (current.user.kind === "guest" && !this.reflector.getAllAndOverride(GuestsToo, targets)) {
      throw new AppError("demo_limited", "As a guest, you can only use this one group. For everything else, please make an account.");
    }

    const expiresAt = await this.sessions.prolong(current);
    if (expiresAt) this.transport.prolong(request, http.getResponse<Response>(), expiresAt);
    request.current = current;
    return true;
  }
}
