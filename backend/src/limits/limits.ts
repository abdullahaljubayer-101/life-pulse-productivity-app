import { mostChatPhotos, mostMessages } from "@life-pulse/shared";
import type { User } from "../ports/user-repository.ts";

export interface Limit {
  name: string;
  max: number;
  seconds: number;
  /** What was used up. Without it, the message says that this was a bit fast. */
  reason?: string;
}

const minutes = (count: number) => count * 60;
const hours = (count: number) => count * minutes(60);
const day = hours(24);

const noMoreEmails = "Our free email service has reached its limit for today.";

/**
 * How often something may happen.
 *
 * Many phones can share one address of a mobile network, so a limit for a network is high and never the only one.
 * And a stranger who tries the email of somebody else may not lock that person out. So the tries of a device that has
 * signed in with this email before are counted on their own, and no stranger can use them up. See docs/SECURITY.md.
 */
export const limits = {
  /** A device that this person has used before. */
  signInFromKnownDevice: { name: "sign-in:known-device", max: 10, seconds: minutes(15), reason: "Too many tries." },
  /** One email from one network. In an hour it is less than the next limit, so one stranger cannot use that one up. */
  signInFromNetwork: { name: "sign-in:email-and-network", max: 10, seconds: minutes(15), reason: "Too many tries." },
  /** One email from all devices that are new to it, for somebody who guesses from many networks. */
  signInFromNewDevices: { name: "sign-in:new-devices", max: 50, seconds: hours(1), reason: "Too many tries." },
  /** One network with all emails, for somebody who tries one password with many emails. */
  signInAnyEmail: { name: "sign-in:network", max: 300, seconds: minutes(15), reason: "Too many tries from your network." },

  codesFromKnownDevice: { name: "codes:known-device", max: 5, seconds: hours(1), reason: "You asked for many codes." },
  /** Much less than the next limit, so one stranger cannot use up the codes of somebody else. */
  codesFromNetwork: { name: "codes:email-and-network", max: 8, seconds: day, reason: "You asked for many codes today." },
  /** Nobody can fill the mailbox of somebody else. */
  codesFromNewDevices: { name: "codes:new-devices", max: 20, seconds: day, reason: "This email got many codes today." },
  /** One network cannot use up the codes of everybody. */
  codesAnyEmail: { name: "codes:network", max: 50, seconds: day, reason: "Your network asked for many codes today." },
  codeTries: { name: "code-tries:network", max: 300, seconds: hours(1), reason: "Too many tries from your network." },

  /** For somebody who is signed in and has to show the password again. */
  passwordChecks: { name: "password-checks:person", max: 10, seconds: minutes(15), reason: "Too many tries." },

  /** Gmail allows 500 emails a day, and my other app uses it too. Life Pulse gets 150. The last 20 are for notices and reports. */
  codesOfEverybody: { name: "codes:everybody", max: 130, seconds: day, reason: noMoreEmails },
  /** So new accounts cannot use up the codes for people who have forgotten their password. */
  signUpCodesOfEverybody: { name: "codes:sign-ups", max: 90, seconds: day, reason: noMoreEmails },
  /** Reports are emails too. These two are so small that the codes and the notices above always have their share. */
  reports: { name: "reports:person", max: 5, seconds: day, reason: "You can report 5 messages a day." },
  reportsOfEverybody: { name: "reports:everybody", max: 10, seconds: day, reason: "No more reports can be sent today. You can block this person now." },
  emailsOfEverybody: { name: "emails:everybody", max: 150, seconds: day, reason: noMoreEmails },

  /** Everything small that a person changes. */
  changes: { name: "changes:person", max: 120, seconds: minutes(1) },
  exports: { name: "exports:person", max: 10, seconds: hours(1), reason: "You have downloaded your data many times." },

  /** To-dos, projects, habits, money entries and categories, but no ticks. A visit has less room, because 300 of them share the free database. */
  newThingsOfPerson: { name: "new-things:person", max: 300, seconds: day, reason: "You have added very much today." },
  newThingsOfVisit: { name: "new-things:visit", max: 60, seconds: day, reason: "A demo visit has room for 60 new things." },

  /** See docs/DEMO.md. Sample people write too, and what they say counts for the visit. */
  messagesOfPerson: { name: "messages:person", max: 500, seconds: day, reason: "You have written very many messages today." },
  messagesOfVisit: { name: "messages:visit", max: 200, seconds: day, reason: "A demo visit has room for 200 messages." },
  messagesOfDemoNetwork: { name: "messages:demo-network", max: 600, seconds: day, reason: "Your network has written many demo messages today." },
  messagesOfEverybody: { name: "messages:everybody", max: 5000, seconds: day, reason: "Our free chat has reached its limit for today." },

  /** Each live message counts once for sending and once for each person who can get it. Above these, the chat only gets slower. */
  liveOfPerson: { name: "live:person", max: 4000, seconds: day },
  liveOfVisit: { name: "live:visit", max: 2000, seconds: day },
  liveOfDemoNetwork: { name: "live:demo-network", max: 6000, seconds: day },
  liveOfEverybody: { name: "live:everybody", max: 40_000, seconds: day },
  typing: { name: "typing:person", max: 1, seconds: 3 },

  /** What a phone without internet has collected, 100 changes in each. It also asks once a minute what is new. */
  syncs: { name: "syncs:person", max: 20, seconds: minutes(1) },
  /** A phone that is new, or was away for long, gets everything in several parts. */
  syncParts: { name: "sync-parts:person", max: 120, seconds: minutes(1) },
  /** The database remembers each of these changes for 70 days, so nobody can fill it with them. */
  lateChangesOfPerson: { name: "late-changes:person", max: 3000, seconds: day, reason: "You have changed very much today." },
  lateChangesOfVisit: { name: "late-changes:visit", max: 1000, seconds: day, reason: "You have changed very much today." },

  /** The samples do not count as new things. */
  samples: { name: "samples:person", max: 10, seconds: hours(1), reason: "You have added the samples many times." },

  visitsOfNetwork: { name: "visits:network", max: 100, seconds: day, reason: "The demo was opened many times from your network today." },

  photosOfPerson: { name: "photos:person", max: 30, seconds: day, reason: "You have added many photos today." },
  photosOfVisit: { name: "photos:visit", max: 10, seconds: day, reason: "A demo visit has room for 10 photos." },
  photosOfDemoNetwork: { name: "photos:demo-network", max: 100, seconds: day, reason: "Your network has added many demo photos today." },
} as const satisfies Record<string, Limit>;

/** A demo visitor and the guests have one room together. */
export const countedFor = ({ id, visitId }: User): string => visitId ?? id;
export const newThingsOf = ({ visitId }: User): Limit => (visitId ? limits.newThingsOfVisit : limits.newThingsOfPerson);
export const lateChangesOf = ({ visitId }: User): Limit => (visitId ? limits.lateChangesOfVisit : limits.lateChangesOfPerson);

/** A code of 6 digits has a million possibilities, and this many tries. */
export const triesPerCode = 5;

/** Demo visits that are open at once. With what they hold, the shared database stays far below its 500 MB. */
export const maxOpenVisits = 300;

/** What a group keeps of its chat. The nightly cleanup removes the oldest ones above it. */
export const mostInChat = { messages: mostMessages, photos: mostChatPhotos };

/** All tables of Life Pulse together. The free database has 500 MB for all my apps. Above this, nobody can send messages, and everything else still works. */
export const maxDatabaseSize = 150 * 1024 * 1024;
/** All photos of everybody together. The free storage has 1 GB, and my other apps use it too. */
export const maxPhotoStorage = 300 * 1024 * 1024;
