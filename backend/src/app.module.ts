import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module.ts";
import { HelloModule } from "./hello/hello.module.ts";

@Module({ imports: [HelloModule, HealthModule] })
export class AppModule {}
