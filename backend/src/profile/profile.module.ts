import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.ts";
import { EmailsModule } from "../emails/emails.module.ts";
import { FilesModule } from "../files/files.module.ts";
import { GroupsModule } from "../groups/groups.module.ts";
import { ProfileController } from "./profile.controller.ts";
import { ProfileService } from "./profile.service.ts";
import { SessionController } from "./session.controller.ts";

@Module({
  imports: [AuthModule, EmailsModule, FilesModule, GroupsModule],
  controllers: [ProfileController, SessionController],
  providers: [ProfileService],
})
export class ProfileModule {}
