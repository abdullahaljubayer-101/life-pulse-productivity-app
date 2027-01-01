import { accountTexts } from "@life-pulse/shared";
import type { RouteObject } from "react-router";
import { Loading } from "../components/loading.tsx";
import { Waiting } from "../components/waiting.tsx";
import { NeedsSession } from "../features/session/needs-session.tsx";
import { ErrorPage } from "./error-page.tsx";
import { pageFrom } from "./load-page.ts";
import { NotFoundPage } from "./not-found-page.tsx";
import { Root } from "./root.tsx";
import { WelcomePage } from "./welcome-page.tsx";

const firstLoading = (text: string) => () => (
  <Waiting>
    <Loading text={text} />
  </Waiting>
);

/** Everything of one group. A guest of a demo sees only these pages. */
const groupPages: RouteObject[] = [
  { path: "/groups/:id", lazy: pageFrom(() => import("../features/groups/group-page.tsx"), "GroupPage") },
  { path: "/groups/:id/chat", lazy: pageFrom(() => import("../features/chat/chat-page.tsx"), "ChatPage") },
  { path: "/projects/:id", lazy: pageFrom(() => import("../features/projects/project-page.tsx"), "ProjectPage") },
  { path: "/todos/new", lazy: pageFrom(() => import("../features/todos/new-todo-page.tsx"), "NewTodoPage") },
  { path: "/todos/:id", lazy: pageFrom(() => import("../features/todos/todo-page.tsx"), "TodoPage") },
];

// Only what the very first page needs is in the main file. Every other page comes when somebody opens it.
export const routes: RouteObject[] = [
  {
    Component: Root,
    ErrorBoundary: ErrorPage,
    HydrateFallback: firstLoading("Loading"),
    children: [
      { path: "/", Component: WelcomePage },
      { path: "/signup", lazy: pageFrom(() => import("../features/accounts/sign-up-page.tsx"), "SignUpPage") },
      { path: "/login", lazy: pageFrom(() => import("../features/accounts/log-in-page.tsx"), "LogInPage") },
      { path: "/join", lazy: pageFrom(() => import("../features/groups/join-page.tsx"), "JoinPage") },
      { path: "/join/:code", lazy: pageFrom(() => import("../features/groups/join-page.tsx"), "JoinPage") },
      { path: "/forgot", lazy: pageFrom(() => import("../features/accounts/forgot-page.tsx"), "ForgotPage") },
      {
        Component: NeedsSession,
        HydrateFallback: firstLoading(accountTexts.wakingUp),
        children: [
          {
            lazy: pageFrom(() => import("./app-frame.tsx"), "AppFrame"),
            children: [
              ...groupPages,
              { path: "/home", lazy: pageFrom(() => import("./home-page.tsx"), "HomePage") },
              { path: "/add", lazy: pageFrom(() => import("./add-page.tsx"), "AddPage") },
              { path: "/design", lazy: pageFrom(() => import("./design-page.tsx"), "DesignPage") },
              { path: "/todos", lazy: pageFrom(() => import("../features/todos/todos-page.tsx"), "TodosPage") },
              { path: "/calendar", lazy: pageFrom(() => import("../features/calendar/calendar-page.tsx"), "CalendarPage") },
              { path: "/projects", lazy: pageFrom(() => import("../features/projects/projects-page.tsx"), "ProjectsPage") },
              { path: "/projects/new", lazy: pageFrom(() => import("../features/projects/new-project-page.tsx"), "NewProjectPage") },
              { path: "/projects/:id/edit", lazy: pageFrom(() => import("../features/projects/edit-project-page.tsx"), "EditProjectPage") },
              { path: "/search", lazy: pageFrom(() => import("../features/search/search-page.tsx"), "SearchPage") },
              { path: "/habits", lazy: pageFrom(() => import("../features/habits/habits-page.tsx"), "HabitsPage") },
              { path: "/habits/new", lazy: pageFrom(() => import("../features/habits/new-habit-page.tsx"), "NewHabitPage") },
              { path: "/habits/:id", lazy: pageFrom(() => import("../features/habits/habit-page.tsx"), "HabitPage") },
              { path: "/money", lazy: pageFrom(() => import("../features/money/money-page.tsx"), "MoneyPage") },
              { path: "/money/new", lazy: pageFrom(() => import("../features/money/new-entry-page.tsx"), "NewEntryPage") },
              { path: "/money/:id", lazy: pageFrom(() => import("../features/money/entry-page.tsx"), "EntryPage") },
              { path: "/groups", lazy: pageFrom(() => import("../features/groups/groups-page.tsx"), "GroupsPage") },
              { path: "/groups/new", lazy: pageFrom(() => import("../features/groups/new-group-page.tsx"), "NewGroupPage") },
              { path: "/settings", lazy: pageFrom(() => import("../features/settings/settings-page.tsx"), "SettingsPage") },
              { path: "/settings/blocked", lazy: pageFrom(() => import("../features/settings/blocked-page.tsx"), "BlockedPage") },
              { path: "/settings/categories", lazy: pageFrom(() => import("../features/settings/categories-page.tsx"), "CategoriesPage") },
              { path: "/settings/password", lazy: pageFrom(() => import("../features/settings/password-page.tsx"), "PasswordPage") },
              { path: "/settings/delete", lazy: pageFrom(() => import("../features/settings/delete-page.tsx"), "DeletePage") },
              { path: "/settings/emails", lazy: pageFrom(() => import("../features/settings/emails-page.tsx"), "EmailsPage") },
            ],
          },
        ],
      },
      { path: "*", Component: NotFoundPage },
    ],
  },
];

/** The same pages again under `/guest`, in a tab of their own. See docs/ARCHITECTURE.md, "Two people in one browser". */
export const guestRoutes: RouteObject[] = [
  {
    Component: Root,
    ErrorBoundary: ErrorPage,
    HydrateFallback: firstLoading("Loading"),
    children: [
      {
        Component: NeedsSession,
        HydrateFallback: firstLoading(accountTexts.wakingUp),
        children: [{ lazy: pageFrom(() => import("./guest-frame.tsx"), "GuestFrame"), children: groupPages }],
      },
      { path: "*", lazy: pageFrom(() => import("./guest-over-page.tsx"), "GuestOverPage") },
    ],
  },
];
