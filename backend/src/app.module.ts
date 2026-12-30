import { Module, type MiddlewareConsumer, type NestModule } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_PIPE } from "@nestjs/core";
import { ErrorFilter } from "./common/errors/error.filter.ts";
import { AppVersionGuard } from "./common/guards/app-version.guard.ts";
import { RateLimitGuard } from "./common/guards/rate-limit.guard.ts";
import { RequestIdMiddleware } from "./common/request/request-id.middleware.ts";
import { ValidationPipe } from "./common/validation.pipe.ts";
import { ConfigModule } from "./config/config.module.ts";
import { HealthModule } from "./health/health.module.ts";
import { HelloModule } from "./hello/hello.module.ts";
import { InfrastructureModule } from "./infrastructure/infrastructure.module.ts";

@Module({
  imports: [ConfigModule, InfrastructureModule, HelloModule, HealthModule],
  // With these names, NestJS uses them for every route of every module. Guards run in this order.
  providers: [
    { provide: APP_FILTER, useClass: ErrorFilter },
    { provide: APP_GUARD, useClass: AppVersionGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_PIPE, useClass: ValidationPipe },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes("*path");
  }
}
