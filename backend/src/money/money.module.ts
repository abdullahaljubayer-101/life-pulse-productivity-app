import { Module } from "@nestjs/common";
import { MoneyController } from "./money.controller.ts";
import { MoneyService } from "./money.service.ts";

@Module({ controllers: [MoneyController], providers: [MoneyService], exports: [MoneyService] })
export class MoneyModule {}
