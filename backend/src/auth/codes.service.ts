import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { AppError, fieldError } from "../common/errors/app-error.ts";
import { isSame, newCode, Secrets } from "../common/secrets.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits, triesPerCode } from "../limits/limits.ts";
import { PasswordRefused } from "../ports/auth-provider.ts";
import type { Database } from "../ports/database.ts";
import type { CodePurpose, EmailCode } from "../ports/email-code-repository.ts";
import { DATABASE } from "../ports/tokens.ts";
import { KnownDevices } from "./known-devices.ts";
import type { Visitor } from "./visitor.ts";

const codeTime = 10 * 60_000;

export interface CodeAnswer {
  codeId: string;
  code: string;
}

/** Codes with 6 digits that prove that somebody can read a mailbox. */
@Injectable()
export class CodesService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
    private readonly secrets: Secrets,
    private readonly devices: KnownDevices,
  ) {}

  /**
   * Makes a code. The caller sends it or not, and the person gets the same answer in both cases.
   * The id ties the code to the device that asked. So nobody else can try to guess it or use up its tries.
   */
  async create(purpose: CodePurpose, email: string, name: string | null, visitor: Visitor): Promise<CodeAnswer> {
    await this.countNewCode(purpose, email, visitor);
    const codeId = randomUUID();
    const code = newCode();
    await this.codes.create({
      id: codeId,
      purpose,
      email,
      name,
      codeHash: this.hash(codeId, code),
      tries: 0,
      expiresAt: inTenMinutes(),
      usedAt: null,
    });
    return { codeId, code };
  }

  /** Gives the same error for a wrong, used, old and unknown code, because the difference would say too much. */
  async check(purpose: CodePurpose, { codeId, code }: CodeAnswer, visitor: Visitor): Promise<EmailCode> {
    await this.limiter.take(limits.codeTries, visitor.network);
    const known = await this.codes.claimTry(codeId, purpose, { now: new Date(), maxTries: triesPerCode });
    if (!known || !isSame(known.codeHash, this.hash(codeId, code))) throw wrongCode();
    return known;
  }

  /** After a right code, while the person chooses a password. */
  giveMoreTime(codeId: string): Promise<void> {
    return this.codes.prolong(codeId, inTenMinutes());
  }

  /** Call it before the code opens anything. It throws for everybody but the first caller. */
  async use(codeId: string): Promise<void> {
    if (!(await this.codes.use(codeId, new Date()))) throw wrongCode();
  }

  /**
   * Uses the code to save a password. When the login service refuses this password, the code has opened nothing and works
   * for another try. After every other outcome it stays used, so it never opens anything twice.
   */
  async useForPassword<T>(codeId: string, save: () => Promise<T>): Promise<T> {
    await this.use(codeId);
    try {
      return await save();
    } catch (error) {
      if (!(error instanceof PasswordRefused)) throw error;
      await this.codes.giveBack(codeId, inTenMinutes());
      throw passwordTooEasy("password");
    }
  }

  private get codes() {
    return this.database.repositories.emailCodes;
  }

  private hash(codeId: string, code: string): string {
    return this.secrets.hash("code", codeId, code);
  }

  /** The limits that everybody shares come last, so a request that is refused for its own sake takes nothing from others. */
  private async countNewCode(purpose: CodePurpose, email: string, { network, deviceToken }: Visitor): Promise<void> {
    const device = this.devices.recognize(email, deviceToken);
    if (device) {
      await this.limiter.take(limits.codesFromKnownDevice, email, device);
    } else {
      await this.limiter.take(limits.codesFromNetwork, email, network);
      await this.limiter.take(limits.codesFromNewDevices, email);
      await this.limiter.take(limits.codesAnyEmail, network);
    }
    if (purpose === "sign-up") await this.limiter.take(limits.signUpCodesOfEverybody);
    // Also counted when no email goes out, because the answer may not tell the difference.
    await this.limiter.take(limits.codesOfEverybody);
  }
}

const inTenMinutes = () => new Date(Date.now() + codeTime);

export function wrongCode(): AppError {
  const message = "This code is wrong, too old or used already. Please check it, or ask for a new one.";
  return new AppError("wrong_code", message, { fields: { code: message } });
}

export const passwordTooEasy = (field: string) =>
  fieldError(field, "This password is too easy to guess. Please choose another one.");
