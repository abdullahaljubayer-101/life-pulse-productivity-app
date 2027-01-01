import { Controller, Get, Header } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { sessionSchema, type Profile } from "@life-pulse/shared";
import { CurrentIfAny, GuestsToo, SessionIfAny } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { ProfileService } from "./profile.service.ts";

@ApiTags("Profile")
@Controller("session")
export class SessionController {
  constructor(private readonly profiles: ProfileService) {}

  @Get()
  @SessionIfAny()
  @GuestsToo()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Who is logged in on this device, or nobody. Both apps ask this first" })
  @ApiOkResponse({ standardSchema: sessionSchema })
  async show(@CurrentIfAny() current: CurrentSession | null): Promise<{ profile: Profile | null }> {
    return { profile: current && (await this.profiles.show(current)) };
  }
}
