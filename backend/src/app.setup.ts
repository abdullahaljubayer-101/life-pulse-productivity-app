import type { INestApplication } from "@nestjs/common";
import { setUpApiDocs } from "./api-docs.ts";

/** Everything that belongs to the whole API and not to one module. The tests use it too, so they check the real app. */
export function setUpApp(app: INestApplication): void {
  app.setGlobalPrefix("api");
  setUpApiDocs(app);
}
