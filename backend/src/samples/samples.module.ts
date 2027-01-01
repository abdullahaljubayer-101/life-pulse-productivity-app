import { Module } from "@nestjs/common";
import { GroupsModule } from "../groups/groups.module.ts";
import { SamplesController } from "./samples.controller.ts";

@Module({ imports: [GroupsModule], controllers: [SamplesController] })
export class SamplesModule {}
