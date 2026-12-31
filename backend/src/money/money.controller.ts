import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put } from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  budgetSchema,
  changeEntrySchema,
  entrySchema,
  moneyMonthSchema,
  newEntrySchema,
  setBudgetSchema,
  type Budget,
  type ChangeEntry,
  type Entry,
  type MoneyMonth,
  type NewEntry,
  type SetBudget,
} from "@life-pulse/shared";
import { IdPipe } from "../common/request/id.pipe.ts";
import { MonthPipe } from "../common/request/month.pipe.ts";
import { Current } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { MoneyService } from "./money.service.ts";

@ApiTags("Money")
@Controller("money")
export class MoneyController {
  constructor(private readonly money: MoneyService) {}

  @Get("months/:month")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "One month with its sums, its budget and its entries, in the currency of this person" })
  @ApiOkResponse({ standardSchema: moneyMonthSchema })
  showMonth(@Current() current: CurrentSession, @Param("month", MonthPipe) month: string): Promise<MoneyMonth> {
    return this.money.showMonth(current, month);
  }

  @Put("budgets/:month")
  @ApiOperation({ summary: "Sets the budget from this month on, until the next one. Earlier months stay as they are" })
  @ApiOkResponse({ standardSchema: budgetSchema })
  setBudget(
    @Current() current: CurrentSession,
    @Param("month", MonthPipe) month: string,
    @Body({ schema: setBudgetSchema }) input: SetBudget,
  ): Promise<Budget> {
    return this.money.setBudget(current, month, input);
  }

  @Post("entries")
  @ApiOperation({ summary: "Adds spending or income. The amount is a whole number of the smallest unit, like poisha" })
  @ApiCreatedResponse({ standardSchema: entrySchema })
  add(@Current() current: CurrentSession, @Body({ schema: newEntrySchema }) input: NewEntry): Promise<Entry> {
    return this.money.add(current, input);
  }

  @Get("entries/:id")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "One entry" })
  @ApiOkResponse({ standardSchema: entrySchema })
  show(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<Entry> {
    return this.money.show(current, id);
  }

  @Patch("entries/:id")
  @ApiOperation({ summary: "Changes parts of an entry. Its currency stays" })
  @ApiOkResponse({ standardSchema: entrySchema })
  change(
    @Current() current: CurrentSession,
    @Param("id", IdPipe) id: string,
    @Body({ schema: changeEntrySchema }) input: ChangeEntry,
  ): Promise<Entry> {
    return this.money.change(current, id, input);
  }

  @Delete("entries/:id")
  @HttpCode(204)
  @ApiOperation({ summary: "Deletes an entry" })
  @ApiNoContentResponse()
  remove(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<void> {
    return this.money.remove(current, id);
  }
}
