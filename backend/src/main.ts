import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.ts";
import { setUpApp } from "./app.setup.ts";

const app = await NestFactory.create(AppModule);
setUpApp(app);
await app.listen(process.env.PORT ?? 3001);
