import { Global, Module } from "@nestjs/common";
import { Secrets } from "../common/secrets.ts";
import { Limiter } from "./limiter.ts";

/** Every part of the API counts something, so nobody has to import this module. */
@Global()
@Module({ providers: [Secrets, Limiter], exports: [Secrets, Limiter] })
export class LimitsModule {}
