import { longDayText, dayIn } from "./days.ts";
import { groupRoom, nextOwners, type Group, type Member } from "./group.ts";
import type { Project } from "./todo.ts";

const count = (number: number, one: string, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;

/** Longer sentences about groups. Both apps show the same ones. */
export const groupTexts = {
  about: "Plan something together: a trip, a party, or the work at home.",
  newGroup: "After this, you get a link to invite people.",
  sampleGroup: "This is a sample group with invented people. To invite people, make a group of your own.",

  link: (expiresAt: string, timeZone: string, now: Date) =>
    `Whoever has this link can join until ${longDayText(dayIn(timeZone, new Date(expiresAt)), dayIn(timeZone, now))}. Every member can share it.`,
  noLink: "There is no link right now. Nobody can join.",
  endLink: "Nobody can join with this link any more. You can make a new one at any time.",
  haveCode: "Somebody has sent you a code? It looks like ABCDE-23456.",
  invited: (memberCount: number) => `You are invited to this group. ${count(memberCount, "person is", "people are")} in it.`,
  seenByMembers: "The members see your name. You see everything that is in the group.",
  /** For the phone app, where only one person can be logged in. */
  demoInBrowser: "This group belongs to a demo. Please open its link in a browser.",
  joinAsGuest: "This group belongs to a demo, so you need no account. You are a guest in it, and everything is deleted when the demo ends.",
  besideYou: (name: string) => `${name} stays logged in on the other pages.`,

  joinNeedsAccount: "To join, log in or make an account. It is free.",

  beforeSharing:
    "Everybody in the group can then see and change it, and its to-dos lose their categories. It stays with the group, also when you leave. Only you can delete it. You or the owner of the group can stop sharing it, and then it comes back to you with all its to-dos.",
  stopSharing: ({ sharedBy }: Project, myId: string) =>
    `The group does not see it any more. It goes back to ${sharedBy?.id === myId ? "you" : (sharedBy?.name ?? "who has shared it")} with all its to-dos.`,
  deleteShared: "It is deleted for the whole group, with all its to-dos.",
  onlySharerDeletes: ({ sharedBy }: Project) =>
    sharedBy ? `Only ${sharedBy.name} can delete this project, because ${sharedBy.name} has shared it.` : "Only the owner of the group can delete this project.",
  onlyAdderDeletes: "Only who has added this to-do and the owner of the group can delete it.",

  rename: "All members see the new name.",
  deleteGroup: "The group is gone for everybody. Each shared project goes back to who has shared it.",
  removeMember: (name: string) => `${name} sees nothing of the group any more, and cannot come back with a link before you allow it. The to-dos of ${name} then belong to nobody.`,
  removed: "These people cannot come back with a link before you allow it.",
} as const;

export const membersText = (members: number): string => count(members, "member");
export const roomText = `There is room for ${groupRoom.members} people in a group.`;

/** What stands next to a name, like "You, owner". */
export function memberText({ id, kind, isOwner }: Member, myId: string): string {
  const facts = [id === myId && "You", isOwner && "Owner", kind === "guest" && "Guest", kind === "sample" && "Sample"].filter((fact) => fact !== false);
  return facts.map((fact, place) => (place === 0 ? fact : fact.toLowerCase())).join(", ");
}

/** What happens when this person leaves, and who can be the owner after them. */
export function leavingOf(group: Group, myId: string, projects: Project[]): { text: string; choices: Member[]; isEnd: boolean } {
  const choices = group.isOwner ? nextOwners(group.members, myId) : [];
  if (group.isOwner && choices.length === 0) {
    const isAlone = group.members.length === 1;
    return { text: `${isAlone ? "You are the last one" : "Nobody else here can be the owner"}, so the group is deleted. Shared projects go back to who has shared them.`, choices, isEnd: true };
  }
  const mine = projects.filter(({ group: one, sharedBy }) => one?.id === group.id && sharedBy?.id === myId).length;
  const parts = [
    "You do not see the group any more, and your to-dos in it belong to nobody.",
    mine > 0 && `${count(mine, "project")} that you have shared ${mine === 1 ? "stays" : "stay"} with the group. ${mine === 1 ? "It comes" : "They come"} back to you when the owner stops sharing ${mine === 1 ? "it" : "them"} or deletes the group.`,
  ];
  return { text: parts.filter(Boolean).join(" "), choices, isEnd: false };
}

const named = ({ id, name }: { id: string; name: string }) => ({ value: id, name });
export const groupOptions = (groups: Group[], first: string) => [{ value: "", name: first }, ...groups.map(named)];
/** Who can do a to-do of this project. Empty for a private one. */
export function assigneeOptions(group: Group | undefined, myId: string): { value: string; name: string }[] {
  if (!group) return [];
  return [{ value: "", name: "Nobody yet" }, ...group.members.map(({ id, name }) => ({ value: id, name: id === myId ? `${name} (you)` : name }))];
}
