import { Module } from "@nestjs/common";
import { SamplesController } from "./samples.controller.ts";

@Module({ controllers: [SamplesController] })
export class SamplesModule {}
