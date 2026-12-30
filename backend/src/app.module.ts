import { Module, type MiddlewareConsumer, type NestModule } from "@nestjs/common";
import { APP_FILTER, APP_PIPE } from "@nestjs/core";
import { ErrorFilter } from "./common/errors/error.filter.ts";
import { RequestIdMiddleware } from "./common/request/request-id.middleware.ts";
import { ValidationPipe } from "./common/validation.pipe.ts";
import { HealthModule } from "./health/health.module.ts";
import { HelloModule } from "./hello/hello.module.ts";

@Module({
  imports: [HelloModule, HealthModule],
  // With these names, NestJS uses them for every route of every module.
  providers: [
    { provide: APP_FILTER, useClass: ErrorFilter },
    { provide: APP_PIPE, useClass: ValidationPipe },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes("*path");
  }
}
