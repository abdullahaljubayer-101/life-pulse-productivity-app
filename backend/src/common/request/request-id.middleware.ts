import { randomUUID } from "node:crypto";
import { Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

/** Gives each request a number of its own. It is in the answer and in the log, so one leads to the other. */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(_request: Request, response: Response, next: NextFunction): void {
    requestIdOf(response);
    next();
  }
}

/** Express can fail before any middleware has run, for example with broken JSON. Then the number is made here. */
export function requestIdOf(response: Response): string {
  const known = response.getHeader("X-Request-Id");
  if (typeof known === "string") return known;
  const requestId = randomUUID();
  if (!response.headersSent) response.setHeader("X-Request-Id", requestId);
  return requestId;
}
