import type { Step } from "@life-pulse/shared";
import type { Insertable, Kysely, Updateable } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";
import type { StoredTodo, TodoChange, TodoRepository, TodoWithNames } from "../../../ports/todo-repository.ts";
import type { Tables, TodoTable } from "../schema.ts";
import { anywhere, dayAsText, timeAsText } from "./days.ts";
import { idOf, isChanged, plainText } from "./sync.ts";

export function createTodoRepository(db: Kysely<Tables>): TodoRepository {
  const select = (ownerId: string) => selectTodos(db).where("todos.owner_id", "=", ownerId);
  /** Also the ones of a group that this person should do. */
  const selectFor = (personId: string) =>
    selectTodos(db).where((todo) => todo.or([todo("todos.owner_id", "=", personId), todo("todos.assignee_id", "=", personId)]));
  const find = async (ownerId: string, id: string) => {
    const row = await select(ownerId).where("todos.id", "=", id).executeTakeFirst();
    return row ? toTodo(row) : null;
  };
  const addSteps = async (steps: Insertable<Tables["todo_steps"]>[]) => {
    if (steps.length > 0) await db.insertInto("todo_steps").values(steps).execute();
  };

  return {
    async add(todos) {
      if (todos.length === 0) return true;
      const added = await db.insertInto("todos").values(todos.map(toRow)).onConflict((conflict) => conflict.column("id").doNothing()).returning("id").execute();
      const isNew = new Set(added.map(({ id }) => id));
      await addSteps(todos.filter(({ id }) => isNew.has(id)).flatMap(({ id, steps }) => toStepRows(id, steps)));
      return added.length === todos.length;
    },

    find,
    async findIn(ownerIds, id) {
      const row = await selectTodos(db).where("todos.owner_id", "in", ownerIds).where("todos.id", "=", id).executeTakeFirst();
      return row ? toTodo(row) : null;
    },

    async findToChange(ownerId, id) {
      // Two steps: the first one waits for other requests, and only then the second one reads what they have left.
      const own = db.selectFrom("todos").select("id").where("id", "=", id).where("owner_id", "=", ownerId);
      return (await own.forUpdate().executeTakeFirst()) ? find(ownerId, id) : null;
    },

    async findFollower(ownerId, id) {
      const row = await select(ownerId).where("todos.follows_id", "=", id).executeTakeFirst();
      return row ? toTodo(row) : null;
    },

    async listAll(ownerId) {
      return (await select(ownerId).execute()).map(toTodo);
    },

    async listChanged(ownerId, changed) {
      const key = idOf("todos");
      const rows = await select(ownerId).where(isChanged("todos", key, changed)).orderBy(plainText(key)).limit(changed.limit).execute();
      return rows.map(toTodo);
    },

    async listCurrent(personId, finishedSince) {
      const rows = await selectFor(personId)
        .where((todo) => todo.or([todo("todos.completed_at", "is", null), todo("todos.completed_at", ">=", finishedSince)]))
        .execute();
      return rows.map(toTodo);
    },

    async listOfProject(ownerId, projectId) {
      return (await select(ownerId).where("todos.project_id", "=", projectId).execute()).map(toTodo);
    },

    async listOfDays(personId, from, to) {
      const rows = await selectFor(personId)
        .where("todos.due_day", "<=", to)
        .where((todo) => {
          const comesAgain = todo.and([todo("todos.repeat_rule", "is not", null), todo("todos.completed_at", "is", null)]);
          return todo.or([todo("todos.due_day", ">=", from), comesAgain]);
        })
        .execute();
      return rows.map(toTodo);
    },

    async search(ownerIds, text, limit) {
      const wanted = anywhere(text);
      const rows = await selectTodos(db)
        .where("todos.owner_id", "in", ownerIds)
        .where((todo) =>
          todo.or([
            todo("todos.title", "ilike", wanted),
            todo("todos.notes", "ilike", wanted),
            todo.exists(
              todo
                .selectFrom("todo_steps")
                .select("todo_steps.id")
                .whereRef("todo_steps.todo_id", "=", "todos.id")
                .where("todo_steps.title", "ilike", wanted),
            ),
          ]),
        )
        .orderBy(({ eb }) => eb("todos.completed_at", "is not", null))
        .orderBy("todos.created_at", "desc")
        .limit(limit)
        .execute();
      return rows.map(toTodo);
    },

    async count(ownerId) {
      const { all, done } = await db
        .selectFrom("todos")
        .select(({ fn }) => [fn.countAll<string>().as("all"), fn.count<string>("completed_at").as("done")])
        .where("owner_id", "=", ownerId)
        .executeTakeFirstOrThrow();
      return { all: Number(all), open: Number(all) - Number(done) };
    },

    async change(ownerId, id, { steps, ...change }) {
      // Not empty, because an update without a value is no valid statement.
      const { numUpdatedRows } = await db
        .updateTable("todos")
        .set({ owner_id: change.ownerId ?? ownerId, ...toChangedColumns(change) })
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      if (numUpdatedRows === 0n) return false;
      if (steps) {
        await db.deleteFrom("todo_steps").where("todo_id", "=", id).execute();
        await addSteps(toStepRows(id, steps));
      }
      return true;
    },

    async remove(ownerId, id) {
      const { numDeletedRows } = await db
        .deleteFrom("todos")
        .where("id", "=", id)
        .where("owner_id", "=", ownerId)
        .executeTakeFirst();
      return numDeletedRows > 0n;
    },

    async removeOfProject(ownerId, projectId, until) {
      await db.deleteFrom("todos").where("owner_id", "=", ownerId).where("project_id", "=", projectId).where("created_at", "<=", until).execute();
    },

    async countSamples(ownerId) {
      const { all, changed } = await db
        .selectFrom("todos")
        .select(({ fn }) => [fn.countAll<string>().as("all"), fn.count<string>("changed_at").as("changed")])
        .where("owner_id", "=", ownerId)
        .where("is_sample", "=", true)
        .executeTakeFirstOrThrow();
      return { all: Number(all), changed: Number(changed) };
    },

    async removeSamples(ownerId) {
      await db.deleteFrom("todos").where("owner_id", "=", ownerId).where("is_sample", "=", true).execute();
    },
  };
}

