import { Controller, Get, Header, Inject, Query } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  calendarQuestionSchema,
  calendarSchema,
  daysBetween,
  longestCalendar,
  searchQuestionSchema,
  searchSchema,
  type Project,
  type Todo,
} from "@life-pulse/shared";
import type { z } from "zod";
import { fieldError } from "../common/errors/app-error.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import { toProject } from "../projects/project-answers.ts";
import { Current } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toTodo } from "../todos/todo-answers.ts";

interface Found {
  todos: Todo[];
  projects: Project[];
}

/** Of each kind. Somebody who gets more writes another letter. */
const mostFound = 20;

/** Looks into every part of the app at once. */
@ApiTags("Calendar and search")
@Controller()
export class OverviewController {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  @Get("calendar")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Everything with a date from one day to another. The apps count the later days of what repeats" })
  @ApiOkResponse({ standardSchema: calendarSchema })
  async calendar(
    @Current() { user }: CurrentSession,
    @Query({ schema: calendarQuestionSchema }) { from, to }: z.infer<typeof calendarQuestionSchema>,
  ): Promise<Found> {
    const length = daysBetween(from, to) + 1;
    if (length < 1 || length > longestCalendar) throw fieldError("to", `Please ask for 1 to ${longestCalendar} days.`);
    const { todos, projects } = this.database.repositories;
    return {
      todos: (await todos.listOfDays(user.id, from, to)).map(toTodo),
      projects: (await projects.listOfDays(user.id, from, to)).map(toProject),
    };
  }

  @Get("search")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: `Finds a text in to-dos, their notes and steps, and in projects. At most ${mostFound} of each` })
  @ApiOkResponse({ standardSchema: searchSchema })
  async search(
    @Current() { user }: CurrentSession,
    @Query({ schema: searchQuestionSchema }) { text }: z.infer<typeof searchQuestionSchema>,
  ): Promise<Found> {
    const { todos, projects } = this.database.repositories;
    return {
      todos: (await todos.search(user.id, text, mostFound)).map(toTodo),
      projects: (await projects.search(user.id, text, mostFound)).map(toProject),
    };
  }
}
