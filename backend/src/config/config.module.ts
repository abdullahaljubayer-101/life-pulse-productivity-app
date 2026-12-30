import { Global, Module } from "@nestjs/common";
import { readSettings } from "./settings.ts";

/** Injects the settings: `@Inject(SETTINGS) settings: Settings`. Nothing else reads `process.env`. */
export const SETTINGS = Symbol("Settings");

@Global()
@Module({
  providers: [{ provide: SETTINGS, useFactory: () => readSettings(process.env) }],
  exports: [SETTINGS],
})
export class ConfigModule {}
