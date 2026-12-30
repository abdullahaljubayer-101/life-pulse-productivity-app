import { ConsoleLogger, Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.ts";
import { setUpApp } from "./app.setup.ts";
import { describeError } from "./common/errors/describe-error.ts";
import { SETTINGS } from "./config/config.module.ts";
import type { Settings } from "./config/settings.ts";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    // On Vercel, one line of JSON for each entry can be searched. On a computer, colours are easier to read.
    logger: new ConsoleLogger({ json: process.env.VERCEL !== undefined }),
    abortOnError: false,
  });
  setUpApp(app);
  app.enableShutdownHooks();
  await app.listen(app.get<Settings>(SETTINGS).port);
}

// Not awaited here: Vercel first loads this whole file and then waits for the server.
// With an "await" at this level, the live API never finishes starting.
bootstrap().catch((error: unknown) => {
  // For example a missing setting. The log names it, but never its value.
  new Logger("Start").error({ message: "The API could not start", error: describeError(error) });
  process.exit(1);
});
