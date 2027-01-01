import type { Kysely } from "kysely";
import type { ProjectChange, ProjectRepository, ProjectWithCounts } from "../../../ports/project-repository.ts";
import type { Tables } from "../schema.ts";
import { anywhere, dayAsText } from "./days.ts";
import { idOf, isChanged, plainText } from "./sync.ts";

export function createProjectRepository(db: Kysely<Tables>): ProjectRepository {
  const select = (ownerId: string) =>
    db
      .selectFrom("projects")
      .select(["id", "owner_id", "name", "finished_at", "created_at", "is_sample", "changed_at", "field_times"])
      .select(dayAsText("deadline").as("deadline"))
      .select((project) => [
        project
          .selectFrom("todos")
          .select(({ fn }) => fn.countAll<string>().as("count"))
          .whereRef("todos.project_id", "=", "projects.id")
          .as("todo_count"),
        project
          .selectFrom("todos")
          .select(({ fn }) => fn.countAll<string>().as("count"))
          .whereRef("todos.project_id", "=", "projects.id")
          .where("todos.completed_at", "is not", null)
          .as("done_count"),
      ])
      .where("owner_id", "=", ownerId);
  type Row = Awaited<ReturnType<ReturnType<typeof select>["executeTakeFirstOrThrow"]>>;

  const toProject = (row: Row): ProjectWithCounts => ({
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    deadline: row.deadline,
    finishedAt: row.finished_at,
    createdAt: row.created_at,
    isSample: row.is_sample,
    changedAt: row.changed_at,
    fieldTimes: row.field_times,
    todoCount: Number(row.todo_count),
    doneCount: Number(row.done_count),
  });

  return {
    async add(projects) {
      if (projects.length === 0) return true;
      const rows = projects.map((project) => ({
        id: project.id,
        owner_id: project.ownerId,
        name: project.name,
        deadline: project.deadline,
        finished_at: project.finishedAt,
        created_at: project.createdAt,
        is_sample: project.isSample,
        changed_at: project.changedAt,
        field_times: JSON.stringify(project.fieldTimes),
      }));
      const added = await db.insertInto("projects").values(rows).onConflict((conflict) => conflict.column("id").doNothing()).returning("id").execute();
      return added.length === projects.length;
    },

    async find(ownerId, id) {
      const row = await select(ownerId).where("id", "=", id).executeTakeFirst();
      return row ? toProject(row) : null;
    },

    async list(ownerId) {
      return (await select(ownerId).execute()).map(toProject);
    },

    async listChanged(ownerId, changed) {
      const key = idOf("projects");
      const rows = await select(ownerId).where(isChanged("projects", key, changed)).orderBy(plainText(key)).limit(changed.limit).execute();
      return rows.map(toProject);
    },

    async listOfDays(ownerId, from, to) {
      return (await select(ownerId).where("deadline", ">=", from).where("deadline", "<=", to).execute()).map(toProject);
    },

    async search(ownerId, text, limit) {
      const rows = await select(ownerId)
        .where("name", "ilike", anywhere(text))
        .orderBy("created_at", "desc")
        .limit(limit)
        .execute();
      return rows.map(toProject);
    },

    async change(ownerId, id, change) {
      const { numUpdatedRows } = await db
        .updateTable("projects")
        .set(toColumns(change))
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      return numUpdatedRows > 0n;
    },

    async remove(ownerId, id) {
      const { numDeletedRows } = await db
        .deleteFrom("projects")
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      return numDeletedRows > 0n;
    },

    async countSamples(ownerId) {
      const { all, changed } = await db
        .selectFrom("projects")
        .select(({ fn }) => [fn.countAll<string>().as("all"), fn.count<string>("changed_at").as("changed")])
        .where("owner_id", "=", ownerId)
        .where("is_sample", "=", true)
        .executeTakeFirstOrThrow();
      return { all: Number(all), changed: Number(changed) };
    },

    async removeSamples(ownerId) {
      await db.deleteFrom("projects").where("owner_id", "=", ownerId).where("is_sample", "=", true).execute();
    },
  };
}

const toColumns = ({ name, deadline, finishedAt, changedAt, fieldTimes }: ProjectChange) => ({
  changed_at: changedAt,
  ...(name !== undefined && { name }),
  ...(deadline !== undefined && { deadline }),
  ...(finishedAt !== undefined && { finished_at: finishedAt }),
  ...(fieldTimes !== undefined && { field_times: JSON.stringify(fieldTimes) }),
});
