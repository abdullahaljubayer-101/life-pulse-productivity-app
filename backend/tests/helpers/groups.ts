import { groupPageSchema, inviteSchema } from "@life-pulse/shared";
import type { Device } from "./devices.ts";

/** A new group. The first person is the owner, and the others join with the link. */
export async function makeGroup(owner: Device, ...others: Device[]): Promise<string> {
  const { group } = groupPageSchema.parse((await owner.send("post", "/groups", { name: "Weekend Team" })).body);
  const { code } = inviteSchema.parse((await owner.send("put", `/groups/${group.id}/invite`)).body);
  for (const other of others) groupPageSchema.parse((await other.send("post", "/invites/join", { code })).body);
  return group.id;
}
export const idOf = async (device: Device): Promise<string> => ((await device.send("get", "/me")).body as { id: string }).id;
