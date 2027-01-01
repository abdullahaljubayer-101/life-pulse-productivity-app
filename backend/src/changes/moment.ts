import type { Day } from "@life-pulse/shared";
import type { Repositories } from "../ports/database.ts";
import type { User } from "../ports/user-repository.ts";

/** Who changes something, and when. The parts of the app have one function for each change, and it gets this first. */
export interface Moment {
  /** Inside one transaction. When a rule says no, nothing is saved. */
  own: Repositories;
  user: User;
  at: Date;
  /** The day that it was then for the person. */
  today: Day;
  /**
   * The phone had no internet then, and sends the change only now. It could not know what has happened in other places.
   * So whatever somebody has changed later stays, and a project that is gone by now is left out.
   */
  isLate: boolean;
  /** Throws when the person has added too much today. */
  countNewThing: () => Promise<void>;
}
