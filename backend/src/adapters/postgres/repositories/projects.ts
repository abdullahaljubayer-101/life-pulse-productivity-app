import type { Kysely } from "kysely";
import type { ProjectChange, ProjectRepository, ProjectWithCounts } from "../../../ports/project-repository.ts";
import type { Tables } from "../schema.ts";
import { anywhere, dayAsText } from "./days.ts";
import { idOf, isChanged, plainText } from "./sync.ts";

export function createProjectRepository(db: Kysely<Tables>): ProjectRepository {
  const selectOf = (ownerIds: string[]) =>
    db
      .selectFrom("projects")
      .leftJoin("groups", "groups.id", "projects.owner_id")
      .leftJoin("users as sharer", "sharer.id", "projects.shared_by")
      .selectAll("projects")
      .select(["groups.name as group_name", "sharer.name as sharer_name"])
      .select(dayAsText("projects.deadline").as("deadline"))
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
      .where("projects.owner_id", "in", ownerIds);
  const select = (ownerId: string) => selectOf([ownerId]);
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
    sharedBy: row.shared_by,
    sharer: named(row.shared_by, row.sharer_name),
    group: named(row.owner_id, row.group_name),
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
        shared_by: project.sharedBy,
      }));
      const added = await db.insertInto("projects").values(rows).onConflict((conflict) => conflict.column("id").doNothing()).returning("id").execute();
      return added.length === projects.length;
    },

    async find(ownerId, id) {
      const row = await select(ownerId).where("projects.id", "=", id).executeTakeFirst();
      return row ? toProject(row) : null;
    },

    async findIn(ownerIds, id) {
      const row = await selectOf(ownerIds).where("projects.id", "=", id).executeTakeFirst();
      return row ? toProject(row) : null;
    },

    async list(ownerIds) {
      return (await selectOf(ownerIds).execute()).map(toProject);
    },
    async listSharedBy(userId, groupId) {
      return (await select(groupId).where("projects.shared_by", "=", userId).execute()).map(toProject);
    },

    async listChanged(ownerId, changed) {
      const key = idOf("projects");
      const rows = await select(ownerId).where(isChanged("projects", key, changed)).orderBy(plainText(key)).limit(changed.limit).execute();
      return rows.map(toProject);
    },

    async listOfDays(ownerIds, from, to) {
      return (await selectOf(ownerIds).where("projects.deadline", ">=", from).where("projects.deadline", "<=", to).execute()).map(toProject);
    },

    async search(ownerIds, text, limit) {
      const rows = await selectOf(ownerIds)
        .where("projects.name", "ilike", anywhere(text))
        .orderBy("projects.created_at", "desc")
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

    async move(ownerId, id, newOwnerId, sharedBy) {
      const { numUpdatedRows } = await db
        .updateTable("projects")
        .set({ owner_id: newOwnerId, shared_by: sharedBy })
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      if (numUpdatedRows === 0n) return false;
      await db
        .updateTable("todos")
        .set({ owner_id: newOwnerId, added_by: sharedBy, assignee_id: null, completed_by: null, category_id: null })
        .where("project_id", "=", id)
        .execute();
      const parted = await db
        .selectFrom("todos as next")
        .innerJoin("todos as before", "before.id", "next.follows_id")
        .select(["next.id as next_id", "before.id as before_id"])
        .whereRef("next.owner_id", "<>", "before.owner_id")
        .where((pair) => pair.or([pair("next.project_id", "=", id), pair("before.project_id", "=", id)]))
        .execute();
      if (parted.length > 0) {
        await db.updateTable("todos").set({ repeat_rule: null }).where("id", "in", parted.map((pair) => pair.before_id)).execute();
        await db.updateTable("todos").set({ follows_id: null }).where("id", "in", parted.map((pair) => pair.next_id)).execute();
      }
      return true;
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

const named = (id: string | null, name: string | null) => (id !== null && name !== null ? { id, name } : null);

const toColumns = ({ name, deadline, finishedAt, changedAt, fieldTimes, sharedBy }: ProjectChange) => ({
  changed_at: changedAt,
  ...(name !== undefined && { name }),
  ...(deadline !== undefined && { deadline }),
  ...(finishedAt !== undefined && { finished_at: finishedAt }),
  ...(fieldTimes !== undefined && { field_times: JSON.stringify(fieldTimes) }),
  ...(sharedBy !== undefined && { shared_by: sharedBy }),
});
