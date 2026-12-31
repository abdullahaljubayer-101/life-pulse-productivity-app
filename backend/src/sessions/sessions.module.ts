import { Global, Module } from "@nestjs/common";
import { FilesModule } from "../files/files.module.ts";
import { SessionTransport } from "./session-transport.ts";
import { SessionsService } from "./sessions.service.ts";

/** Accounts, the demo and the guards all need sessions, so nobody has to import this module. */
@Global()
@Module({ imports: [FilesModule], providers: [SessionsService, SessionTransport], exports: [SessionsService, SessionTransport] })
export class SessionsModule {}
