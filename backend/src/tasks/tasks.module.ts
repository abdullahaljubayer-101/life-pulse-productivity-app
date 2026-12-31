import { Module } from "@nestjs/common";
import { FilesModule } from "../files/files.module.ts";
import { CleanupService } from "./cleanup.service.ts";
import { TasksController } from "./tasks.controller.ts";

@Module({ imports: [FilesModule], controllers: [TasksController], providers: [CleanupService], exports: [CleanupService] })
export class TasksModule {}
