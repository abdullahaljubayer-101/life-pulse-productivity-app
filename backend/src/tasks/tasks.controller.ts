import { Controller, Get, Header, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../sessions/session.guard.ts";
import { CleanupService } from "./cleanup.service.ts";
import { CronGuard } from "./cron.guard.ts";

/** For the schedule in vercel.json. */
@ApiTags("Tasks")
@Controller("tasks")
export class TasksController {
  constructor(private readonly cleanup: CleanupService) {}

  /** A GET request, because the schedule of Vercel sends nothing else. */
  @Get("nightly")
  @Public()
  @UseGuards(CronGuard)
  @Header("Cache-Control", "no-store")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Removes ended demo visits, sessions, codes and files" })
  @ApiOkResponse({ description: "It ran, or it ran today already" })
  async nightly(): Promise<{ ran: boolean }> {
    return { ran: await this.cleanup.runForToday() };
  }
}
