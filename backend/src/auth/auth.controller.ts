import { Body, Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  codeSentSchema,
  confirmSignUpSchema,
  doneSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  signedInSchema,
  signInSchema,
  signUpConfirmedSchema,
  signUpSchema,
  type CodeSent,
  type Done,
  type SignedIn,
  type SignUpConfirmed,
} from "@life-pulse/shared";
import type { Request, Response } from "express";
import type { z } from "zod";
import { GroupsService } from "../groups/groups.service.ts";
import { Current, GuestsToo, OnlyRealAccounts, Public } from "../sessions/session.guard.ts";
import { SessionTransport } from "../sessions/session-transport.ts";
import { SessionsService, type CurrentSession } from "../sessions/sessions.service.ts";
import { FrontDoor } from "./front-door.ts";
import { PasswordsService } from "./passwords.service.ts";
import { SignInService } from "./sign-in.service.ts";
import { SignUpService } from "./sign-up.service.ts";

@ApiTags("Accounts")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly door: FrontDoor,
    private readonly signUps: SignUpService,
    private readonly signIns: SignInService,
    private readonly passwords: PasswordsService,
    private readonly sessions: SessionsService,
    private readonly transport: SessionTransport,
    private readonly groups: GroupsService,
  ) {}

  @Post("sign-up")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "Sends a code by email. The answer is the same for every address" })
  @ApiOkResponse({ standardSchema: codeSentSchema })
  signUp(@Body({ schema: signUpSchema }) input: z.infer<typeof signUpSchema>, @Req() request: Request): Promise<CodeSent> {
    return this.signUps.start(input, this.door.visitorOf(request));
  }

  @Post("sign-up/confirm")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "Checks the code. A new person sends it again with a password" })
  @ApiOkResponse({ standardSchema: signUpConfirmedSchema })
  async confirmSignUp(
    @Body({ schema: confirmSignUpSchema }) input: z.infer<typeof confirmSignUpSchema>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SignUpConfirmed> {
    const arrival = await this.signUps.confirm(input, this.door.visitorOf(request));
    return arrival === "choose_password" ? { next: arrival } : this.door.letIn(request, response, arrival);
  }

  @Post("sign-in")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "Opens a session with email and password" })
  @ApiOkResponse({ standardSchema: signedInSchema })
  async signIn(
    @Body({ schema: signInSchema }) input: z.infer<typeof signInSchema>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SignedIn> {
    const arrival = await this.signIns.signIn(input, this.door.visitorOf(request));
    return this.door.letIn(request, response, arrival);
  }

  @Post("forgot")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "Sends a code for a new password. The answer is the same for every address" })
  @ApiOkResponse({ standardSchema: codeSentSchema })
  forgot(
    @Body({ schema: forgotPasswordSchema }) input: z.infer<typeof forgotPasswordSchema>,
    @Req() request: Request,
  ): Promise<CodeSent> {
    return this.passwords.forgot(input, this.door.visitorOf(request));
  }

  @Post("reset")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "Saves a new password with a code, and ends the sessions on all devices" })
  @ApiOkResponse({ standardSchema: signedInSchema })
  async reset(
    @Body({ schema: resetPasswordSchema }) input: z.infer<typeof resetPasswordSchema>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SignedIn> {
    const arrival = await this.passwords.reset(input, this.door.visitorOf(request));
    return this.door.letIn(request, response, arrival);
  }

  @Post("sign-out")
  @GuestsToo()
  @HttpCode(200)
  @ApiOperation({ summary: "Ends this session. For a demo visitor, it ends the visit. A guest of a demo leaves the group" })
  @ApiOkResponse({ standardSchema: doneSchema })
  async signOut(
    @Current() current: CurrentSession,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Done> {
    // The others in the chat see that a guest has gone.
    if (current.user.kind === "guest") await this.groups.leaveAll(current.user);
    await this.sessions.leave(current);
    this.transport.forget(request, response);
    return { done: true };
  }

  @Post("sign-out-everywhere")
  @OnlyRealAccounts("Your demo is only open on this device. Use Leave the demo.")
  @HttpCode(200)
  @ApiOperation({ summary: "Ends the sessions of Life Pulse on all devices, also this one" })
  @ApiOkResponse({ standardSchema: doneSchema })
  async signOutEverywhere(
    @Current() { user }: CurrentSession,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Done> {
    await this.sessions.endAll(user.id);
    this.transport.forget(request, response);
    return { done: true };
  }
}
