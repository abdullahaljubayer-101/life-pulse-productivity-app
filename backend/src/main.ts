import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.ts";
import { setUpApp } from "./app.setup.ts";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  setUpApp(app);
  await app.listen(process.env.PORT ?? 3001);
}

// Not awaited here: Vercel first loads this whole file and then waits for the server.
// With an "await" at this level, the live API never finishes starting.
void bootstrap();
