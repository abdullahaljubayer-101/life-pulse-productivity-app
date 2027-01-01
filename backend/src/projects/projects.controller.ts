import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put, Query } from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  changeProjectSchema,
  deleteProjectSchema,
  newProjectSchema,
  projectPageSchema,
  projectSchema,
  projectsSchema,
  shareProjectSchema,
  stoppedSharingSchema,
  type ChangeProject,
  type NewProject,
  type Project,
  type Todo,
} from "@life-pulse/shared";
import type { z } from "zod";
import { IdPipe } from "../common/request/id.pipe.ts";
import { Current, GuestsToo } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { ProjectsService } from "./projects.service.ts";

@ApiTags("Projects")
@Controller("projects")
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  @GuestsToo()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "All own projects and those of the own groups, with how many of their to-dos are done" })
  @ApiOkResponse({ standardSchema: projectsSchema })
  async list(@Current() current: CurrentSession): Promise<{ projects: Project[] }> {
    return { projects: await this.projects.list(current) };
  }

  @Post()
  @ApiOperation({ summary: "Adds a project" })
  @ApiCreatedResponse({ standardSchema: projectSchema })
  add(@Current() current: CurrentSession, @Body({ schema: newProjectSchema }) input: NewProject): Promise<Project> {
    return this.projects.add(current, input);
  }

  @Get(":id")
  @GuestsToo()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "One project with all its to-dos" })
  @ApiOkResponse({ standardSchema: projectPageSchema })
  show(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<{ project: Project; todos: Todo[] }> {
    return this.projects.show(current, id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Changes the name or the deadline, or finishes the project" })
  @ApiOkResponse({ standardSchema: projectSchema })
  change(
    @Current() current: CurrentSession,
    @Param("id", IdPipe) id: string,
    @Body({ schema: changeProjectSchema }) input: ChangeProject,
  ): Promise<Project> {
    return this.projects.change(current, id, input);
  }

  @Put(":id/group")
  @ApiOperation({ summary: "Shares a private project with a group. Its to-dos go with it" })
  @ApiOkResponse({ standardSchema: projectSchema })
  share(
    @Current() current: CurrentSession,
    @Param("id", IdPipe) id: string,
    @Body({ schema: shareProjectSchema }) { groupId }: z.infer<typeof shareProjectSchema>,
  ): Promise<Project> {
    return this.projects.share(current, id, groupId);
  }

  @Delete(":id/group")
  @ApiOperation({ summary: "Stops sharing. The project goes back to who has shared it, with all its to-dos" })
  @ApiOkResponse({ standardSchema: stoppedSharingSchema })
  async stopSharing(@Current() current: CurrentSession, @Param("id", IdPipe) id: string): Promise<{ project: Project | null }> {
    return { project: await this.projects.stopSharing(current, id) };
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Deletes a project. Its to-dos stay, or go with `?todos=delete`. Those of a shared one always go" })
  @ApiNoContentResponse()
  remove(
    @Current() current: CurrentSession,
    @Param("id", IdPipe) id: string,
    @Query({ schema: deleteProjectSchema }) { todos }: z.infer<typeof deleteProjectSchema>,
  ): Promise<void> {
    return this.projects.remove(current, id, todos === "delete");
  }
}
