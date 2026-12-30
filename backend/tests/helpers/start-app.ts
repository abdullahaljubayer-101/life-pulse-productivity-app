import type { Server } from "node:http";
import type { INestApplication, Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../../src/app.module.ts";
import { setUpApp } from "../../src/app.setup.ts";

/** Starts the real API with all its modules. `controllers` adds routes that only a test needs. */
export async function startApp({ controllers = [] }: { controllers?: Type[] } = {}): Promise<INestApplication<Server>> {
  const module = await Test.createTestingModule({ imports: [AppModule], controllers }).compile();
  const app = module.createNestApplication<INestApplication<Server>>();
  setUpApp(app);
  return app.init();
}
