import { Inject, Injectable } from "@nestjs/common";
import { dayIn } from "@life-pulse/shared";
import { Limiter } from "../limits/limiter.ts";
import { limits, newThingsOf } from "../limits/limits.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import type { Moment } from "./moment.ts";

@Injectable()
export class Changes {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
  ) {}

  /** Something that a person changes right now, in the web app or in an older phone app. */
  async now<T>(user: User, work: (moment: Moment) => Promise<T>): Promise<T> {
    await this.limiter.take(limits.changes, user.id);
    return this.at(user, { at: new Date(), timeZone: user.timeZone, isLate: false }, work);
  }

  /** Runs completely or not at all. */
  at<T>(user: User, { at, timeZone, isLate }: { at: Date; timeZone: string; isLate: boolean }, work: (moment: Moment) => Promise<T>): Promise<T> {
    return this.database.change(user.id, (own) =>
      work({ own, user, at, today: dayIn(timeZone, at), isLate, countNewThing: () => this.limiter.takeIn(own, newThingsOf(user), user.id) }),
    );
  }
}
