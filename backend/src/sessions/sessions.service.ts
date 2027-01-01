import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error.ts";
import { hashToken, newToken } from "../common/secrets.ts";
import { FilesService } from "../files/files.service.ts";
import { LiveService } from "../live/live.service.ts";
import type { Database } from "../ports/database.ts";
import type { Session } from "../ports/session-repository.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";

const day = 24 * 60 * 60_000;
/** A session ends after this time without any use. */
const quietTime = 30 * day;
/** More devices than anybody uses. Without an end, somebody could fill the database by signing in again and again. */
const maxSessions = 20;

export interface OpenSession {
  /** Only the device gets it. It is never stored and never logged. */
  token: string;
  expiresAt: Date;
}

/** Who sends the request. */
export interface CurrentSession {
  session: Session;
  user: User;
}

@Injectable()
export class SessionsService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly files: FilesService,
    private readonly live: LiveService,
  ) {}

  /** `endsAt` gives a fixed end, for a demo visit. */
  async open(user: User, client: Session["client"], endsAt?: Date): Promise<OpenSession> {
    const { sessions, users } = this.database.repositories;
    if (await users.isLocked(user.id)) throw new AppError("not_allowed", "This account is locked. Please write to the person who runs Life Pulse.");
    const token = newToken();
    const now = new Date();
    const expiresAt = endsAt ?? new Date(now.getTime() + quietTime);
    const session = { tokenHash: hashToken(token), userId: user.id, client, createdAt: now, lastUsedAt: now, expiresAt };
    await sessions.create(session);
    await sessions.keepNewest(user.id, maxSessions);
    return { token, expiresAt };
  }

  /** `null` when the token is unknown, belongs to the other kind of client, or the session is over. */
  async read(token: string, client: Session["client"]): Promise<CurrentSession | null> {
    const current = await this.database.repositories.sessions.find(hashToken(token), new Date());
    return current?.session.client === client ? current : null;
  }

  /**
   * Gives a used session its full time again, once a day, because writing with each request would be a waste.
   * Returns the new end, or `null` when nothing has changed. In a demo visit, the end is fixed.
   */
  async prolong({ session, user }: CurrentSession): Promise<Date | null> {
    const now = new Date();
    if (user.visitId || now.getTime() - session.lastUsedAt.getTime() < day) return null;
    const expiresAt = new Date(now.getTime() + quietTime);
    await this.database.repositories.sessions.prolong(session.tokenHash, { lastUsedAt: now, expiresAt });
    return expiresAt;
  }

  /**
   * Signs out on this device. A demo visit ends with it, for its guests too, so its place is free for the next visitor at
   * once. A guest who goes only ends their own session.
   */
  async leave({ session, user }: CurrentSession): Promise<void> {
    const { sessions, visits, groups } = this.database.repositories;
    if (!user.visitId || user.kind === "guest") return sessions.remove(session.tokenHash);
    const groupsOfVisit = await groups.listOfVisit(user.visitId);
    await visits.remove(user.visitId);
    for (const group of groupsOfVisit) this.live.tellMoved(group);
    this.files.cleanUpSoon();
  }

  /** Ends the sessions of a person on all devices, or on all except this one. */
  endAll(userId: string, except?: Session): Promise<void> {
    return this.database.repositories.sessions.removeAll(userId, except?.tokenHash);
  }
}
