import { Module } from "@nestjs/common";
import { FilesModule } from "../files/files.module.ts";
import { ChatController } from "./chat.controller.ts";
import { ChatService } from "./chat.service.ts";

@Module({ imports: [FilesModule], controllers: [ChatController], providers: [ChatService], exports: [ChatService] })
export class ChatModule {}
