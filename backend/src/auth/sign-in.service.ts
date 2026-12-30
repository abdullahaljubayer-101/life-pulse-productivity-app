import { setTimeout as wait } from "node:timers/promises";
import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error.ts";
import { SETTINGS } from "../config/config.module.ts";
import type { Settings } from "../config/settings.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits } from "../limits/limits.ts";
import type { AuthProvider } from "../ports/auth-provider.ts";
import { AUTH_PROVIDER } from "../ports/tokens.ts";
import { KnownDevices } from "./known-devices.ts";
import { PeopleService, type Arrival } from "./people.service.ts";
import type { Visitor } from "./visitor.ts";

@Injectable()
export class SignInService {
  constructor(
    @Inject(AUTH_PROVIDER) private readonly auth: AuthProvider,
    @Inject(SETTINGS) private readonly settings: Settings,
    private readonly limiter: Limiter,
    private readonly devices: KnownDevices,
    private readonly people: PeopleService,
  ) {}

  async signIn({ email, password }: { email: string; password: string }, visitor: Visitor): Promise<Arrival> {
    await this.countTry(email, visitor);

    // An unknown email is refused faster than a wrong password. Waiting makes both the same, so the time tells nothing.
    const earliestRefusal = wait(this.settings.refusedSignInMilliseconds);
    const login = await this.auth.checkPassword(email, password);
    if (login) return this.people.welcome(login);
    await earliestRefusal;
    throw new AppError("wrong_credentials", "The email or the password is wrong.");
  }

  /** The limits that more people share come last, so a request that is refused for its own sake takes nothing from others. */
  private async countTry(email: string, { network, deviceToken }: Visitor): Promise<void> {
    const device = this.devices.recognize(email, deviceToken);
    if (device) return this.limiter.take(limits.signInFromKnownDevice, email, device);

    await this.limiter.take(limits.signInFromNetwork, email, network);
    await this.limiter.take(limits.signInAnyEmail, network);
    await this.limiter.take(limits.signInFromNewDevices, email);
  }
}
