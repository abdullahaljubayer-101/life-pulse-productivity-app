import { Module } from "@nestjs/common";
import { HabitsController } from "./habits.controller.ts";
import { HabitsService } from "./habits.service.ts";

@Module({ controllers: [HabitsController], providers: [HabitsService] })
export class HabitsModule {}
