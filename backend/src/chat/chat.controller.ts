import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put, Query, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBody, ApiConsumes, ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import {
  changeMessageSchema,
  channelSchema,
  chatsSchema,
  maxPhotoSize,
  messageSchema,
  messagesSchema,
  newMessageSchema,
  newPhotoSchema,
  photoLinkSchema,
  reactionSchema,
  readSchema,
  sampleAnswerSchema,
  seenSchema,
  type Blocked,
  type Channel,
  type Chat,
  type Message,
  type Messages,
  type NewMessage,
  type NewPhoto,
  type PhotoLink,
  type ReactionEmoji,
  type Seen,
} from "@life-pulse/shared";
import { z } from "zod";
import { fieldError } from "../common/errors/app-error.ts";
import { IdPipe } from "../common/request/id.pipe.ts";
import { Network } from "../common/request/network.pipe.ts";
import { CurrentGroup, GroupRoleGuard } from "../groups/group-role.guard.ts";
import { LiveService } from "../live/live.service.ts";
import type { OwnGroup } from "../ports/group-repository.ts";
import { Current, GuestsToo } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { ChatService } from "./chat.service.ts";

const number = z.coerce.number().int().min(0).max(2_147_483_647);
const messagesQuery = z.object({ before: number.optional(), since: number.optional() });

