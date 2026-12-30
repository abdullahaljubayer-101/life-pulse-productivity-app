import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { SETTINGS } from "../config/config.module.ts";
import type { Settings } from "../config/settings.ts";

/** Hides things that somebody could guess, like a code, an email or an IP address. */
@Injectable()
export class Secrets {
  constructor(@Inject(SETTINGS) private readonly settings: Settings) {}

  /** Nobody can work out this hash without the key of the API. `kind` keeps the uses apart. */
  hash(kind: string, ...parts: string[]): string {
    return createHmac("sha256", this.settings.secretKey).update(JSON.stringify([kind, ...parts])).digest("hex");
  }
}

/** 256 random bits. Nobody can guess it, so a plain hash is enough to store it. */
export const newToken = (): string => randomBytes(32).toString("base64url");
export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

export const newCode = (): string => String(randomInt(1_000_000)).padStart(6, "0");

/** Takes the same time wherever the difference is, so the time says nothing about the right answer. */
export function isSame(a: string, b: string): boolean {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
}
