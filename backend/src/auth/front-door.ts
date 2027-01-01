import { Inject, Injectable } from "@nestjs/common";
import type { SignedIn } from "@life-pulse/shared";
import type { Request, Response } from "express";
import { clientNetwork } from "../common/request/client-network.ts";
import { SETTINGS } from "../config/config.module.ts";
import type { Settings } from "../config/settings.ts";
import { SessionTransport } from "../sessions/session-transport.ts";
import { SessionsService } from "../sessions/sessions.service.ts";
import { KnownDevices } from "./known-devices.ts";
import type { Arrival } from "./people.service.ts";
import type { Visitor } from "./visitor.ts";

/** What every way to sign in starts and ends with. The services behind it know nothing about cookies. */
@Injectable()
export class FrontDoor {
  constructor(
    @Inject(SETTINGS) private readonly settings: Settings,
    private readonly transport: SessionTransport,
    private readonly sessions: SessionsService,
    private readonly devices: KnownDevices,
  ) {}

  visitorOf(request: Request): Visitor {
    return {
      network: clientNetwork(request, this.settings.isOnVercel),
      deviceToken: this.transport.readDeviceToken(request),
    };
  }

  async letIn(request: Request, response: Response, { user, isNew }: Arrival): Promise<SignedIn> {
    // First the new one, because a locked account gets none. Then the one before is still there.
    const session = await this.sessions.open(user, this.transport.clientOf(request));
    await this.leaveBefore(request);
    return {
      next: "signed_in",
      isNew,
      token: this.transport.give(request, response, session),
      deviceToken: this.transport.giveDeviceToken(request, response, this.devices.createToken(user.email)),
    };
  }

  /** The new session takes the place of the one before, for example of a demo visit. */
  private async leaveBefore(request: Request): Promise<void> {
    const token = this.transport.readToken(request);
    const before = token ? await this.sessions.read(token, this.transport.clientOf(request)) : null;
    if (before) await this.sessions.leave(before);
  }
}
