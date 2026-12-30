import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Patch,
  Post,
  Put,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBody, ApiConsumes, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  changePasswordSchema,
  changeProfileSchema,
  deleteAccountSchema,
  doneSchema,
  exportSchema,
  maxPhotoSize,
  profileSchema,
  type ChangeProfile,
  type Done,
  type Export,
  type Profile,
} from "@life-pulse/shared";
import type { Request, Response } from "express";
import type { z } from "zod";
import { PasswordsService } from "../auth/passwords.service.ts";
import { fieldError } from "../common/errors/app-error.ts";
import { clientNetwork } from "../common/request/client-network.ts";
import { SETTINGS } from "../config/config.module.ts";
import type { Settings } from "../config/settings.ts";
import { Current, OnlyRealAccounts } from "../sessions/session.guard.ts";
import { SessionTransport } from "../sessions/session-transport.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { ProfileService } from "./profile.service.ts";

@ApiTags("Profile")
@Controller("me")
export class ProfileController {
  constructor(
    @Inject(SETTINGS) private readonly settings: Settings,
    private readonly profiles: ProfileService,
    private readonly passwords: PasswordsService,
    private readonly transport: SessionTransport,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "The person who is logged in" })
  @ApiOkResponse({ standardSchema: profileSchema })
  show(@Current() current: CurrentSession): Promise<Profile> {
    return this.profiles.show(current);
  }

  @Patch()
  @ApiOperation({ summary: "Changes the name, time zone, currency or theme" })
  @ApiOkResponse({ standardSchema: profileSchema })
  change(
    @Current() current: CurrentSession,
    @Body({ schema: changeProfileSchema }) change: ChangeProfile,
  ): Promise<Profile> {
    return this.profiles.change(current, change);
  }

  @Put("photo")
  @UseInterceptors(FileInterceptor("photo", { limits: { fileSize: maxPhotoSize, files: 1, fields: 0 } }))
  @ApiOperation({ summary: "Changes the profile photo. JPEG, PNG or WebP, up to 3 MB" })
  @ApiConsumes("multipart/form-data")
  @ApiBody({ schema: { type: "object", properties: { photo: { type: "string", format: "binary" } } } })
  @ApiOkResponse({ standardSchema: profileSchema })
  changePhoto(
    @Current() current: CurrentSession,
    @UploadedFile() photo: { buffer: Uint8Array } | undefined,
    @Req() request: Request,
  ): Promise<Profile> {
    if (!photo) throw fieldError("photo", "Please choose a photo.");
    return this.profiles.changePhoto(current, photo.buffer, clientNetwork(request, this.settings.isOnVercel));
  }

  @Delete("photo")
  @ApiOperation({ summary: "Removes the profile photo" })
  @ApiOkResponse({ standardSchema: profileSchema })
  removePhoto(@Current() current: CurrentSession): Promise<Profile> {
    return this.profiles.removePhoto(current);
  }

  @Put("password")
  @OnlyRealAccounts("The demo has no password, so there is nothing to change here.")
  @ApiOperation({ summary: "Changes the password for all my apps, and logs out all other devices" })
  @ApiOkResponse({ standardSchema: doneSchema })
  async changePassword(
    @Current() current: CurrentSession,
    @Body({ schema: changePasswordSchema }) input: z.infer<typeof changePasswordSchema>,
  ): Promise<Done> {
    await this.passwords.change(current, input);
    return { done: true };
  }

  @Get("export")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Everything that Life Pulse knows about this person" })
  @ApiOkResponse({ standardSchema: exportSchema })
  export(@Current() { user }: CurrentSession): Promise<Export> {
    return this.profiles.export(user);
  }

  // Not a DELETE request, because it needs the password in its body, and not everything on the way passes that on.
  @Post("delete")
  @OnlyRealAccounts("The demo has no account to delete. Leave the demo, and its data is gone at once.")
  @HttpCode(200)
  @ApiOperation({ summary: "Deletes everything in Life Pulse. The login stays for my other apps" })
  @ApiOkResponse({ standardSchema: doneSchema })
  async delete(
    @Current() { user }: CurrentSession,
    @Body({ schema: deleteAccountSchema }) { password }: z.infer<typeof deleteAccountSchema>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Done> {
    await this.profiles.delete(user, password);
    this.transport.forget(request, response);
    return { done: true };
  }
}