@ApiTags("Chat")
@Controller()
@GuestsToo()
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly live: LiveService,
  ) {}

  @Get("chats")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "For each group: how many messages are new, and the last one. And the people whom you have blocked" })
  @ApiOkResponse({ standardSchema: chatsSchema })
  list(@Current() { user }: CurrentSession): Promise<{ chats: Chat[]; blocked: Blocked[] }> {
    return this.chat.list(user);
  }

  @Get("groups/:id/messages")
  @UseGuards(GroupRoleGuard)
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "The newest 50 messages, or the ones before a number, or everything that has changed since a change" })
  @ApiQuery({ name: "before", required: false })
  @ApiQuery({ name: "since", required: false })
  @ApiOkResponse({ standardSchema: messagesSchema })
  messages(@CurrentGroup() group: OwnGroup, @Query({ schema: messagesQuery }) { before, since }: z.infer<typeof messagesQuery>): Promise<Messages> {
    return since === undefined ? this.chat.listBefore(group, before ?? null) : this.chat.listSince(group, since);
  }

  @Post("groups/:id/messages")
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "Sends a message. With the same id, it is there once" })
  @ApiCreatedResponse({ standardSchema: messageSchema })
  send(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup, @Body({ schema: newMessageSchema }) input: NewMessage, @Network() network: string): Promise<Message> {
    return this.chat.send(user, group, input, network);
  }

  @Post("groups/:id/photos")
  @UseGuards(GroupRoleGuard)
  @UseInterceptors(FileInterceptor("photo", { limits: { fileSize: maxPhotoSize, files: 1, fields: 3, fieldSize: 8_000 } }))
  @ApiOperation({ summary: "Sends a photo with an optional text. JPEG, PNG or WebP, up to 3 MB. It gets smaller, and the place where it was taken is removed" })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: { photo: { type: "string", format: "binary" }, id: { type: "string" }, text: { type: "string" }, replyToId: { type: "string" } },
    },
  })
  @ApiCreatedResponse({ standardSchema: messageSchema })
  sendPhoto(
    @Current() { user }: CurrentSession,
    @CurrentGroup() group: OwnGroup,
    @Body({ schema: newPhotoSchema }) input: NewPhoto,
    @UploadedFile() photo: { buffer: Uint8Array } | undefined,
    @Network() network: string,
  ): Promise<Message> {
    if (!photo) throw fieldError("photo", "Please choose a photo.");
    return this.chat.sendPhoto(user, group, input, photo.buffer, network);
  }

  @Get("groups/:id/photos/:photoId")
  @UseGuards(GroupRoleGuard)
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "The address of a photo in this chat, for 5 minutes" })
  @ApiOkResponse({ standardSchema: photoLinkSchema })
  photo(@CurrentGroup() group: OwnGroup, @Param("photoId", IdPipe) id: string): Promise<PhotoLink> {
    return this.chat.linkToPhoto(group, id);
  }

  @Patch("groups/:id/messages/:messageId")
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "Changes an own message, for 24 hours" })
  @ApiOkResponse({ standardSchema: messageSchema })
  edit(
    @Current() { user }: CurrentSession,
    @CurrentGroup() group: OwnGroup,
    @Param("messageId", IdPipe) id: string,
    @Body({ schema: changeMessageSchema }) { text }: z.infer<typeof changeMessageSchema>,
    @Network() network: string,
  ): Promise<Message> {
    return this.chat.edit(user, group, id, text, network);
  }

  @Post("groups/:id/sample-answer")
  @HttpCode(200)
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "A sample person answers the last message with a ready-made text, if it has no answer yet. Only in a sample group" })
  @ApiOkResponse({ standardSchema: sampleAnswerSchema })
  async answerAsSample(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup, @Network() network: string): Promise<{ message: Message | null }> {
    return { message: await this.chat.answerAsSample(user, group, network) };
  }

  @Delete("groups/:id/messages/:messageId")
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "Deletes an own message, or any message for the owner of the group. Its place stays" })
  @ApiOkResponse({ standardSchema: messageSchema })
  remove(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup, @Param("messageId", IdPipe) id: string, @Network() network: string): Promise<Message> {
    return this.chat.remove(user, group, id, network);
  }

  @Put("groups/:id/messages/:messageId/reactions/:emoji")
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "Adds a reaction" })
  @ApiOkResponse({ standardSchema: messageSchema })
  react(
    @Current() { user }: CurrentSession,
    @CurrentGroup() group: OwnGroup,
    @Param("messageId", IdPipe) id: string,
    @Param("emoji", { schema: reactionSchema }) emoji: ReactionEmoji,
    @Network() network: string,
  ): Promise<Message> {
    return this.chat.react(user, group, id, emoji, true, network);
  }

  @Delete("groups/:id/messages/:messageId/reactions/:emoji")
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "Takes a reaction back" })
  @ApiOkResponse({ standardSchema: messageSchema })
  takeBack(
    @Current() { user }: CurrentSession,
    @CurrentGroup() group: OwnGroup,
    @Param("messageId", IdPipe) id: string,
    @Param("emoji", { schema: reactionSchema }) emoji: ReactionEmoji,
    @Network() network: string,
  ): Promise<Message> {
    return this.chat.react(user, group, id, emoji, false, network);
  }

  @Put("groups/:id/read")
  @UseGuards(GroupRoleGuard)
  @HttpCode(204)
  @ApiOperation({ summary: "Everything up to this message is read" })
  @ApiNoContentResponse()
  read(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup, @Body({ schema: readSchema }) { number: last }: z.infer<typeof readSchema>, @Network() network: string): Promise<void> {
    return this.chat.read(user, group, last, network);
  }

  @Post("groups/:id/channel")
  @UseGuards(GroupRoleGuard)
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "A pass to listen on the live channel of this group for 10 minutes" })
  @ApiOkResponse({ standardSchema: channelSchema })
  channel(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup): Promise<Channel> {
    return this.live.open(user, group);
  }

  @Post("groups/:id/seen")
  @UseGuards(GroupRoleGuard)
  @HttpCode(200)
  @ApiOperation({ summary: "Once a minute while the chat is on the screen. Says who else is there, and how far everybody has read" })
  @ApiOkResponse({ standardSchema: seenSchema })
  seen(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup): Promise<Seen> {
    return this.chat.seen(user, group);
  }

  @Post("groups/:id/typing")
  @UseGuards(GroupRoleGuard)
  @HttpCode(204)
  @ApiOperation({ summary: "This person is writing a message right now" })
  @ApiNoContentResponse()
  typing(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup, @Network() network: string): Promise<void> {
    return this.chat.typing(user, group, network);
  }
}
