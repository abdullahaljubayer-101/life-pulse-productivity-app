import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { savedDemoGroup, savedGroup, type savedAs } from "./people.ts";

interface PageToCheck {
  path: string;
  /** Nobody is logged in when it is left out. */
  as?: keyof typeof savedAs;
  /** Brings the page into the state to look at. */
  prepare?: (page: Page) => Promise<void>;
  /** A refusal of the API that belongs to the page. The browser writes it down as an error. */
  expected?: RegExp;
}

const waitingCode = { codeId: "0b8f7c0e-2f0a-4c11-9a51-7d1f6f1f0a11", email: "tisha.karim.with.a.long.name@example.com", name: "Tisha" };

/** Opens a sign-up or a forgotten password in the step where it waits for the code. */
const waitForCode = (purpose: "sign-up" | "reset") => async (page: Page) => {
  await page.evaluate(
    ([key, value]) => sessionStorage.setItem(key!, value!),
    [`waiting-code:${purpose}`, JSON.stringify(waitingCode)],
  );
  await page.reload();
  await page.getByLabel("Code from the email").waitFor();
};

const openTrip = async (page: Page) => {
  await page.getByRole("link", { name: /^Cox's Bazar trip/ }).click();
  await page.getByRole("heading", { name: "Next" }).waitFor();
};

const openHabit = async (page: Page, name: string) => {
  await page.getByRole("link", { name }).click();
  await page.getByRole("heading", { name: "The last days" }).waitFor();
};

/** The link and the address are only known after the person with the group was made. */
const readGroup = (file = savedGroup) => JSON.parse(readFileSync(file, "utf8")) as { id: string; code: string };
const openGroup = async (page: Page) => {
  await page.goto(`/groups/${readGroup().id}`);
  await page.getByRole("heading", { name: "Members" }).waitFor();
  await page.getByRole("link", { name: /^Sylhet in spring/ }).waitFor();
};
const openSharedProject = async (page: Page) => {
  await openGroup(page);
  await page.getByRole("link", { name: /^Sylhet in spring/ }).click();
  await page.getByText("For Rafi").waitFor();
};
const openChat = async (page: Page) => {
  await page.getByRole("link", { name: /^Family trip/ }).click();
  await page.getByText("Seen by Rafi").waitFor();
  // The photo is there, and not only its place.
  await expect(page.getByAltText("Photo of Rafi")).toHaveJSProperty("complete", true);
};
/** A guest has pages of their own, and no menu. */
const openAsGuest = async (page: Page, end: string, text: string) => {
  await page.goto(`/guest/groups/${readGroup(savedDemoGroup).id}${end}`);
  await page.getByText(text).first().waitFor();
};
const openMessage = async (page: Page, text: string) => {
  await openChat(page);
  await page.getByRole("button", { name: new RegExp(`^More for the message.*${text}`) }).click();
};
/** Only this page believes that Rafi is blocked, because all pages use the same account. */
const withoutRafi = async (page: Page) => {
  const { group } = (await (await page.request.get(`/api/groups/${readGroup().id}`)).json()) as { group: { members: { id: string; name: string }[] } };
  await page.route("**/api/chats", async (route) => {
    const response = await route.fetch();
    const blocked = group.members.filter(({ name }) => name === "Rafi").map(({ id, name }) => ({ id, name }));
    await route.fulfill({ response, json: { ...((await response.json()) as object), blocked } });
  });
  await page.reload();
};
const openInvite = async (page: Page) => {
  await page.goto(`/join/${readGroup().code}`);
  await page.getByText("2 people are in it.", { exact: false }).waitFor();
};

/** Every page of the web app. A new page only needs a line here to get all checks and pictures. */
export const pages: Record<string, PageToCheck> = {
  welcome: { path: "/" },
  "welcome-again": { path: "/", as: "visitor" },
  signup: { path: "/signup" },
  "signup-errors": {
    path: "/signup",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Send the code" }).click();
      await page.getByText("Please enter your name.").waitFor();
    },
  },
  "signup-code": { path: "/signup", prepare: waitForCode("sign-up") },
  "signup-password": {
    path: "/signup",
    prepare: async (page) => {
      await page.route("**/sign-up/confirm", (route) => route.fulfill({ json: { next: "choose_password" } }));
      await waitForCode("sign-up")(page);
      await page.getByLabel("Code from the email").fill("123456");
      await page.getByRole("button", { name: "Go on" }).click();
      await page.getByText("Now choose a password.").waitFor();
    },
  },
  login: { path: "/login" },
  "login-needed": { path: "/home", prepare: (page) => page.getByText("Please log in first.").waitFor() },
  forgot: { path: "/forgot" },
  "forgot-code": { path: "/forgot", prepare: waitForCode("reset") },
  home: { path: "/home", as: "visitor", prepare: (page) => page.getByText("12 days").waitFor() },
  "home-account": { path: "/home", as: "person", prepare: (page) => page.getByText("12 days").waitFor() },
  todos: { path: "/todos", as: "visitor", prepare: (page) => page.getByText("Call the landlord").waitFor() },
  "todos-account": { path: "/todos", as: "person", prepare: (page) => page.getByText("Call the landlord").waitFor() },
  "todo-new": { path: "/todos/new", as: "visitor" },
  "todo-new-errors": {
    path: "/todos/new",
    as: "visitor",
    prepare: async (page) => {
      await page.getByLabel("Date", { exact: true }).fill("2027-01-31");
      await page.getByLabel("Repeat").selectOption("Every month");
      await page.getByRole("button", { name: "Add the to-do" }).click();
      await page.getByText("Please write what you want to do.").waitFor();
    },
  },
  todo: {
    path: "/todos",
    as: "visitor",
    prepare: async (page) => {
      await page.getByRole("link", { name: /^Football/ }).click();
      await page.getByRole("button", { name: "Delete the to-do" }).click();
      await page.getByText("It will not come again.").waitFor();
    },
  },
  calendar: { path: "/calendar", as: "visitor", prepare: (page) => page.getByText("Call the landlord").waitFor() },
  projects: { path: "/projects", as: "visitor", prepare: (page) => page.getByText("6/10").waitFor() },
  "project-new": { path: "/projects/new", as: "visitor" },
  project: { path: "/projects", as: "visitor", prepare: openTrip },
  "project-edit": {
    path: "/projects",
    as: "visitor",
    prepare: async (page) => {
      await openTrip(page);
      await page.getByRole("link", { name: "Edit" }).click();
      await page.getByRole("button", { name: "Delete the project" }).click();
      await page.getByText("Keep 10 to-dos").waitFor();
    },
  },
  search: { path: "/search?text=trip", as: "visitor", prepare: (page) => page.getByText("Pack for the trip").waitFor() },
  "search-nothing": { path: "/search?text=xyz", as: "visitor", prepare: (page) => page.getByText("Nothing found").waitFor() },
  "search-money": { path: "/search?text=re", as: "visitor", prepare: (page) => page.getByText("Read 20 minutes").waitFor() },
  habits: { path: "/habits", as: "visitor", prepare: (page) => page.getByText("6 of 8 glasses today").waitFor() },
  "habits-account": { path: "/habits", as: "person", prepare: (page) => page.getByText("6 of 8 glasses today").waitFor() },
  "habit-new": { path: "/habits/new", as: "visitor" },
  "habit-new-errors": {
    path: "/habits/new",
    as: "visitor",
    prepare: async (page) => {
      await page.getByText("Many times a day").click();
      await page.getByLabel("How many times a day?").fill("1000");
      await page.getByRole("button", { name: "Add the habit" }).click();
      await page.getByText("Please write a name.").waitFor();
    },
  },
  habit: { path: "/habits", as: "visitor", prepare: (page) => openHabit(page, "Read 20 minutes") },
  "habit-counted": {
    path: "/habits",
    as: "visitor",
    prepare: async (page) => {
      await openHabit(page, "Drink 8 glasses");
      await page.getByRole("button", { name: "Delete the habit" }).click();
      await page.getByText("To keep them, stop the habit instead.").waitFor();
    },
  },
  groups: { path: "/groups", as: "visitor", prepare: (page) => page.getByRole("link", { name: /^Cox's Bazar trip/ }).waitFor() },
  "groups-samples-chat": {
    path: "/groups",
    as: "visitor",
    prepare: async (page) => {
      await page.getByRole("link", { name: /^Cox's Bazar trip/ }).click();
      await page.getByText("Yes please!").waitFor();
    },
  },
  "groups-account": { path: "/groups", as: "person", prepare: (page) => page.getByRole("link", { name: /^Family trip/ }).waitFor() },
  "group-new": { path: "/groups/new", as: "person" },
  group: { path: "/groups", as: "person", prepare: openGroup },
  "group-leave": {
    path: "/groups",
    as: "person",
    prepare: async (page) => {
      await openGroup(page);
      await page.getByRole("button", { name: "Remove Rafi" }).click();
      await page.getByRole("button", { name: "Leave the group" }).click();
      await page.getByLabel("Who is the owner after you?").waitFor();
    },
  },
  chat: { path: "/groups", as: "person", prepare: openChat },
  "chat-message": { path: "/groups", as: "person", prepare: (page) => openMessage(page, "I can book five") },
  "chat-delete": {
    path: "/groups",
    as: "person",
    prepare: async (page) => {
      await openMessage(page, "How much");
      await page.getByRole("button", { name: "Delete", exact: true }).click();
    },
  },
  "chat-answer": {
    path: "/groups",
    as: "person",
    prepare: async (page) => {
      await openMessage(page, "I can book five");
      await page.getByRole("button", { name: "Answer", exact: true }).click();
      await page.getByLabel("Message", { exact: true }).fill("Yes please, book them. I bring the money tomorrow, and the tickets for the boat too.");
      await page.getByRole("button", { name: "Send a to-do" }).click();
      await page.getByRole("button", { name: /^Buy the train tickets/ }).waitFor();
    },
  },
  "chat-report": {
    path: "/groups",
    as: "person",
    prepare: async (page) => {
      await openMessage(page, "I can book five");
      await page.getByRole("button", { name: "Report", exact: true }).click();
    },
  },
  "chat-blocked": {
    path: "/groups",
    as: "person",
    prepare: async (page) => {
      await withoutRafi(page);
      await page.getByRole("link", { name: /^Family trip/ }).click();
      await page.getByText("Rafi has joined").waitFor();
    },
  },
  join: { path: "/join" },
  "join-invite": { path: "/join", prepare: openInvite },
  "join-not-working": {
    path: "/join/ABCDE23456",
    expected: /status of 404/,
    prepare: (page) => page.getByRole("heading", { name: "You cannot join with this link" }).waitFor(),
  },
  "project-shared": {
    path: "/groups",
    as: "person",
    prepare: async (page) => {
      await openSharedProject(page);
      await page.getByRole("button", { name: "Stop sharing" }).click();
      await page.getByText("It goes back to you").waitFor();
    },
  },
  "project-share": {
    path: "/projects",
    as: "person",
    prepare: async (page) => {
      await openTrip(page);
      await page.getByRole("button", { name: "Share with a group" }).click();
      await page.getByText("Everybody in the group can then see and change it", { exact: false }).waitFor();
    },
  },
  "todo-shared": {
    path: "/groups",
    as: "person",
    prepare: async (page) => {
      await openSharedProject(page);
      await page.getByRole("link", { name: /^Buy the train tickets/ }).click();
      await page.getByLabel("Who does it?").waitFor();
    },
  },
  "join-demo": {
    path: "/",
    as: "person",
    prepare: async (page) => {
      await page.goto(`/join/${readGroup(savedDemoGroup).code}`);
      await page.getByRole("button", { name: "Join as a guest" }).waitFor();
    },
  },
  "guest-chat": { path: "/", as: "guest", prepare: (page) => openAsGuest(page, "/chat", "Who can bring a blanket?") },
  "guest-group": { path: "/", as: "guest", prepare: (page) => openAsGuest(page, "", "What we bring") },
  "guest-project": {
    path: "/",
    as: "guest",
    prepare: async (page) => {
      await openAsGuest(page, "", "What we bring");
      await page.getByRole("link", { name: /^What we bring/ }).click();
      await page.getByText("Tea and cups").waitFor();
    },
  },
  "guest-over": { path: "/guest/groups/0b8f7c0e-2f0a-4c11-9a51-7d1f6f1f0a11", prepare: (page) => page.getByText("Your visit is over").waitFor() },
  money: { path: "/money", as: "visitor", prepare: (page) => page.getByText("Where it went").waitFor() },
  "money-account": {
    path: "/money",
    as: "person",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Change the budget" }).click();
      await page.getByLabel(/^Budget for/).waitFor();
    },
  },
  "money-nothing": { path: "/money?month=2020-01", as: "visitor", prepare: (page) => page.getByText("Nothing in this month").waitFor() },
  "money-new": { path: "/money/new", as: "visitor" },
  "money-new-errors": {
    path: "/money/new",
    as: "visitor",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Add it" }).click();
      await page.getByText("Please write an amount, like 250 or 250.50.").waitFor();
    },
  },
  "money-entry": {
    path: "/money",
    as: "visitor",
    prepare: async (page) => {
      await page.getByRole("link", { name: /^Lunch/ }).click();
      await page.getByRole("button", { name: "Delete the entry" }).click();
      await page.getByText("Do you want to delete this entry?").waitFor();
    },
  },
  add: { path: "/add", as: "visitor" },
  design: { path: "/design", as: "visitor" },
  "settings-demo": { path: "/settings", as: "visitor" },
  "settings-emails": { path: "/settings/emails", as: "visitor", prepare: (page) => page.getByText("You sign up", { exact: true }).waitFor() },
  "settings-categories": { path: "/settings/categories", as: "visitor", prepare: (page) => page.getByText("Study").waitFor() },
  "settings-blocked": {
    path: "/settings/blocked",
    as: "person",
    prepare: async (page) => {
      await withoutRafi(page);
      await page.getByRole("button", { name: "Unblock Rafi" }).waitFor();
    },
  },
  "settings-account": { path: "/settings", as: "person" },
  "settings-samples": {
    path: "/settings",
    as: "person",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Remove the sample data" }).click();
      await page.getByText("You have not changed any of them.").waitFor();
    },
  },
  "settings-password": { path: "/settings/password", as: "person" },
  "settings-delete": { path: "/settings/delete", as: "person" },
  "not-found": { path: "/not/a/page" },
};

/** A small phone, an iPhone, a bigger iPhone, a tablet and a computer. */
export const widths = [320, 375, 390, 768, 1280];
export const pictureWidths = [375, 768, 1280];
export const themes = ["light", "dark"] as const;

export const heightFor = (width: number) => (width < 768 ? 812 : 800);
