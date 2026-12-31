import { Module } from "@nestjs/common";
import { TasksModule } from "../tasks/tasks.module.ts";
import { DemoController } from "./demo.controller.ts";
import { DemoService } from "./demo.service.ts";

@Module({ imports: [TasksModule], controllers: [DemoController], providers: [DemoService] })
export class DemoModule {}
