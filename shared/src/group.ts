import { z } from "zod";
import { nameSchema, timeZoneSchema } from "./account.ts";
import { textSchema } from "./inputs.ts";
import { newIdSchema } from "./new-id.ts";
import { refused } from "./refused.ts";

// What both apps send and get for groups. The messages stand under the inputs.

/** How much there can be. The free database is shared. */
export const groupRoom = {
  /** People in one group. With Pro, it will be 30. */
  members: 10,
  /** Groups of one person, and of one demo visit. */
  groups: 20,
  demoGroups: 5,
  /** Shared projects of one group, and all their to-dos. */
  projects: 20,
  todos: 1000,
} as const;

export const maxGroupName = 60;
const groupName = textSchema(maxGroupName, "Please write a name.");

export const newGroupSchema = z.object({ id: newIdSchema, name: groupName });
export const changeGroupSchema = z.object({ name: groupName });
/** An owner chooses who comes next. */
export const leaveGroupSchema = z.object({ newOwnerId: z.uuid("Please choose the new owner.").optional() });

const codeLetters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const inviteCodeLength = 10;
/** Without letters that look like a number. 32 of them, so each byte gives one and none comes more often. */
export const inviteCodeFrom = (bytes: Uint8Array): string => Array.from(bytes.slice(0, inviteCodeLength), (byte) => codeLetters[byte % 32]).join("");
/** Easier to read and to type. */
export const showInviteCode = (code: string): string => `${code.slice(0, 5)}-${code.slice(5)}`;

const wrongCode = "A code has 10 letters and numbers, like ABCDE-23456.";
/** People type it in small letters and with spaces, or paste the whole link. */
export const inviteCodeSchema = z
  .string("Please enter the code.")
  .max(200, wrongCode)
  .transform((text) => text.replace(/^.*\/join\//, "").toUpperCase().replace(/[^A-Z0-9]/g, ""))
  .pipe(z.string().regex(new RegExp(`^[${codeLetters}]{${inviteCodeLength}}$`), wrongCode));
export const joinGroupSchema = z.object({ code: inviteCodeSchema });
/** For a group of a demo visit. A guest needs no account, only a name. */
export const joinDemoSchema = z.object({ code: inviteCodeSchema, name: nameSchema, timeZone: timeZoneSchema.optional() });
export const joinedDemoSchema = z.object({ groupId: z.uuid() });
/** Guests of one demo visit, also the ones who have left again. */
export const mostGuests = 5;
export const inviteAddress = (site: string, code: string): string => `${site}/join/${showInviteCode(code)}`;

/** `guest` has come with the link of a demo, and `sample` people only send ready-made answers. */
export const memberKinds = ["person", "guest", "sample"] as const;
export const memberSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  kind: z.enum(memberKinds),
  isOwner: z.boolean(),
});

export const groupSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** Whether the person who asks is the owner. */
  isOwner: z.boolean(),
  /** One of the examples that a new account starts with. */
  isSample: z.boolean(),
  /** Whoever joined first is first. */
  members: z.array(memberSchema),
});
export const groupsSchema = z.object({ groups: z.array(groupSchema) });

export const inviteSchema = z.object({ code: z.string(), expiresAt: z.iso.datetime() });
export const groupPageSchema = z.object({
  group: groupSchema,
  /** `null` when there is no link now. */
  invite: inviteSchema.nullable(),
  /** Whether this group can have a link at all. A sample group of a real account has none. */
  canInvite: z.boolean(),
  /** People who cannot come back before the owner allows it. Only the owner sees them. */
  removed: z.array(z.object({ id: z.uuid(), name: z.string() })),
});

/** What somebody sees before joining. */
export const invitePreviewSchema = z.object({
  name: z.string(),
  memberCount: z.number(),
  /** It belongs to a demo visit, so whoever joins is a guest. */
  isDemo: z.boolean(),
});

export const leftGroupSchema = z.object({
  /** Nobody was left who could be the owner. */
  isDeleted: z.boolean(),
});

/** Who can be the owner after this person. Guests and sample people cannot. */
export const nextOwners = <Person extends Pick<Member, "id" | "kind">>(members: Person[], personId: string): Person[] =>
  members.filter(({ id, kind }) => id !== personId && kind === "person");

// Each one gets the numbers of what is there already.

export function requireRoomForGroup(all: number, isDemo: boolean): void {
  const most = isDemo ? groupRoom.demoGroups : groupRoom.groups;
  if (all >= most) throw refused("not_allowed", `${isDemo ? "A demo visit" : "One person"} can be in ${most} groups. Please leave one first.`);
}
export function requireRoomForMember(all: number): void {
  if (all >= groupRoom.members) throw refused("not_allowed", `This group is full. There is room for ${groupRoom.members} people.`);
}

export function requireRoomForSharedProject(all: number): void {
  if (all >= groupRoom.projects) throw refused("not_allowed", `A group has room for ${groupRoom.projects} projects. Please delete an old one first.`);
}
/** `more` are the ones of a project that somebody shares. */
export function requireRoomForSharedTodos(all: number, more = 1): void {
  if (all + more > groupRoom.todos) throw refused("not_allowed", `A group has room for ${groupRoom.todos} to-dos. Please delete some old ones first.`);
}

// The phone app uses the same rules without internet.

interface Viewer {
  personId: string;
  isGroupOwner: boolean;
}
export const mayDeleteSharedTodo = ({ addedBy }: { addedBy: string | null }, { personId, isGroupOwner }: Viewer): boolean => isGroupOwner || addedBy === personId;
/** Nobody loses a project that they have brought. Only when this person is gone, the owner of the group decides. */
export const mayDeleteSharedProject = ({ sharedBy }: { sharedBy: string | null }, { personId, isGroupOwner }: Viewer): boolean =>
  sharedBy === null ? isGroupOwner : sharedBy === personId;
/** It goes back to who has shared it, so this person must still be there. */
export const mayStopSharing = ({ sharedBy }: { sharedBy: string | null }, { personId, isGroupOwner }: Viewer): boolean =>
  sharedBy !== null && (isGroupOwner || sharedBy === personId);

export type Member = z.infer<typeof memberSchema>;
export type Group = z.infer<typeof groupSchema>;
export type GroupPage = z.infer<typeof groupPageSchema>;
export type Invite = z.infer<typeof inviteSchema>;
export type InvitePreview = z.infer<typeof invitePreviewSchema>;
export type JoinedDemo = z.infer<typeof joinedDemoSchema>;
export type NewGroup = z.infer<typeof newGroupSchema>;
export type LeftGroup = z.infer<typeof leftGroupSchema>;
