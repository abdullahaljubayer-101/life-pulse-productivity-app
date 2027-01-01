import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  changeGroupSchema,
  groupPageSchema,
  groupsSchema,
  inviteSchema,
  leaveGroupSchema,
  leftGroupSchema,
  newGroupSchema,
  type Group,
  type GroupPage,
  type Invite,
  type LeftGroup,
  type NewGroup,
} from "@life-pulse/shared";
import type { z } from "zod";
import { IdPipe } from "../common/request/id.pipe.ts";
import type { OwnGroup } from "../ports/group-repository.ts";
import { Current, GuestsToo } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { CurrentGroup, GroupRoleGuard, OnlyOwner } from "./group-role.guard.ts";
import { GroupsService } from "./groups.service.ts";
import { InvitesService } from "./invites.service.ts";

@ApiTags("Groups")
@Controller("groups")
export class GroupsController {
  constructor(
    private readonly groups: GroupsService,
    private readonly invites: InvitesService,
  ) {}

  @Get()
  @GuestsToo()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "All groups of this person, with their members" })
  @ApiOkResponse({ standardSchema: groupsSchema })
  async list(@Current() { user }: CurrentSession): Promise<{ groups: Group[] }> {
    return { groups: await this.groups.list(user) };
  }

  @Post()
  @ApiOperation({ summary: "Makes a group. Whoever makes it is its owner" })
  @ApiCreatedResponse({ standardSchema: groupPageSchema })
  add(@Current() { user }: CurrentSession, @Body({ schema: newGroupSchema }) input: NewGroup): Promise<GroupPage> {
    return this.groups.add(user, input);
  }

  @Get(":id")
  @GuestsToo()
  @UseGuards(GroupRoleGuard)
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "One group, with its members and its link" })
  @ApiOkResponse({ standardSchema: groupPageSchema })
  show(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup): Promise<GroupPage> {
    return this.groups.show(user, group.id);
  }

  @Patch(":id")
  @UseGuards(GroupRoleGuard)
  @OnlyOwner()
  @ApiOperation({ summary: "Changes the name" })
  @ApiOkResponse({ standardSchema: groupPageSchema })
  rename(
    @Current() { user }: CurrentSession,
    @CurrentGroup() group: OwnGroup,
    @Body({ schema: changeGroupSchema }) { name }: z.infer<typeof changeGroupSchema>,
  ): Promise<GroupPage> {
    return this.groups.rename(user, group.id, name);
  }

  @Delete(":id")
  @UseGuards(GroupRoleGuard)
  @OnlyOwner()
  @HttpCode(204)
  @ApiOperation({ summary: "Deletes the group for everybody" })
  @ApiNoContentResponse()
  remove(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup): Promise<void> {
    return this.groups.remove(user, group.id);
  }

  @Post(":id/leave")
  @UseGuards(GroupRoleGuard)
  @HttpCode(200)
  @ApiOperation({ summary: "Leaves the group. An owner names the next one. When nobody can be it, the group is deleted" })
  @ApiOkResponse({ standardSchema: leftGroupSchema })
  leave(
    @Current() { user }: CurrentSession,
    @CurrentGroup() group: OwnGroup,
    @Body({ schema: leaveGroupSchema }) { newOwnerId }: z.infer<typeof leaveGroupSchema>,
  ): Promise<LeftGroup> {
    return this.groups.leave(user, group.id, newOwnerId);
  }

  @Delete(":id/members/:memberId")
  @UseGuards(GroupRoleGuard)
  @OnlyOwner()
  @ApiOperation({ summary: "Removes a member, who cannot come back with a link" })
  @ApiOkResponse({ standardSchema: groupPageSchema })
  removeMember(
    @Current() { user }: CurrentSession,
    @CurrentGroup() group: OwnGroup,
    @Param("memberId", IdPipe) memberId: string,
  ): Promise<GroupPage> {
    return this.groups.removeMember(user, group.id, memberId);
  }

  @Delete(":id/removed/:memberId")
  @UseGuards(GroupRoleGuard)
  @OnlyOwner()
  @ApiOperation({ summary: "Lets somebody who was removed come back with a link" })
  @ApiOkResponse({ standardSchema: groupPageSchema })
  allowBack(
    @Current() { user }: CurrentSession,
    @CurrentGroup() group: OwnGroup,
    @Param("memberId", IdPipe) memberId: string,
  ): Promise<GroupPage> {
    return this.groups.allowBack(user, group.id, memberId);
  }

  @Put(":id/invite")
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "The link of the group. Every member can share it. A new one is only made when there is none" })
  @ApiOkResponse({ standardSchema: inviteSchema })
  invite(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup): Promise<Invite> {
    return this.invites.open(user, group);
  }

  @Delete(":id/invite")
  @UseGuards(GroupRoleGuard)
  @OnlyOwner()
  @HttpCode(204)
  @ApiOperation({ summary: "Ends the link" })
  @ApiNoContentResponse()
  endInvite(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup): Promise<void> {
    return this.invites.end(user, group);
  }
}
