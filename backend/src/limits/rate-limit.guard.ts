import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { clientNetwork } from "../common/request/client-network.ts";
import { SETTINGS } from "../config/config.module.ts";
import type { Settings } from "../config/settings.ts";
import { Limiter } from "./limiter.ts";
import type { Limit } from "./limits.ts";

/** Limits how often one network may use a route: `@RateLimit({ name: "health", max: 60, seconds: 60 })` */
export const RateLimit = Reflector.createDecorator<Limit>();

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limiter: Limiter,
    @Inject(SETTINGS) private readonly settings: Settings,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const limit = this.reflector.getAllAndOverride(RateLimit, [context.getHandler(), context.getClass()]);
    if (limit) {
      const request = context.switchToHttp().getRequest<Request>();
      await this.limiter.take(limit, clientNetwork(request, this.settings.isOnVercel));
    }
    return true;
  }
}
