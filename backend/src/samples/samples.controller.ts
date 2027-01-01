import { Controller, Delete, Get, Header, HttpCode, Inject, Post } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { samplesSchema, type Samples } from "@life-pulse/shared";
import { AppError } from "../common/errors/app-error.ts";
import { GroupsService } from "../groups/groups.service.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits } from "../limits/limits.ts";
import type { Database, Repositories } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import { Current } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { addSamples, missingParts } from "./first-things.ts";

@ApiTags("Sample data")
@Controller("me/sample-data")
export class SamplesController {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
    private readonly groups: GroupsService,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "How many samples there are, and how many of them the person has changed or ticked off" })
  @ApiOkResponse({ standardSchema: samplesSchema })
  count(@Current() { user }: CurrentSession): Promise<Samples> {
    return count(this.database.repositories, user.id);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: "Adds the samples of every part of the app that has none" })
  @ApiOkResponse({ standardSchema: samplesSchema })
  async add(@Current() { user }: CurrentSession): Promise<Samples> {
    await this.limiter.take(limits.samples, user.id);
    // Somebody who taps twice waits here for the first tap, and does not get everything twice.
    return this.database.change(user.id, async (own) => {
      const parts = missingParts(await count(own, user.id));
      if (!Object.values(parts).includes(true)) throw new AppError("not_allowed", "The sample data is here already.");
      await addSamples(own, user, new Date(), parts);
      return count(own, user.id);
    });
  }

  @Delete()
  @ApiOperation({ summary: "Removes all samples, also changed ones. Everything that the person has added stays" })
  @ApiOkResponse({ standardSchema: samplesSchema })
  async remove(@Current() { user }: CurrentSession): Promise<Samples> {
    await this.limiter.take(limits.changes, user.id);
    await this.groups.removeSamples(user);
    return this.database.change(user.id, async (own) => {
      await own.todos.removeSamples(user.id);
      await own.projects.removeSamples(user.id);
      await own.habits.removeSamples(user.id);
      await own.money.removeSamples(user.id);
      return count(own, user.id);
    });
  }
}

async function count(own: Repositories, ownerId: string): Promise<Samples> {
  const todos = await own.todos.countSamples(ownerId);
  const projects = await own.projects.countSamples(ownerId);
  const habits = await own.habits.countSamples(ownerId);
  const entries = await own.money.countSamples(ownerId);
  const groups = await own.groups.countSamples(ownerId);
  const changed = todos.changed + projects.changed + habits.changed + entries.changed + groups.changed;
  return { todos: todos.all, projects: projects.all, habits: habits.all, entries: entries.all, groups: groups.all, changed };
}
