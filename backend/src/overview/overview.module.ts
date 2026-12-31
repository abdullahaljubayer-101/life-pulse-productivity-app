import { Module } from "@nestjs/common";
import { MoneyModule } from "../money/money.module.ts";
import { OverviewController } from "./overview.controller.ts";

@Module({ imports: [MoneyModule], controllers: [OverviewController] })
export class OverviewModule {}
