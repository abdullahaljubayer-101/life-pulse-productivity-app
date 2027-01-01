import { Module } from "@nestjs/common";
import { FilesModule } from "../files/files.module.ts";
import { GroupsController } from "./groups.controller.ts";
import { GroupsService } from "./groups.service.ts";
import { InvitesController } from "./invites.controller.ts";
import { InvitesService } from "./invites.service.ts";

@Module({ imports: [FilesModule], controllers: [GroupsController, InvitesController], providers: [GroupsService, InvitesService], exports: [GroupsService, InvitesService] })
export class GroupsModule {}
