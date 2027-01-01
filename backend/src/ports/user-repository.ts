import type { Currency, Theme } from "@life-pulse/shared";

export interface User {
  id: string;
  /**
   * `demo` is the person of a demo visit, and `guest` somebody with an invite link of this visit. Both have no login and
   * disappear with the visit. `sample` people are in the sample groups. They are the same for everybody and never log in.
   */
  kind: "real" | "demo" | "guest" | "sample";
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
  /** Leaves out the ones that are there already. */
  addSamplePeople(people: User[]): Promise<void>;
  find(id: string): Promise<User | null>;
  /** Only in a transaction. Other requests that ask in the same way wait until its end. */
  findToChange(id: string): Promise<User | null>;
  /** All guests of a demo visit, also the ones who have left. */
  countGuests(visitId: string): Promise<number>;
  findBySubject(authSubject: string): Promise<User | null>;
  /** Returns the person as they are now, also with what another request has changed a moment before. */
  update(id: string, change: UserChange): Promise<User | null>;

  isLocked(id: string): Promise<boolean>;
  /** Only the person who runs Life Pulse does this, by hand. `null` opens the account again. `false` when nobody has this id. */
  setLocked(id: string, since: Date | null): Promise<boolean>;

  /** Removes the person with everything that belongs to them. Their files go on the list of files to remove. */
  remove(id: string): Promise<void>;
}
