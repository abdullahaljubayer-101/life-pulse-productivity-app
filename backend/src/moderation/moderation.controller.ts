import { Controller, Delete, HttpCode, Param, Post, Put, UseGuards } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { blocksSchema, reportedSchema, type Blocked, type Reported } from "@life-pulse/shared";
import { IdPipe } from "../common/request/id.pipe.ts";
import { CurrentGroup, GroupRoleGuard } from "../groups/group-role.guard.ts";
import type { OwnGroup } from "../ports/group-repository.ts";
import { Current, GuestsToo } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { BlocksService } from "./blocks.service.ts";
import { ReportsService } from "./reports.service.ts";

@ApiTags("Chat")
@Controller()
export class ModerationController {
  constructor(
    private readonly blocks: BlocksService,
    private readonly reports: ReportsService,
  ) {}

  @Put("blocks/:personId")
  @ApiOperation({ summary: "Blocks somebody from one of your groups. They are not told, and the apps hide what they write. The list comes with the chats" })
  @ApiOkResponse({ standardSchema: blocksSchema })
  async block(@Current() { user }: CurrentSession, @Param("personId", IdPipe) personId: string): Promise<{ blocked: Blocked[] }> {
    return { blocked: await this.blocks.block(user.id, personId) };
  }

  @Delete("blocks/:personId")
  @ApiOperation({ summary: "Takes a block back" })
  @ApiOkResponse({ standardSchema: blocksSchema })
  async takeBack(@Current() { user }: CurrentSession, @Param("personId", IdPipe) personId: string): Promise<{ blocked: Blocked[] }> {
    return { blocked: await this.blocks.takeBack(user.id, personId) };
  }

  @Post("groups/:id/messages/:messageId/report")
  @GuestsToo()
  @HttpCode(200)
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "Sends a copy of a message to the person who runs Life Pulse, once. The demo only shows this email" })
  @ApiOkResponse({ standardSchema: reportedSchema })
  report(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup, @Param("messageId", IdPipe) messageId: string): Promise<Reported> {
    return this.reports.report(user, group, messageId);
  }
}
