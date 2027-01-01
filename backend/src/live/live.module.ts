import { Global, Module } from "@nestjs/common";
import { LiveService } from "./live.service.ts";

/** Global, because every part that changes something in a group tells it. */
@Global()
@Module({ providers: [LiveService], exports: [LiveService] })
export class LiveModule {}
