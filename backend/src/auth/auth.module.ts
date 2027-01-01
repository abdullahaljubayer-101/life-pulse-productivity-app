import { Module } from "@nestjs/common";
import { EmailsModule } from "../emails/emails.module.ts";
import { GroupsModule } from "../groups/groups.module.ts";
import { AuthController } from "./auth.controller.ts";
import { CodesService } from "./codes.service.ts";
import { FrontDoor } from "./front-door.ts";
import { KnownDevices } from "./known-devices.ts";
import { PasswordsService } from "./passwords.service.ts";
import { PeopleService } from "./people.service.ts";
import { SignInService } from "./sign-in.service.ts";
import { SignUpService } from "./sign-up.service.ts";

@Module({
  imports: [EmailsModule, GroupsModule],
  controllers: [AuthController],
  providers: [CodesService, FrontDoor, KnownDevices, PasswordsService, PeopleService, SignInService, SignUpService],
  exports: [PasswordsService],
})
export class AuthModule {}
