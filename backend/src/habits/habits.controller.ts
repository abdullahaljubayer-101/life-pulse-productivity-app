import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put } from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  changeHabitSchema,
  countHabitSchema,
  habitSchema,
  habitsSchema,
  newHabitSchema,
  tickHabitSchema,
  type ChangeHabit,
  type Habit,
  type NewHabit,
} from "@life-pulse/shared";
import type { z } from "zod";
import { DayPipe } from "../common/request/day.pipe.ts";
import { IdPipe } from "../common/request/id.pipe.ts";
import { Current } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { HabitsService } from "./habits.service.ts";

@ApiTags("Habits")
@Controller("habits")
export class HabitsController {
  constructor(private readonly habits: HabitsService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "All habits with their last 8 days, also the stopped ones" })
  @ApiOkResponse({ standardSchema: habitsSchema })
  async list(@Current() current: CurrentSession): Promise<{ habits: Habit[] }> {
    return { habits: await this.habits.list(current) };
  }

  @Post()
  @ApiOperation({ summary: "Adds a habit. Only the name is needed" })
  @ApiCreatedResponse({ standardSchema: habitSchema })
  add(@Current() current: CurrentSession, @Body({ schema: newHabitSchema }) input: NewHabit): Promise<Habit> {
    return this.habits.add(current, input);
  }

  @Get(":id")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "One habit" })
  @ApiOkResponse({ standardSchema: habitSchema })
  show(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<Habit> {
    return this.habits.show(current, id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Changes parts of a habit, stops it, or starts it again with a new streak" })
  @ApiOkResponse({ standardSchema: habitSchema })
  change(
    @Current() current: CurrentSession,
    @Param("id", IdPipe) id: string,
    @Body({ schema: changeHabitSchema }) input: ChangeHabit,
  ): Promise<Habit> {
    return this.habits.change(current, id, input);
  }

  @Put(":id/days/:day")
  @ApiOperation({ summary: "Ticks a day off, or takes the tick back. Works for today and the 7 days before" })
  @ApiOkResponse({ standardSchema: habitSchema })
  tick(
    @Current() current: CurrentSession,
    @Param("id", IdPipe) id: string,
    @Param("day", DayPipe) day: string,
    @Body({ schema: tickHabitSchema }) { isDone }: z.infer<typeof tickHabitSchema>,
  ): Promise<Habit> {
    return this.habits.tap(current, id, { day, isDone });
  }

  @Post(":id/days/:day/taps")
  @HttpCode(200)
  @ApiOperation({ summary: "Counts one more or one less. The same tap id counts only once" })
  @ApiOkResponse({ standardSchema: habitSchema })
  count(
    @Current() current: CurrentSession,
    @Param("id", IdPipe) id: string,
    @Param("day", DayPipe) day: string,
    @Body({ schema: countHabitSchema }) { tapId, add }: z.infer<typeof countHabitSchema>,
  ): Promise<Habit> {
    return this.habits.tap(current, id, { day, tapId, add });
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Deletes a habit with all its days" })
  @ApiNoContentResponse()
  remove(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<void> {
    return this.habits.remove(current, id);
  }
}
