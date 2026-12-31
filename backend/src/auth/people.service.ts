import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { firstPreferences } from "@life-pulse/shared";
import type { Login } from "../ports/auth-provider.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import { addFirstThings } from "../samples/first-things.ts";

export interface Arrival {
  user: User;
  /** The person was not in Life Pulse before, but may have a login from another app of mine. */
  isNew: boolean;
}

@Injectable()
export class PeopleService {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  /** Finds the person of a login that was just proved, and makes one when it is their first time here. */
  async welcome({ subject, email }: Login, name?: string | null): Promise<Arrival> {
    const { users } = this.database.repositories;
    const known = await users.findBySubject(subject);
    if (known) {
      // Another app of mine can change the address of the login.
      if (known.email !== email) await users.update(known.id, { email });
      return { user: { ...known, email }, isNew: false };
    }

    const user: User = {
      id: randomUUID(),
      kind: "real",
      authSubject: subject,
      visitId: null,
      email,
      name: name ?? nameFrom(email),
      photoFileId: null,
      ...firstPreferences,
      createdAt: new Date(),
    };
    const isNew = await this.database.transaction(async (own) => {
      if (!(await own.users.create(user))) return false;
      await addFirstThings(own, user);
      return true;
    });
    if (isNew) return { user, isNew };
    // The same person signed in twice at the same moment, and the other request was first.
    return this.welcome({ subject, email });
  }
}

/** A start for people who come with a login from another app. The app then shows them their profile. */
function nameFrom(email: string): string {
  const [first = ""] = email.split("@");
  return first.slice(0, 60);
}
