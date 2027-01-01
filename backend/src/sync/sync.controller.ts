import { Body, Controller, Header, HttpCode, Post } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { syncAnswerSchema, syncQuestionSchema, type SyncAnswer, type SyncQuestion } from "@life-pulse/shared";
import { Current } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { SyncService } from "./sync.service.ts";

@ApiTags("Phone without internet")
@Controller("sync")
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @Post()
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Saves what was changed on the phone without internet, and answers with everything that is new" })
  @ApiOkResponse({ standardSchema: syncAnswerSchema })
  run(@Current() current: CurrentSession, @Body({ schema: syncQuestionSchema }) question: SyncQuestion): Promise<SyncAnswer> {
    return this.sync.run(current, question);
  }
}
