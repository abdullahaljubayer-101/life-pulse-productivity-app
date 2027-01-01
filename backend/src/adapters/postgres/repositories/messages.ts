import { sql, type Insertable, type Kysely } from "kysely";
import type { MessageRepository, NewStoredMessage, OwnChat, StoredMessage } from "../../../ports/message-repository.ts";
import { schemaName, type Tables } from "../schema.ts";

/** Kysely adds the schema by itself, but not to SQL that is written by hand. */
const table = (name: string) => sql.id(schemaName, name);

export function createMessageRepository(db: Kysely<Tables>): MessageRepository {
  /** With everything that stands next to a message, as it is now. */
  const rows = () =>
    db
      .selectFrom("messages as one")
      .leftJoin("users as author", "author.id", "one.author_id")
      .leftJoin("users as person", "person.id", "one.person_id")
      .leftJoin("files", "files.id", "one.file_id")
      // A to-do can have left the group together with its project.
      .leftJoin("todos", (join) => join.onRef("todos.id", "=", "one.todo_id").onRef("todos.owner_id", "=", "one.group_id"))
      .leftJoin("users as assignee", "assignee.id", "todos.assignee_id")
      .leftJoin("messages as first", "first.id", "one.reply_to_id")
      .leftJoin("users as first_author", "first_author.id", "first.author_id")
      .selectAll("one")
      .select([
        "author.name as author_name",
        "author.kind as author_kind",
        "person.name as person_name",
        "files.width as photo_width",
        "files.height as photo_height",
        "todos.title as todo_title",
        "todos.completed_at as todo_completed_at",
        "todos.assignee_id",
        "assignee.name as assignee_name",
        "first.author_id as first_author_id",
        "first_author.name as first_author_name",
        "first.text as first_text",
        "first.file_id as first_file_id",
        "first.deleted_at as first_deleted_at",
      ]);
  type Row = Awaited<ReturnType<ReturnType<typeof rows>["execute"]>>[number];

  async function read(found: Row[]): Promise<StoredMessage[]> {
    if (found.length === 0) return [];
    const reactions = await db
      .selectFrom("reactions")
      .select(["message_id", "user_id", "emoji"])
      .where("message_id", "in", found.map(({ id }) => id))
      .orderBy("created_at")
      .orderBy("user_id")
      .execute();
    return found.map((row) => toMessage(row, reactions.flatMap(({ message_id, user_id, emoji }) => (message_id === row.id ? [{ emoji, userId: user_id }] : []))));
  }
  const person = (id: string | null, name: string | null) => (id !== null && name !== null ? { id, name } : null);
  const toMessage = (row: Row, reactions: StoredMessage["reactions"]): StoredMessage => ({
    id: row.id,
    groupId: row.group_id,
    number: row.number,
    change: row.change,
    kind: row.kind,
    text: row.text,
    notice: row.notice,
    author: row.author_id !== null && row.author_name !== null && row.author_kind !== null ? { id: row.author_id, name: row.author_name, kind: row.author_kind } : null,
    person: person(row.person_id, row.person_name),
    photo: row.file_id !== null && row.photo_width !== null && row.photo_height !== null ? { id: row.file_id, width: row.photo_width, height: row.photo_height } : null,
    todo:
      row.todo_id !== null && row.todo_title !== null
        ? { id: row.todo_id, title: row.todo_title, completedAt: row.todo_completed_at, assignee: person(row.assignee_id, row.assignee_name) }
        : null,
    replyTo:
      row.reply_to_id !== null && row.first_text !== null
        ? {
            id: row.reply_to_id,
            author: person(row.first_author_id, row.first_author_name),
            text: row.first_text,
            hasPhoto: row.first_file_id !== null,
            isDeleted: row.first_deleted_at !== null,
          }
        : null,
    reactions,
    createdAt: row.created_at,
    editedAt: row.edited_at,
    deletedAt: row.deleted_at,
  });

  /** Gives each of these messages a change of its own, in the order of their numbers. */
  async function touch(groupId: string, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const { message_change: last } = await db
      .updateTable("groups")
      .set(({ eb }) => ({ message_change: eb("message_change", "+", ids.length) }))
      .where("id", "=", groupId)
      .returning("message_change")
      .executeTakeFirstOrThrow();
    await sql`
      update ${table("messages")} as one set change = ${last - ids.length} + placed.place
      from (select id, row_number() over (order by number) as place from ${table("messages")} where id = any(${ids})) as placed
      where one.id = placed.id`.execute(db);
  }
  const repliesTo = async (ids: string[]) =>
    ids.length === 0 ? [] : (await db.selectFrom("messages").select("id").where("reply_to_id", "in", ids).execute()).map(({ id }) => id);

  async function empty(groupId: string, ids: string[], now: Date): Promise<void> {
    const emptied = await db
      .selectFrom("messages")
      .select(["id", "file_id"])
      .where("group_id", "=", groupId)
      .where("id", "in", ids)
      .where("deleted_at", "is", null)
      .execute();
    const found = emptied.map(({ id }) => id);
    if (found.length === 0) return;
    await db.updateTable("messages").set({ text: "", file_id: null, todo_id: null, reply_to_id: null, deleted_at: now }).where("id", "in", found).execute();
    await db.deleteFrom("reactions").where("message_id", "in", found).execute();
    const files = emptied.flatMap(({ file_id }) => (file_id ? [file_id] : []));
    // The database puts them on the list of files to remove, see the migration "0006-groups".
    if (files.length > 0) await db.deleteFrom("files").where("id", "in", files).execute();
    await touch(groupId, [...new Set([...found, ...(await repliesTo(found))])]);
  }

  return {
    async add(message) {
      if (await db.selectFrom("messages").select("id").where("id", "=", message.id).executeTakeFirst()) return false;
      const { message_number: number, message_change: change } = await db
        .updateTable("groups")
        .set(({ eb }) => ({ message_number: eb("message_number", "+", 1), message_change: eb("message_change", "+", 1) }))
        .where("id", "=", message.groupId)
        .returning(["message_number", "message_change"])
        .executeTakeFirstOrThrow();
      await db.insertInto("messages").values(toRow(message, number, change)).execute();
      return true;
    },

    async fill(groupId, { messages, reactions, reads }) {
      await db.insertInto("messages").values(messages.map((message, index) => toRow(message, index + 1, index + 1))).execute();
      if (reactions.length > 0) await db.insertInto("reactions").values(reactions.map(({ messageId, userId, emoji }) => ({ message_id: messageId, user_id: userId, emoji }))).execute();
      await db.updateTable("groups").set({ message_number: messages.length, message_change: messages.length }).where("id", "=", groupId).execute();
      for (const number of new Set(reads.map((read) => read.number))) {
        const people = reads.filter((read) => read.number === number).map(({ userId }) => userId);
        await db.updateTable("group_members").set({ read_number: number }).where("group_id", "=", groupId).where("user_id", "in", people).execute();
      }
    },

    async find(groupId, id) {
      const [message] = await read(await rows().where("one.group_id", "=", groupId).where("one.id", "=", id).execute());
      return message ?? null;
    },
    async listBefore(groupId, before, limit) {
      const query = rows().where("one.group_id", "=", groupId).orderBy("one.number", "desc").limit(limit);
      return (await read(await (before === null ? query : query.where("one.number", "<", before)).execute())).reverse();
    },
    async listSince(groupId, change, limit) {
      return read(await rows().where("one.group_id", "=", groupId).where("one.change", ">", change).orderBy("one.change").limit(limit).execute());
    },
    async stateOf(groupId) {
      const row = await db
        .selectFrom("groups")
        .select(["message_number", "message_change"])
        .select((query) => query.selectFrom("messages").select(({ fn }) => fn.min<number | null>("number").as("first")).where("group_id", "=", groupId).as("first"))
        .where("id", "=", groupId)
        .executeTakeFirst();
      if (!row) return { number: 0, change: 0, firstNumber: 1 };
      return { number: row.message_number, change: row.message_change, firstNumber: row.first ?? row.message_number + 1 };
    },
    async listOwn(userId) {
      const isBlocked = sql<boolean>`exists (select from ${table("blocks")} as block where block.user_id = ${userId} and block.blocked_id = messages.author_id)`;
      const own = await db
        .selectFrom("group_members")
        .innerJoin("groups", "groups.id", "group_members.group_id")
        .select(["groups.id", "groups.message_number", "groups.message_change", "group_members.read_number"])
        .select((query) => [
          query.selectFrom("messages").select(({ fn }) => fn.min<number | null>("number").as("first")).whereRef("group_id", "=", query.ref("groups.id")).as("first"),
          query.selectFrom("messages")
            .select(({ fn }) => fn.countAll<string>().as("unread"))
            .whereRef("group_id", "=", query.ref("groups.id"))
            .whereRef("number", ">", query.ref("group_members.read_number"))
            .where("kind", "<>", "notice")
            .where("deleted_at", "is", null)
            .where(sql<boolean>`author_id is distinct from ${userId}`)
            .where(sql<boolean>`not ${isBlocked}`)
            .as("unread"),
          query.selectFrom("messages")
            .select("id")
            .whereRef("group_id", "=", query.ref("groups.id"))
            // What has happened in the group stays, like "Rafi has left".
            .where(sql<boolean>`(kind = 'notice' or not ${isBlocked})`)
            .orderBy("number", "desc")
            .limit(1)
            .as("last_id"),
        ])
        .where("group_members.user_id", "=", userId)
        .orderBy("group_members.joined_at")
        .orderBy("groups.id")
        .execute();
      const lastIds = own.flatMap(({ last_id }) => (last_id ? [last_id] : []));
      const last = lastIds.length > 0 ? await read(await rows().where("one.id", "in", lastIds).execute()) : [];
      return own.map(
        (row): OwnChat => ({
          groupId: row.id,
          number: row.message_number,
          change: row.message_change,
          firstNumber: row.first ?? row.message_number + 1,
          readNumber: row.read_number,
          unread: Number(row.unread),
          last: last.find(({ id }) => id === row.last_id) ?? null,
        }),
      );
    },

    async edit(groupId, id, text, now) {
      await db.updateTable("messages").set({ text, edited_at: now }).where("group_id", "=", groupId).where("id", "=", id).execute();
      await touch(groupId, [id, ...(await repliesTo([id]))]);
    },
    empty,
    async react(groupId, id, userId, emoji, isOn) {
      const { numInsertedOrUpdatedRows, numDeletedRows } = isOn
        ? { numDeletedRows: 0n, ...(await db.insertInto("reactions").values({ message_id: id, user_id: userId, emoji }).onConflict((conflict) => conflict.doNothing()).executeTakeFirst()) }
        : { numInsertedOrUpdatedRows: 0n, ...(await db.deleteFrom("reactions").where("message_id", "=", id).where("user_id", "=", userId).where("emoji", "=", emoji).executeTakeFirst()) };
      const isNew = (numInsertedOrUpdatedRows ?? 0n) + numDeletedRows > 0n;
      if (isNew) await touch(groupId, [id]);
      return isNew;
    },
    async touchCards(groupId, about) {
      const cards = db.selectFrom("messages").innerJoin("todos", "todos.id", "messages.todo_id").select("messages.id").where("messages.group_id", "=", groupId);
      const meant =
        "todoId" in about ? cards.where("todos.id", "=", about.todoId) : "projectId" in about ? cards.where("todos.project_id", "=", about.projectId) : cards.where("todos.assignee_id", "=", about.assigneeId);
      const found = await meant.execute();
      await touch(groupId, found.map(({ id }) => id));
      return found.length > 0;
    },

    async setRead(groupId, userId, number) {
      const { numUpdatedRows } = await db
        .updateTable("group_members")
        .set({ read_number: number })
        .where("group_id", "=", groupId)
        .where("user_id", "=", userId)
        .where("read_number", "<", number)
        .executeTakeFirst();
      return numUpdatedRows > 0n;
    },
    async listReads(groupId) {
      const reads = await db.selectFrom("group_members").select(["user_id", "read_number"]).where("group_id", "=", groupId).orderBy("joined_at").orderBy("user_id").execute();
      return reads.map(({ user_id, read_number }) => ({ userId: user_id, number: read_number }));
    },

    async listFull({ messages, photos }) {
      const full = await db
        .selectFrom("messages")
        .select("group_id")
        .groupBy("group_id")
        .having((one) => one.or([one(one.fn.countAll(), ">", messages), one(one.fn.count("file_id"), ">", photos)]))
        .orderBy("group_id")
        .execute();
      return full.map(({ group_id }) => group_id);
    },
    async trim(groupId, { messages, photos }) {
      const all = db.selectFrom("messages").where("group_id", "=", groupId);
      let count = 0;
      const last = await all.select("number").orderBy("number", "desc").offset(messages).limit(1).executeTakeFirst();
      if (last) {
        const old = all.where("number", "<=", last.number);
        // These lose the words that they answer.
        const answers = await all.select("id").where("number", ">", last.number).where("reply_to_id", "in", old.select("id")).execute();
        await db.deleteFrom("files").where("id", "in", old.select("file_id").where("file_id", "is not", null)).execute();
        const { numDeletedRows } = await db.deleteFrom("messages").where("group_id", "=", groupId).where("number", "<=", last.number).executeTakeFirst();
        count += Number(numDeletedRows);
        await touch(groupId, answers.map(({ id }) => id));
      }
      const old = await all.select(["id", "file_id", "text"]).where("file_id", "is not", null).orderBy("number", "desc").offset(photos).execute();
      if (old.length > 0) {
        // Without the photo, nothing is left of them to show above an answer.
        const empty = old.flatMap(({ id, text }) => (text === "" ? [id] : []));
        const answers = await repliesTo(empty);
        if (answers.length > 0) await db.updateTable("messages").set({ reply_to_id: null }).where("id", "in", answers).execute();
        await db.deleteFrom("files").where("id", "in", old.flatMap(({ file_id }) => (file_id ? [file_id] : []))).execute();
        await touch(groupId, [...new Set([...old.map(({ id }) => id), ...answers, ...(await repliesTo(old.map(({ id }) => id)))])]);
      }
      return count + old.length;
    },

    async listOfAuthor(groupId, userId) {
      const own = rows().where("one.group_id", "=", groupId).where("one.author_id", "=", userId).where("one.kind", "<>", "notice").where("one.deleted_at", "is", null);
      return read(await own.orderBy("one.number").execute());
    },
    async forgetPerson(groupId, userId, now) {
      const written = await db.selectFrom("messages").select("id").where("group_id", "=", groupId).where("author_id", "=", userId).where("kind", "<>", "notice").execute();
      if (written.length > 0) await empty(groupId, written.map(({ id }) => id), now);
      const reacted = await db
        .deleteFrom("reactions")
        .using("messages")
        .whereRef("messages.id", "=", "reactions.message_id")
        .where("messages.group_id", "=", groupId)
        .where("reactions.user_id", "=", userId)
        .returning("reactions.message_id")
        .execute();
      const isThisPerson = (id: "author_id" | "person_id") => sql<string | null>`case when ${sql.ref(id)} = ${userId} then null else ${sql.ref(id)} end`;
      const named = await db
        .updateTable("messages")
        .set({ author_id: isThisPerson("author_id"), person_id: isThisPerson("person_id") })
        .where("group_id", "=", groupId)
        .where((one) => one.or([one("author_id", "=", userId), one("person_id", "=", userId)]))
        .returning("id")
        .execute();
      await touch(groupId, [...new Set([...reacted.map(({ message_id }) => message_id), ...named.map(({ id }) => id)])]);
    },
    async listGroupsWith(userId) {
      const found = await db
        .selectFrom("messages")
        .select("group_id")
        .where((one) => one.or([one("author_id", "=", userId), one("person_id", "=", userId)]))
        .union(db.selectFrom("reactions").innerJoin("messages", "messages.id", "reactions.message_id").select("messages.group_id").where("reactions.user_id", "=", userId))
        .orderBy("group_id")
        .execute();
      return found.map(({ group_id }) => group_id);
    },
  };
}

const toRow = (message: NewStoredMessage, number: number, change: number): Insertable<Tables["messages"]> => ({
  id: message.id,
  group_id: message.groupId,
  number,
  change,
  author_id: message.authorId,
  kind: message.kind,
  text: message.text,
  file_id: message.fileId,
  todo_id: message.todoId,
  reply_to_id: message.replyToId,
  notice: message.notice,
  person_id: message.personId,
  created_at: message.createdAt,
  edited_at: null,
  deleted_at: null,
});
