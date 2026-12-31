import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { categoriesSchema, categorySchema, newCategorySchema, type Category } from "@life-pulse/shared";
import type { z } from "zod";
import { IdPipe } from "../common/request/id.pipe.ts";
import { Current } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { CategoriesService } from "./categories.service.ts";

type Name = z.infer<typeof newCategorySchema>;

@ApiTags("Categories")
@Controller("categories")
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "The categories of this person, by name" })
  @ApiOkResponse({ standardSchema: categoriesSchema })
  async list(@Current() current: CurrentSession): Promise<{ categories: Category[] }> {
    return { categories: await this.categories.list(current) };
  }

  @Post()
  @ApiOperation({ summary: "Adds a category" })
  @ApiCreatedResponse({ standardSchema: categorySchema })
  add(@Current() current: CurrentSession, @Body({ schema: newCategorySchema }) { name }: Name): Promise<Category> {
    return this.categories.add(current, name);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Renames a category" })
  @ApiOkResponse({ standardSchema: categorySchema })
  rename(
    @Current() current: CurrentSession,
    @Param("id", IdPipe) id: string,
    @Body({ schema: newCategorySchema }) { name }: Name,
  ): Promise<Category> {
    return this.categories.rename(current, id, name);
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Deletes a category. Its to-dos stay" })
  @ApiNoContentResponse()
  remove(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<void> {
    return this.categories.remove(current, id);
  }
}
