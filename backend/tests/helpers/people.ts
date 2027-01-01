import { randomUUID } from "node:crypto";
import { firstPreferences } from "@life-pulse/shared";
import type { StoredGroup } from "../../src/ports/group-repository.ts";
import type { Session } from "../../src/ports/session-repository.ts";
import type { User } from "../../src/ports/user-repository.ts";
import type { Visit } from "../../src/ports/visit-repository.ts";

export const noon = new Date("2027-01-10T12:00:00.000Z");
export const minutesLater = (minutes: number, from = noon) => new Date(from.getTime() + minutes * 60_000);

export const aPerson = (change: Partial<User> = {}): User => ({
  id: randomUUID(),
  kind: "real",
  authSubject: randomUUID(),
  visitId: null,
  email: "tisha@example.com",
  name: "Tisha",
  photoFileId: null,
  ...firstPreferences,
  createdAt: noon,
  ...change,
});

export const aVisitor = (visit: Visit, change: Partial<User> = {}): User =>
  aPerson({ kind: "demo", authSubject: null, visitId: visit.id, email: "nadia@example.com", name: "Nadia", ...change });

export const aVisit = (endsAt: Date): Visit => ({ id: randomUUID(), createdAt: noon, endsAt });

export const aSession = (user: User, change: Partial<Session> = {}): Session => ({
  tokenHash: randomUUID().replaceAll("-", "").repeat(2),
  userId: user.id,
  client: "web",
  createdAt: noon,
  lastUsedAt: noon,
  expiresAt: minutesLater(60),
  ...change,
});

export const aGuest = (visit: Visit, name = "Sam"): User => aVisitor(visit, { kind: "guest", email: "guest@example.com", name });
export const aSamplePerson = (name = "Imran"): User => aPerson({ kind: "sample", authSubject: null, email: `${name.toLowerCase()}@example.com`, name });

export const aGroup = (change: Partial<StoredGroup> = {}): StoredGroup => ({
  id: randomUUID(),
  name: "Weekend Team",
  visitId: null,
  isSample: false,
  channelKey: "first",
  createdAt: noon,
  ...change,
});
