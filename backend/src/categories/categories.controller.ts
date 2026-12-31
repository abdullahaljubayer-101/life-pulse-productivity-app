import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { categoriesSchema, categorySchema, newCategorySchema, renameCategorySchema, type Categories, type Category, type NewCategory } from "@life-pulse/shared";
import type { z } from "zod";
import { IdPipe } from "../common/request/id.pipe.ts";
import { Current } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { CategoriesService } from "./categories.service.ts";

type Name = z.infer<typeof renameCategorySchema>;

@ApiTags("Categories")
@Controller("categories")
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "The categories of this person, by name: the ones of to-dos, and the ones of money" })
  @ApiOkResponse({ standardSchema: categoriesSchema })
  list(@Current() current: CurrentSession): Promise<Categories> {
    return this.categories.list(current);
  }

  @Post()
  @ApiOperation({ summary: "Adds a category for to-dos, spending or income" })
  @ApiCreatedResponse({ standardSchema: categorySchema })
  add(@Current() current: CurrentSession, @Body({ schema: newCategorySchema }) input: NewCategory): Promise<Category> {
    return this.categories.add(current, input);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Renames a category" })
  @ApiOkResponse({ standardSchema: categorySchema })
  rename(
    @Current() current: CurrentSession,
    @Param("id", IdPipe) id: string,
    @Body({ schema: renameCategorySchema }) { name }: Name,
  ): Promise<Category> {
    return this.categories.rename(current, id, name);
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Deletes a category. Its to-dos and entries stay" })
  @ApiNoContentResponse()
  remove(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<void> {
    return this.categories.remove(current, id);
  }
}
