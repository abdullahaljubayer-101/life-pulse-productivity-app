import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  emailPreviewsSchema,
  signedInSchema,
  startDemoSchema,
  type EmailPreview,
  type SignedIn,
} from "@life-pulse/shared";
import type { Request, Response } from "express";
import type { z } from "zod";
import { AppError } from "../common/errors/app-error.ts";
import { clientNetwork } from "../common/request/client-network.ts";
import { SETTINGS } from "../config/config.module.ts";
import type { Settings } from "../config/settings.ts";
import { emails } from "../emails/email-contents.ts";
import { CurrentIfAny, SessionIfAny } from "../sessions/session.guard.ts";
import { SessionTransport } from "../sessions/session-transport.ts";
import { SessionsService, type CurrentSession } from "../sessions/sessions.service.ts";
import { DemoService } from "./demo.service.ts";

const exampleCode = "123456";

@ApiTags("Demo")
@Controller("demo")
export class DemoController {
  constructor(
    @Inject(SETTINGS) private readonly settings: Settings,
    private readonly demo: DemoService,
    private readonly sessions: SessionsService,
    private readonly transport: SessionTransport,
  ) {}

  @Post()
  @SessionIfAny()
  @HttpCode(200)
  @ApiOperation({ summary: "Opens a private copy of the demo for a day, or the open one of this device" })
  @ApiOkResponse({ standardSchema: signedInSchema })
  async start(
    @CurrentIfAny() current: CurrentSession | null,
    @Body({ schema: startDemoSchema }) { timeZone }: z.infer<typeof startDemoSchema>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SignedIn> {
    const answer = (token: string | null): SignedIn => ({ next: "signed_in", isNew: false, token, deviceToken: null });
    const client = this.transport.clientOf(request);
    if (current?.user.kind === "demo") return answer(client === "phone" ? this.transport.readToken(request) : null);
    if (current) throw new AppError("not_allowed", "You are logged in. Log out first, and then try the demo.");

    const { nadia, endsAt } = await this.demo.start(clientNetwork(request, this.settings.isOnVercel), timeZone);
    return answer(this.transport.give(request, response, await this.sessions.open(nadia, client, endsAt)));
  }

  @Get("emails")
  @ApiOperation({ summary: "The emails that real accounts get. The demo sends none" })
  @ApiOkResponse({ standardSchema: emailPreviewsSchema })
  showEmails(): { emails: EmailPreview[] } {
    return {
      emails: [
        emails.signUp(exampleCode),
        emails.signUpWithLogin(exampleCode),
        emails.reset(exampleCode),
        emails.passwordChanged(),
        emails.accountDeleted(),
      ],
    };
  }
}
