// The rule for a thing that was changed in two places: every part of it is looked at on its own, and the newest change
// of a part wins. So a new name from the phone and a new date from the website both stay.

/** When each part of a thing was changed last, as ISO text. A part that was never changed is not in here. */
export type FieldTimes = Record<string, string>;

/** If a change of this moment is not older than what is there. */
export const isNewest = (times: FieldTimes, part: string, at: string): boolean => at >= (times[part] ?? "");

/** Leaves out every part that somebody has changed later in another place. */
export function newestParts<Change extends object>(times: FieldTimes, change: Change, at: string): { change: Partial<Change>; times: FieldTimes } {
  const parts = Object.entries(change).filter(([part, value]) => value !== undefined && isNewest(times, part, at));
  return {
    change: Object.fromEntries(parts) as Partial<Change>,
    times: { ...times, ...Object.fromEntries(parts.map(([part]) => [part, at])) },
  };
}
