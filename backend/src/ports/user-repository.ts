import type { Currency, Theme } from "@life-pulse/shared";

export interface User {
  id: string;
  /** `demo` is the person of a demo visit. It has no login and disappears with the visit. */
  kind: "real" | "demo";
  /** The id at the login service. Only real people have one. */
  authSubject: string | null;
  /** The demo visit that this person belongs to. */
  visitId: string | null;
  email: string;
  name: string;
  photoFileId: string | null;
  timeZone: string;
  currency: Currency;
  theme: Theme;
  createdAt: Date;
}

export type UserChange = Partial<Pick<User, "email" | "name" | "photoFileId" | "timeZone" | "currency" | "theme">>;

export interface UserRepository {
  /** Returns `false` and changes nothing when this login has a person already. */
  create(user: User): Promise<boolean>;
  find(id: string): Promise<User | null>;
  /** Only in a transaction. Other requests that ask in the same way wait until its end. */
  findToChange(id: string): Promise<User | null>;
  findBySubject(authSubject: string): Promise<User | null>;
  /** Returns the person as they are now, also with what another request has changed a moment before. */
  update(id: string, change: UserChange): Promise<User | null>;

  /** Removes the person with everything that belongs to them. Their files go on the list of files to remove. */
  remove(id: string): Promise<void>;
}
