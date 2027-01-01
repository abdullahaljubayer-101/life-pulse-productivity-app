import { Controller, Get, Header, Inject, Query } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  calendarQuestionSchema,
  calendarSchema,
  dayIn,
  daysBetween,
  firstDayToTick,
  homeSchema,
  longestCalendar,
  momentOf,
  mostFound,
  projectOrder,
  searchQuestionSchema,
  searchSchema,
  type Calendar,
  type Found,
  type Home,
} from "@life-pulse/shared";
import type { z } from "zod";
import { visibleOwners } from "../changes/moment.ts";
import { fieldError } from "../common/errors/app-error.ts";
import { toGroup } from "../groups/group-answers.ts";
import { toHabit } from "../habits/habit-answers.ts";
import { toEntry } from "../money/entry-answers.ts";
import { MoneyService } from "../money/money.service.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import { toProject } from "../projects/project-answers.ts";
import { Current } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toTodo } from "../todos/todo-answers.ts";

/** Looks into every part of the app at once. */
@ApiTags("Home, calendar and search")
@Controller()
export class OverviewController {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly money: MoneyService,
  ) {}

  @Get("home")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "What Home shows: the to-dos of today, the running habits, the money of this month and the next deadline" })
  @ApiOkResponse({ standardSchema: homeSchema })
  async home(@Current() { user }: CurrentSession): Promise<Home> {
    const today = dayIn(user.timeZone, new Date());
    const { todos, habits, projects, groups } = this.database.repositories;
    const viewer = { user, groups: await groups.listOwn(user.id) };
    const [current, allHabits, allProjects, money] = await Promise.all([
      todos.listCurrent(user.id, momentOf(today, "00:00", user.timeZone)),
      habits.list(user.id, firstDayToTick(today)),
      projects.list(visibleOwners(viewer)),
      this.money.overviewOfNow(user),
    ]);
    const [next] = allProjects.map(toProject(viewer)).sort(projectOrder);
    return {
      todos: current.filter(({ completedAt, dueDay }) => completedAt !== null || (dueDay !== null && dueDay <= today)).map(toTodo(viewer)),
      habits: allHabits.filter(({ stoppedAt }) => stoppedAt === null).map((habit) => toHabit(habit, today)),
      money,
      project: next && next.finishedAt === null ? next : null,
    };
  }

  @Get("calendar")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Everything with a date from one day to another. The apps count the later days of what repeats" })
  @ApiOkResponse({ standardSchema: calendarSchema })
  async calendar(
    @Current() { user }: CurrentSession,
    @Query({ schema: calendarQuestionSchema }) { from, to }: z.infer<typeof calendarQuestionSchema>,
  ): Promise<Calendar> {
    const length = daysBetween(from, to) + 1;
    if (length < 1 || length > longestCalendar) throw fieldError("to", `Please ask for 1 to ${longestCalendar} days.`);
    const { todos, projects, habits, money, groups } = this.database.repositories;
    const viewer = { user, groups: await groups.listOwn(user.id) };
    const [foundTodos, foundProjects, foundHabits, entries] = await Promise.all([
      todos.listOfDays(user.id, from, to),
      projects.listOfDays(visibleOwners(viewer), from, to),
      habits.listOfDays(user.id, from, to),
      money.listOfDays(user.id, from, to),
    ]);
    return {
      todos: foundTodos.map(toTodo(viewer)),
      projects: foundProjects.map(toProject(viewer)),
      habitDays: foundHabits.map(({ id, name, reminderTime, stoppedAt, days }) => ({ id, name, reminderTime, isStopped: stoppedAt !== null, days })),
      entries: entries.map(toEntry),
    };
  }

  @Get("search")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: `Finds a text in to-dos, their notes and steps, in projects, habits, money and the names of groups. At most ${mostFound} of each` })
  @ApiOkResponse({ standardSchema: searchSchema })
  async search(
    @Current() { user }: CurrentSession,
    @Query({ schema: searchQuestionSchema }) { text }: z.infer<typeof searchQuestionSchema>,
  ): Promise<Found> {
    const today = dayIn(user.timeZone, new Date());
    const { todos, projects, habits, money, groups } = this.database.repositories;
    const viewer = { user, groups: await groups.listOwn(user.id) };
    const [foundTodos, foundProjects, foundHabits, entries] = await Promise.all([
      todos.search(visibleOwners(viewer), text, mostFound),
      projects.search(visibleOwners(viewer), text, mostFound),
      habits.search(user.id, text, firstDayToTick(today), mostFound),
      money.search(user.id, text, mostFound),
    ]);
    const foundGroups = viewer.groups.filter(({ name }) => name.toLowerCase().includes(text.toLowerCase())).slice(0, mostFound);
    const members = await groups.listMembers(foundGroups.map(({ id }) => id));
    return {
      todos: foundTodos.map(toTodo(viewer)),
      projects: foundProjects.map(toProject(viewer)),
      habits: foundHabits.map((habit) => toHabit(habit, today)),
      entries: entries.map(toEntry),
      groups: foundGroups.map((group) => toGroup(group, members)),
    };
  }
}
