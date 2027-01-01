import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put } from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  changeStepSchema,
  changeTodoSchema,
  newTodoSchema,
  todoSchema,
  todosSchema,
  type ChangeTodo,
  type NewTodo,
  type Todo,
} from "@life-pulse/shared";
import type { z } from "zod";
import { IdPipe } from "../common/request/id.pipe.ts";
import { Current, GuestsToo } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { TodosService } from "./todos.service.ts";

@ApiTags("To-dos")
@Controller("todos")
@GuestsToo()
export class TodosController {
  constructor(private readonly todos: TodosService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "All open to-dos, and those that were finished today" })
  @ApiOkResponse({ standardSchema: todosSchema })
  async list(@Current() current: CurrentSession): Promise<{ todos: Todo[] }> {
    return { todos: await this.todos.list(current) };
  }

  @Post()
  @ApiOperation({ summary: "Adds a to-do. Only the title is needed" })
  @ApiCreatedResponse({ standardSchema: todoSchema })
  add(@Current() current: CurrentSession, @Body({ schema: newTodoSchema }) input: NewTodo): Promise<Todo> {
    return this.todos.add(current, input);
  }

  @Get(":id")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "One to-do" })
  @ApiOkResponse({ standardSchema: todoSchema })
  show(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<Todo> {
    return this.todos.show(current, id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Changes parts of a to-do. Without a date, its time, reminder and repetition go too" })
  @ApiOkResponse({ standardSchema: todoSchema })
  change(
    @Current() current: CurrentSession,
    @Param("id", IdPipe) id: string,
    @Body({ schema: changeTodoSchema }) input: ChangeTodo,
  ): Promise<Todo> {
    return this.todos.change(current, id, input);
  }

  @Put(":id/done")
  @ApiOperation({ summary: "Ticks a to-do off. One that repeats comes again on its next day" })
  @ApiOkResponse({ standardSchema: todoSchema })
  finish(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<Todo> {
    return this.todos.tick(current, id, true);
  }

  @Delete(":id/done")
  @ApiOperation({ summary: "Takes the tick back, and removes the next one again if nobody has touched it" })
  @ApiOkResponse({ standardSchema: todoSchema })
  reopen(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<Todo> {
    return this.todos.tick(current, id, false);
  }

  @Patch(":id/steps/:stepId")
  @ApiOperation({ summary: "Ticks one step off, or takes the tick back" })
  @ApiOkResponse({ standardSchema: todoSchema })
  changeStep(
    @Current() current: CurrentSession,
    @Param("id", IdPipe) id: string,
    @Param("stepId", IdPipe) stepId: string,
    @Body({ schema: changeStepSchema }) { isDone }: z.infer<typeof changeStepSchema>,
  ): Promise<Todo> {
    return this.todos.changeStep(current, id, stepId, isDone);
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Deletes a to-do. An open one that repeats does not come again" })
  @ApiNoContentResponse()
  remove(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<void> {
    return this.todos.remove(current, id);
  }
}
