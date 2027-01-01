import { Body, Controller, Get, Header, HttpCode, Param, Post } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { groupPageSchema, invitePreviewSchema, joinGroupSchema, type GroupPage, type InvitePreview } from "@life-pulse/shared";
import type { z } from "zod";
import { RateLimit } from "../limits/rate-limit.guard.ts";
import { Current, Public } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { InvitesService } from "./invites.service.ts";

/** A code has more than a million times a billion possibilities, and this is for somebody who tries all the same. */
export const inviteTries = { name: "invite-tries:network", max: 300, seconds: 60 * 60, reason: "Too many tries from your network." };

@ApiTags("Groups")
@Controller("invites")
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Get(":code")
  @Public()
  @RateLimit(inviteTries)
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "What a link opens: only the name of the group, and how many people are in it" })
  @ApiOkResponse({ standardSchema: invitePreviewSchema })
  preview(@Param("code") code: string): Promise<InvitePreview> {
    return this.invites.preview(code);
  }

  @Post("join")
  @HttpCode(200)
  @RateLimit(inviteTries)
  @ApiOperation({ summary: "Joins a group with its code" })
  @ApiOkResponse({ standardSchema: groupPageSchema })
  join(@Current() { user }: CurrentSession, @Body({ schema: joinGroupSchema }) { code }: z.infer<typeof joinGroupSchema>): Promise<GroupPage> {
    return this.invites.join(user, code);
  }
}
