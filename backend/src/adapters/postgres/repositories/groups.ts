import type { Insertable, Kysely, Selectable } from "kysely";
import type { GroupRepository, StoredGroup } from "../../../ports/group-repository.ts";
import type { GroupInviteTable, GroupTable, Tables } from "../schema.ts";

export function createGroupRepository(db: Kysely<Tables>): GroupRepository {
  const own = (userId: string) =>
    db
      .selectFrom("groups")
      .innerJoin("group_members", "group_members.group_id", "groups.id")
      .selectAll("groups")
      .select(["group_members.role", "group_members.joined_at"])
      .where("group_members.user_id", "=", userId);
  const invites = () => db.selectFrom("group_invites").selectAll();

  return {
    async add(group, members) {
      await db.insertInto("groups").values(toRow(group)).execute();
      const rows = members.map(({ userId, role, joinedAt }) => ({ group_id: group.id, user_id: userId, role, joined_at: joinedAt }));
      await db.insertInto("group_members").values(rows).execute();
    },

    async findOwn(userId, groupId) {
      const row = await own(userId).where("groups.id", "=", groupId).executeTakeFirst();
      return row ? { ...toGroup(row), role: row.role, joinedAt: row.joined_at } : null;
    },
    async listOwn(userId) {
      const rows = await own(userId).orderBy("group_members.joined_at").orderBy("groups.id").execute();
      return rows.map((row) => ({ ...toGroup(row), role: row.role, joinedAt: row.joined_at }));
    },
    async find(groupId) {
      const row = await db.selectFrom("groups").selectAll().where("id", "=", groupId).executeTakeFirst();
      return row ? toGroup(row) : null;
    },
    async countSamples(userId) {
      const rows = await db
        .selectFrom("groups")
        .innerJoin("group_members", "group_members.group_id", "groups.id")
        .select((query) => {
          const isOther = (table: "todos" | "projects") =>
            query.exists(query.selectFrom(table).select("id").whereRef("owner_id", "=", "groups.id").where((one) => one.or([one("changed_at", "is not", null), one("is_sample", "=", false)])));
          // What the person "has said" in a new sample group is as old as the group.
          const hasWritten = query.exists(
            query.selectFrom("messages").select("id").whereRef("group_id", "=", "groups.id").where("author_id", "=", userId).where("kind", "<>", "notice").whereRef("messages.created_at", ">", "groups.created_at"),
          );
          return ["groups.id", query.or([hasWritten, isOther("todos"), isOther("projects")]).as("is_changed")];
        })
        .where("groups.is_sample", "=", true)
        .where("group_members.user_id", "=", userId)
        .execute();
      return { all: rows.length, changed: rows.filter(({ is_changed }) => is_changed).length };
    },
    async listOfVisit(visitId) {
      return (await db.selectFrom("groups").selectAll().where("visit_id", "=", visitId).execute()).map(toGroup);
    },
    async change(groupId, { name, channelKey }) {
      const values = { ...(name !== undefined && { name }), ...(channelKey !== undefined && { channel_key: channelKey }) };
      if (Object.keys(values).length > 0) await db.updateTable("groups").set(values).where("id", "=", groupId).execute();
    },
    async remove(groupId) {
      await db.deleteFrom("groups").where("id", "=", groupId).execute();
    },

    async listMembers(groupIds) {
      if (groupIds.length === 0) return [];
      const rows = await db
        .selectFrom("group_members")
        .innerJoin("users", "users.id", "group_members.user_id")
        .selectAll("group_members")
        .select(["users.name", "users.kind"])
        .where("group_id", "in", groupIds)
        .orderBy("joined_at")
        .orderBy("user_id")
        .execute();
      return rows.map(({ group_id, user_id, role, joined_at, name, kind }) => ({ groupId: group_id, userId: user_id, role, joinedAt: joined_at, name, kind }));
    },
    async listOthers(groupIds) {
      if (groupIds.length === 0) return [];
      const named = db
        .selectFrom("projects")
        .select(["owner_id", "shared_by as person_id"])
        .where("owner_id", "in", groupIds)
        .union(db.selectFrom("todos").select(["owner_id", "completed_by as person_id"]).where("owner_id", "in", groupIds));
      const rows = await db
        .selectFrom(named.as("named"))
        .innerJoin("users", "users.id", "named.person_id")
        .leftJoin("group_members", (join) => join.onRef("group_members.group_id", "=", "named.owner_id").onRef("group_members.user_id", "=", "users.id"))
        .select(["named.owner_id as group_id", "users.id", "users.name"])
        .where("group_members.user_id", "is", null)
        .orderBy("users.id")
        .execute();
      return rows.map(({ group_id, id, name }) => ({ groupId: group_id, id, name }));
    },
    async addMember({ groupId, userId, role, joinedAt }) {
      await db
        .insertInto("group_members")
        .values((query) => ({
          group_id: groupId,
          user_id: userId,
          role,
          joined_at: joinedAt,
          // What was written before is not new for them.
          read_number: query.selectFrom("groups").select("message_number").where("id", "=", groupId),
        }))
        .onConflict((conflict) => conflict.doNothing())
        .execute();
    },
    async setOwner(groupId, userId) {
      // Two steps, because a group never has two owners, not even for a moment.
      await db.updateTable("group_members").set({ role: "member" }).where("group_id", "=", groupId).where("role", "=", "owner").execute();
      await db.updateTable("group_members").set({ role: "owner" }).where("group_id", "=", groupId).where("user_id", "=", userId).execute();
    },
    async setSeen(groupId, userId, now) {
      await db.updateTable("group_members").set({ last_seen_at: now }).where("group_id", "=", groupId).where("user_id", "=", userId).execute();
    },
    async listSeen(groupId, since) {
      const rows = await db.selectFrom("group_members").select("user_id").where("group_id", "=", groupId).where("last_seen_at", ">=", since).orderBy("joined_at").orderBy("user_id").execute();
      return rows.map(({ user_id }) => user_id);
    },
    async removeMember(groupId, userId) {
      const { numDeletedRows } = await db.deleteFrom("group_members").where("group_id", "=", groupId).where("user_id", "=", userId).executeTakeFirst();
      await db.updateTable("todos").set({ assignee_id: null }).where("owner_id", "=", groupId).where("assignee_id", "=", userId).execute();
      return numDeletedRows > 0n;
    },

    async addRemoval(groupId, userId, now) {
      await db
        .insertInto("group_removals")
        .values({ group_id: groupId, user_id: userId, removed_at: now })
        .onConflict((conflict) => conflict.doNothing())
        .execute();
    },
    async listRemovals(groupId) {
      return db
        .selectFrom("group_removals")
        .innerJoin("users", "users.id", "group_removals.user_id")
        .select(["users.id as userId", "users.name"])
        .where("group_id", "=", groupId)
        .orderBy("removed_at")
        .orderBy("users.id")
        .execute();
    },
    async isRemoved(groupId, userId) {
      const row = await db.selectFrom("group_removals").select("user_id").where("group_id", "=", groupId).where("user_id", "=", userId).executeTakeFirst();
      return row !== undefined;
    },
    async takeBackRemoval(groupId, userId) {
      const { numDeletedRows } = await db.deleteFrom("group_removals").where("group_id", "=", groupId).where("user_id", "=", userId).executeTakeFirst();
      return numDeletedRows > 0n;
    },

    async setInvite({ groupId, code, expiresAt }) {
      await db
        .insertInto("group_invites")
        .values({ group_id: groupId, code, expires_at: expiresAt })
        .onConflict((conflict) => conflict.column("group_id").doUpdateSet({ code, expires_at: expiresAt }))
        .execute();
    },
    async findInvite(groupId) {
      const row = await invites().where("group_id", "=", groupId).executeTakeFirst();
      return row ? toInvite(row) : null;
    },
    async findByCode(code) {
      const row = await invites().where("code", "=", code).executeTakeFirst();
      return row ? toInvite(row) : null;
    },
    async removeInvite(groupId) {
      await db.deleteFrom("group_invites").where("group_id", "=", groupId).execute();
    },
    async removeOverInvites(now) {
      const { numDeletedRows } = await db.deleteFrom("group_invites").where("expires_at", "<=", now).executeTakeFirst();
      return Number(numDeletedRows);
    },
  };
}

const toGroup = (row: Selectable<GroupTable>): StoredGroup => ({
  id: row.id,
  name: row.name,
  visitId: row.visit_id,
  isSample: row.is_sample,
  channelKey: row.channel_key,
  createdAt: row.created_at,
});
const toRow = (group: StoredGroup): Insertable<GroupTable> => ({
  id: group.id,
  name: group.name,
  visit_id: group.visitId,
  is_sample: group.isSample,
  channel_key: group.channelKey,
  created_at: group.createdAt,
});
const toInvite = (row: Selectable<GroupInviteTable>) => ({ groupId: row.group_id, code: row.code, expiresAt: row.expires_at });
