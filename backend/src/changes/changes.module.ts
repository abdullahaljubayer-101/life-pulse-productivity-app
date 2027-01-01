import { Global, Module } from "@nestjs/common";
import { Changes } from "./changes.ts";

/** Every part of the app changes something, so nobody has to import this module. */
@Global()
@Module({ providers: [Changes], exports: [Changes] })
export class ChangesModule {}
