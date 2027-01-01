/** "1 change" or "3 changes". */
export const countChanges = (count: number): string => (count === 1 ? "1 change" : `${count} changes`);
const wait = (count: number) => `${countChanges(count)} ${count === 1 ? "waits" : "wait"}`;
const are = (count: number) => `${countChanges(count)} ${count === 1 ? "is" : "are"}`;
const them = (count: number) => (count === 1 ? "it" : "them");

/** What the phone app says about everything that is not on the server yet. */
export const offlineTexts = {
  /** Without names and without what it is about, because anybody can look at this page. */
  waitsForLogin: (count: number) => `${are(count)} waiting on this phone. Log in again to send ${them(count)}.`,

  othersTitle: "Somebody else was here before",
  others: (count: number) => `${are(count)} still waiting on this phone for another account. If you go on, ${count === 1 ? "it is" : "they are"} deleted.`,
  othersDemo: (count: number) => `${are(count)} still waiting on this phone for an account. If you open the demo, ${count === 1 ? "it is" : "they are"} deleted.`,
  othersConfirm: (count: number) => `Delete ${them(count)} and go on`,

  logOut: (count: number) => `${are(count)} not sent yet. If you log out now, ${count === 1 ? "it is" : "they are"} lost.`,
  trying: "Sending your last changes",

  bar: { offline: "No internet.", noServer: "The server cannot be reached.", tooOld: "Please update the app.", other: "The server has a problem." },
  wait,
} as const;
