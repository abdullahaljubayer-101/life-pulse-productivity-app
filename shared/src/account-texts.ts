import { cityOf } from "./time-zones.ts";
import { clockTime, dayAndTime } from "./greeting.ts";

/** Longer sentences about accounts and the demo. Both apps show the same ones, so they cannot promise different things. */
export const accountTexts = {
  tagline: "To-dos, money, habits and group plans in one app.",
  demoHint: "No account needed. You get a private copy.",
  startingDemo: "Opening your demo. This can take a few seconds.",
  wakingUp: "Waking up the server. This can take a few seconds.",

  signUp: "First we send a code to your email address. You choose a password after that.",
  forgot: "Type your email address. If it has a login, we send a code to it.",
  // Neither of the two tells whether an address has a login.
  signUpCodeSent: (email: string) => `A code is on its way to ${email}. It can take a minute. Please look in the spam folder too.`,
  resetCodeSent: (email: string) =>
    `If ${email} has a login, a code is on its way. It can take a minute. Please look in the spam folder too.`,
  password: "At least 10 characters, with a letter and a number.",
  newPasswordCounts: "The new password counts everywhere. It is the same login as in the other apps by Abdullah Al Jubayer.",
  passwordChanged: "Your password is changed. All other devices are logged out.",
  newHere: "Your login works here too. Please check your name, and then you are ready.",

  demoEnds: (endsAt: string, timeZone: string) =>
    `Your private demo, until ${dayAndTime(new Date(endsAt), timeZone)}.`,
  demoPerson: "You are Nadia, the person of the demo. When the demo ends, everything in it is deleted.",
  demoOver: "Your demo is over and its data is deleted. You can start a new one.",
  leftDemo: "You have left the demo. Its data is deleted.",
  guestUntil: (endsAt: string, timeZone: string) => `You are a guest in a demo, until ${dayAndTime(new Date(endsAt), timeZone)}.`,
  guestOver: "This demo is over, or you have left it. With a new link you can come back.",
  guestLeft: "You have left the group. Your messages stay there until the demo ends.",
  loggedOut: "You are logged out.",
  loggedOutEverywhere: "You are logged out on all devices.",
  accountDeleted: "Everything that you had in Life Pulse is deleted.",
  sessionOver: "Please log in first.",

  timeThere: (timeZone: string, now: Date) => `In ${cityOf(timeZone)} it is ${clockTime(now, timeZone)} now.`,
  photoHint: "It gets small and square, and the place where it was taken is removed.",
  exportHint: "One file with your profile, photo, to-dos, projects, habits, money, categories, and what you have written and shared in groups.",
  reminders: "You choose a reminder in each to-do and each habit. The phone app shows it, also without internet. Messages from the server are not built yet.",
  demoAccount: "The demo has no password and sends no emails. With an account, you can change your password, log out on all devices and delete your account.",
  emailPreviews: "The demo sends no emails. A real account gets these.",
  logOutEverywhere: "For a lost phone, or a computer that is not yours.",

  deleteAccount: "This removes your profile, your photo, your to-dos, projects, habits and money, and everything else that you have in Life Pulse. Nobody can bring it back.",
  deleteInGroups: "You leave all groups. Your messages and photos there are deleted, and projects that you have shared stay with the group.",
  deleteKeepsLogin:
    "Your login stays, because it also opens the other apps by Abdullah Al Jubayer. If you log in here again, you start with a new account.",
} as const;

/** The letter in place of a photo. */
export const initialOf = (name: string): string => [...name.trim()][0]?.toUpperCase() ?? "?";