/** Everything about to-dos in one question to the database, also the names of their project and category. */
function selectTodos(db: Kysely<Tables>) {
  return db
    .selectFrom("todos")
    .leftJoin("projects", "projects.id", "todos.project_id")
    .leftJoin("categories", "categories.id", "todos.category_id")
    .leftJoin("groups", "groups.id", "todos.owner_id")
    .leftJoin("users as assignee", "assignee.id", "todos.assignee_id")
    .leftJoin("users as completer", "completer.id", "todos.completed_by")
    .select([
      "todos.id",
      "todos.owner_id",
      "todos.project_id",
      "projects.name as project_name",
      "todos.category_id",
      "categories.name as category_name",
      "todos.title",
      "todos.notes",
      "todos.priority",
      "todos.repeat_rule",
      "todos.reminder_minutes",
      "todos.completed_at",
      "todos.created_at",
      "todos.is_sample",
      "todos.changed_at",
      "todos.follows_id",
      "todos.field_times",
      "groups.name as group_name",
      "todos.added_by",
      "todos.assignee_id",
      "assignee.name as assignee_name",
      "todos.completed_by",
      "completer.name as completer_name",
    ])
    .select([dayAsText("todos.due_day").as("due_day"), timeAsText("todos.due_time").as("due_time")])
    .select((todo) =>
      jsonArrayFrom(
        todo
          .selectFrom("todo_steps")
          .select(["todo_steps.id", "todo_steps.title", "todo_steps.is_done as isDone"])
          .whereRef("todo_steps.todo_id", "=", "todos.id")
          .orderBy("todo_steps.position"),
      ).as("steps"),
    );
}
type Row = Awaited<ReturnType<ReturnType<typeof selectTodos>["executeTakeFirstOrThrow"]>>;

const named = (id: string | null, name: string | null) => (id !== null && name !== null ? { id, name } : null);

function toTodo(row: Row): TodoWithNames {
  return {
    id: row.id,
    ownerId: row.owner_id,
    projectId: row.project_id,
    project: named(row.project_id, row.project_name),
    categoryId: row.category_id,
    category: named(row.category_id, row.category_name),
    title: row.title,
    notes: row.notes,
    dueDay: row.due_day,
    dueTime: row.due_time,
    priority: row.priority,
    repeat: row.repeat_rule,
    reminderMinutes: row.reminder_minutes,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    isSample: row.is_sample,
    changedAt: row.changed_at,
    followsId: row.follows_id,
    fieldTimes: row.field_times,
    group: named(row.owner_id, row.group_name),
    addedBy: row.added_by,
    assigneeId: row.assignee_id,
    assignee: named(row.assignee_id, row.assignee_name),
    completedBy: row.completed_by,
    completer: named(row.completed_by, row.completer_name),
    steps: row.steps,
  };
}

const toRow = (todo: StoredTodo): Insertable<TodoTable> => ({
  id: todo.id,
  owner_id: todo.ownerId,
  project_id: todo.projectId,
  category_id: todo.categoryId,
  title: todo.title,
  notes: todo.notes,
  due_day: todo.dueDay,
  due_time: todo.dueTime,
  priority: todo.priority,
  repeat_rule: todo.repeat && JSON.stringify(todo.repeat),
  reminder_minutes: todo.reminderMinutes,
  completed_at: todo.completedAt,
  created_at: todo.createdAt,
  is_sample: todo.isSample,
  changed_at: todo.changedAt,
  follows_id: todo.followsId,
  field_times: JSON.stringify(todo.fieldTimes),
  added_by: todo.addedBy,
  assignee_id: todo.assigneeId,
  completed_by: todo.completedBy,
});

const toStepRows = (todoId: string, steps: Step[]): Insertable<Tables["todo_steps"]>[] =>
  steps.map(({ id, title, isDone }, position) => ({ id, todo_id: todoId, position, title, is_done: isDone }));

function toChangedColumns(change: Omit<TodoChange, "steps">): Updateable<TodoTable> {
  return {
    ...(change.projectId !== undefined && { project_id: change.projectId }),
    ...(change.categoryId !== undefined && { category_id: change.categoryId }),
    ...(change.title !== undefined && { title: change.title }),
    ...(change.notes !== undefined && { notes: change.notes }),
    ...(change.dueDay !== undefined && { due_day: change.dueDay }),
    ...(change.dueTime !== undefined && { due_time: change.dueTime }),
    ...(change.priority !== undefined && { priority: change.priority }),
    ...(change.repeat !== undefined && { repeat_rule: change.repeat && JSON.stringify(change.repeat) }),
    ...(change.reminderMinutes !== undefined && { reminder_minutes: change.reminderMinutes }),
    ...(change.completedAt !== undefined && { completed_at: change.completedAt }),
    ...(change.changedAt !== undefined && { changed_at: change.changedAt }),
    ...(change.followsId !== undefined && { follows_id: change.followsId }),
    ...(change.fieldTimes !== undefined && { field_times: JSON.stringify(change.fieldTimes) }),
    ...(change.addedBy !== undefined && { added_by: change.addedBy }),
    ...(change.assigneeId !== undefined && { assignee_id: change.assigneeId }),
    ...(change.completedBy !== undefined && { completed_by: change.completedBy }),
  };
}
