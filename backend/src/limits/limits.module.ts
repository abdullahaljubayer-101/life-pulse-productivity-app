import { Global, Module } from "@nestjs/common";
import { Secrets } from "../common/secrets.ts";
import { FreeRoom } from "./free-room.ts";
import { Limiter } from "./limiter.ts";

/** Every part of the API counts something, so nobody has to import this module. */
@Global()
@Module({ providers: [Secrets, Limiter, FreeRoom], exports: [Secrets, Limiter, FreeRoom] })
export class LimitsModule {}
