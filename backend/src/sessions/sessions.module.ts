import { Global, Module } from "@nestjs/common";
import { SessionTransport } from "./session-transport.ts";
import { SessionsService } from "./sessions.service.ts";

/** Accounts, the demo and the guards all need sessions, so nobody has to import this module. */
@Global()
@Module({ providers: [SessionsService, SessionTransport], exports: [SessionsService, SessionTransport] })
export class SessionsModule {}
