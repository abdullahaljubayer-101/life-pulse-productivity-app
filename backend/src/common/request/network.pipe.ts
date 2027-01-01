import { createParamDecorator, Inject, Injectable, type ExecutionContext, type PipeTransform } from "@nestjs/common";
import type { Request } from "express";
import { SETTINGS } from "../../config/config.module.ts";
import type { Settings } from "../../config/settings.ts";
import { clientNetwork } from "./client-network.ts";

const CurrentRequest = createParamDecorator((_data: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<Request>());

@Injectable()
class NetworkPipe implements PipeTransform<Request, string> {
  constructor(@Inject(SETTINGS) private readonly settings: Settings) {}

  transform(request: Request): string {
    return clientNetwork(request, this.settings.isOnVercel);
  }
}

/** Who sends the request, for limits: `send(@Network() network: string)` */
export const Network = () => CurrentRequest(NetworkPipe);
