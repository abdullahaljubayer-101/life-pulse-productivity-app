import { Module, type MiddlewareConsumer, type NestModule } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_PIPE } from "@nestjs/core";
import { AuthModule } from "./auth/auth.module.ts";
import { CategoriesModule } from "./categories/categories.module.ts";
import { ChangesModule } from "./changes/changes.module.ts";
import { ChatModule } from "./chat/chat.module.ts";
import { ErrorFilter } from "./common/errors/error.filter.ts";
import { AppVersionGuard } from "./common/guards/app-version.guard.ts";
import { RequestIdMiddleware } from "./common/request/request-id.middleware.ts";
import { ValidationPipe } from "./common/validation.pipe.ts";
import { ConfigModule } from "./config/config.module.ts";
import { DemoModule } from "./demo/demo.module.ts";
import { GroupsModule } from "./groups/groups.module.ts";
import { HabitsModule } from "./habits/habits.module.ts";
import { HealthModule } from "./health/health.module.ts";
import { InfrastructureModule } from "./infrastructure/infrastructure.module.ts";
import { LimitsModule } from "./limits/limits.module.ts";
import { RateLimitGuard } from "./limits/rate-limit.guard.ts";
import { LiveModule } from "./live/live.module.ts";
import { ModerationModule } from "./moderation/moderation.module.ts";
import { MoneyModule } from "./money/money.module.ts";
import { OverviewModule } from "./overview/overview.module.ts";
import { ProfileModule } from "./profile/profile.module.ts";
import { ProjectsModule } from "./projects/projects.module.ts";
import { SamplesModule } from "./samples/samples.module.ts";
import { OwnSiteGuard } from "./sessions/own-site.guard.ts";
import { SessionGuard } from "./sessions/session.guard.ts";
import { SessionsModule } from "./sessions/sessions.module.ts";
import { SyncModule } from "./sync/sync.module.ts";
import { TasksModule } from "./tasks/tasks.module.ts";
import { TodosModule } from "./todos/todos.module.ts";

@Module({
  imports: [
    ConfigModule,
    InfrastructureModule,
    LimitsModule,
    LiveModule,
    ChangesModule,
    SessionsModule,
    HealthModule,
    AuthModule,
    ProfileModule,
    DemoModule,
    TodosModule,
    ProjectsModule,
    GroupsModule,
    ChatModule,
    ModerationModule,
    HabitsModule,
    MoneyModule,
    CategoriesModule,
    OverviewModule,
    SamplesModule,
    SyncModule,
    TasksModule,
  ],
  // With these names, NestJS uses them for every route of every module. Guards run in this order.
  providers: [
    { provide: APP_FILTER, useClass: ErrorFilter },
    { provide: APP_GUARD, useClass: AppVersionGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: OwnSiteGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_PIPE, useClass: ValidationPipe },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes("*path");
  }
}
