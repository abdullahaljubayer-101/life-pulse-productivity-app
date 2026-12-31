import { z } from "zod";

/**
 * The app chooses the id of a new thing, once for each form. When the answer of the API gets lost, the thing can be saved
 * already. The second try then has the same id, so the API changes this thing and does not add another one.
 * Phone apps from before do not send one.
 */
export const newIdSchema = z.uuid().optional();

/**
 * Starts with the time, like every UUID of version 7. A phone has no good random numbers without an extra part, and two
 * people may never get the same id.
 */
export function newId(now = Date.now()): string {
  const time = now.toString(16).padStart(12, "0");
  const random = "7xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
  return `${time.slice(0, 8)}-${time.slice(8)}-${random}`;
}
