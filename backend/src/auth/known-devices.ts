import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { isSame, Secrets } from "../common/secrets.ts";

/**
 * After each sign-in, the device gets a token that says "this email has signed in here before". It opens nothing. It only
 * gives this device its own count of tries, so a stranger who tries this email cannot lock the person out.
 *
 * The token is an id with our signature, so no table is needed. The idea is from OWASP:
 * https://owasp.org/www-community/Slow_Down_Online_Guessing_Attacks_with_Device_Cookies
 */
@Injectable()
export class KnownDevices {
  constructor(private readonly secrets: Secrets) {}

  createToken(email: string): string {
    const id = randomUUID();
    return `${id}.${this.sign(email, id)}`;
  }

  /** The id of the device, or `null` when this email has never signed in on it. */
  recognize(email: string, token: string | null): string | null {
    const [id, signature] = token?.split(".") ?? [];
    return id && signature && isSame(signature, this.sign(email, id)) ? id : null;
  }

  private sign(email: string, id: string): string {
    return this.secrets.hash("device", email, id);
  }
}
