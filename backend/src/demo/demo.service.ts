import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { clockTime, firstPreferences } from "@life-pulse/shared";
import { AppError } from "../common/errors/app-error.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits, maxOpenVisits } from "../limits/limits.ts";
import type { BackgroundTasks } from "../ports/background-tasks.ts";
import type { Database } from "../ports/database.ts";
import { BACKGROUND_TASKS, DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import type { Visit } from "../ports/visit-repository.ts";
import { addFirstThings } from "../samples/first-things.ts";
import { CleanupService } from "../tasks/cleanup.service.ts";

const minute = 60_000;
const visitTime = 24 * 60 * minute;

/** Each visitor gets a visit with an own copy of the person Nadia and everything she has. See docs/DEMO.md. */
@Injectable()
export class DemoService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(BACKGROUND_TASKS) private readonly background: BackgroundTasks,
    private readonly limiter: Limiter,
    private readonly cleanup: CleanupService,
  ) {}

  async start(network: string, timeZone: string = firstPreferences.timeZone): Promise<{ nadia: User; endsAt: Date }> {
    const now = new Date();
    // First this, so a full demo does not use up the visits of a network.
    await this.requirePlace(now, timeZone);
    await this.limiter.take(limits.visitsOfNetwork, network);
    this.background.run("remove ended visits", () => this.cleanup.removeSomeVisits());

    const visit: Visit = { id: randomUUID(), createdAt: now, endsAt: new Date(now.getTime() + visitTime) };
    const nadia: User = {
      id: randomUUID(),
      kind: "demo",
      authSubject: null,
      visitId: visit.id,
      email: "nadia@example.com",
      name: "Nadia",
      photoFileId: null,
      ...firstPreferences,
      timeZone,
      createdAt: now,
    };
    await this.database.transaction(async (own) => {
      await own.visits.create(visit);
      await own.users.create(nadia);
      await addFirstThings(own, nadia);
    });
    return { nadia, endsAt: visit.endsAt };
  }

  private async requirePlace(now: Date, timeZone: string): Promise<void> {
    const { count, firstEnd } = await this.database.repositories.visits.countOpen(now);
    if (count < maxOpenVisits || !firstEnd) return;
    const nextPlace = new Date(Math.ceil(firstEnd.getTime() / minute) * minute);
    // It is less than a day away, so the time alone is clear.
    const time = clockTime(nextPlace, timeZone);
    throw new AppError(
      "demo_full",
      `The demo is full right now. The next place is free at ${time} at the latest. You can also make an account.`,
      { retryAfterSeconds: Math.ceil((nextPlace.getTime() - now.getTime()) / 1000) },
    );
  }
}
