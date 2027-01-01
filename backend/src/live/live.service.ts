import { Inject, Injectable } from "@nestjs/common";
import { liveTimes, type Channel, type LiveEvent, type liveEvents } from "@life-pulse/shared";
import type { z } from "zod";
import { Limiter } from "../limits/limiter.ts";
import { limits, type Limit } from "../limits/limits.ts";
import type { BackgroundTasks } from "../ports/background-tasks.ts";
import type { Database } from "../ports/database.ts";
import type { OwnGroup, StoredGroup } from "../ports/group-repository.ts";
import type { RealtimeBroadcaster } from "../ports/realtime-broadcaster.ts";
import { BACKGROUND_TASKS, DATABASE, REALTIME_BROADCASTER } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";

const passSeconds = 10 * 60;
/** "Is typing" stops first, so there is room for messages until the end. */
const shareForTyping = 0.8;

/** Who causes a live message. It counts for this person. */
export interface Sender {
  user: User;
  /** Only known for what comes from the chat itself. */
  network?: string;
}
type DataOf<Event extends LiveEvent> = z.input<(typeof liveEvents)[Event]>;

/**
 * Tells everybody who has a chat open that something is new. Everything is in the database first, and nobody waits for
 * this. So whatever goes wrong here, the apps find it a little later with their next question.
 */
@Injectable()
export class LiveService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(REALTIME_BROADCASTER) private readonly broadcaster: RealtimeBroadcaster,
    @Inject(BACKGROUND_TASKS) private readonly background: BackgroundTasks,
    private readonly limiter: Limiter,
  ) {}

  /** `false` on a site without the keys for live messages. Then there is nothing to tell. */
  get isSetUp(): boolean {
    return this.broadcaster.address !== null;
  }

  async open(user: User, { id, channelKey }: OwnGroup): Promise<Channel> {
    const { address } = this.broadcaster;
    if (!address || !(await this.hasRoom({ user }, 0))) return { live: null };
    const channel = channelOf({ id, channelKey });
    const { token, expiresAt } = await this.broadcaster.createPass(user.id, [channel], passSeconds);
    return { live: { ...address, channel, token, expiresAt: expiresAt.toISOString() } };
  }
  /** Whether the next message of this person would still go out live. */
  hasRoomFor(user: User): Promise<boolean> {
    return this.isSetUp ? this.hasRoom({ user }, 0) : Promise.resolve(false);
  }

  /** Only when somebody else looks at the chat right now. */
  tell<Event extends LiveEvent>(from: Sender, groupId: string, event: Event, data: DataOf<Event>): void {
    if (!this.isSetUp) return;
    this.background.run("live message", async () => {
      const { groups } = this.database.repositories;
      const group = await groups.find(groupId);
      const seen = group ? await groups.listSeen(groupId, new Date(Date.now() - liveTimes.away * 1000)) : [];
      // On two devices, the same person is there twice. A message of their own also goes to the other one.
      if (!group || seen.every((id) => id === from.user.id && event !== "message")) return;
      const real = (await groups.listMembers([groupId])).filter(({ kind }) => kind !== "sample").length;
      if (!(await this.hasRoom(from, 1 + real, event === "typing" ? shareForTyping : 1))) return;
      await this.broadcaster.send(channelOf(group), event, data);
    });
  }

  /** Something in the chat has changed that is more than one message. */
  tellNews(from: Sender, groupId: string): void {
    this.tell(from, groupId, "news", {});
  }

  /**
   * Somebody has left, so the group has another channel. The old one only says so, for the last time. This is never left
   * out, and it costs little.
   */
  tellMoved(before: Pick<StoredGroup, "id" | "channelKey">): void {
    if (this.isSetUp) this.background.run("live channel has moved", () => this.broadcaster.send(channelOf(before), "moved", {}));
  }

  private async hasRoom({ user: { id, visitId }, network }: Sender, deliveries: number, share = 1): Promise<boolean> {
    const mine: [Limit, string][] = visitId ? [[limits.liveOfVisit, visitId], ...(network ? [[limits.liveOfDemoNetwork, network] as [Limit, string]] : [])] : [[limits.liveOfPerson, id]];
    for (const [limit, ...who] of [...mine, [limits.liveOfEverybody] as [Limit, ...string[]]]) {
      if (!(await this.limiter.hasRoom({ ...limit, max: Math.floor(limit.max * share) }, deliveries, ...who))) return false;
    }
    return true;
  }
}

const channelOf = ({ id, channelKey }: Pick<StoredGroup, "id" | "channelKey">): string => `life-pulse:${id}:${channelKey}`;
