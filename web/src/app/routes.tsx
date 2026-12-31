import type { RouteObject } from "react-router";
import { AddPage } from "./add-page.tsx";
import { AppFrame } from "./app-frame.tsx";
import { DesignPage } from "./design-page.tsx";
import { ErrorPage } from "./error-page.tsx";
import { HomePage } from "./home-page.tsx";
import { NotFoundPage } from "./not-found-page.tsx";
import { SectionPage } from "./section-page.tsx";
import { WelcomePage } from "./welcome-page.tsx";
import { ForgotPage } from "../features/accounts/forgot-page.tsx";
import { LogInPage } from "../features/accounts/log-in-page.tsx";
import { SignUpPage } from "../features/accounts/sign-up-page.tsx";
import { CalendarPage } from "../features/calendar/calendar-page.tsx";
import { EditProjectPage } from "../features/projects/edit-project-page.tsx";
import { NewProjectPage } from "../features/projects/new-project-page.tsx";
import { ProjectPage } from "../features/projects/project-page.tsx";
import { ProjectsPage } from "../features/projects/projects-page.tsx";
import { SearchPage } from "../features/search/search-page.tsx";
import { NeedsSession } from "../features/session/needs-session.tsx";
import { CategoriesPage } from "../features/settings/categories-page.tsx";
import { DeletePage } from "../features/settings/delete-page.tsx";
import { EmailsPage } from "../features/settings/emails-page.tsx";
import { PasswordPage } from "../features/settings/password-page.tsx";
import { SettingsPage } from "../features/settings/settings-page.tsx";
import { NewTodoPage } from "../features/todos/new-todo-page.tsx";
import { TodoPage } from "../features/todos/todo-page.tsx";
import { TodosPage } from "../features/todos/todos-page.tsx";

export const routes: RouteObject[] = [
  {
    ErrorBoundary: ErrorPage,
    children: [
      { path: "/", Component: WelcomePage },
      { path: "/signup", Component: SignUpPage },
      { path: "/login", Component: LogInPage },
      { path: "/forgot", Component: ForgotPage },
      {
        Component: NeedsSession,
        children: [
          {
            Component: AppFrame,
            children: [
              { path: "/home", Component: HomePage },
              { path: "/add", Component: AddPage },
              { path: "/design", Component: DesignPage },
              { path: "/todos", Component: TodosPage },
              { path: "/todos/new", Component: NewTodoPage },
              { path: "/todos/:id", Component: TodoPage },
              { path: "/calendar", Component: CalendarPage },
              { path: "/projects", Component: ProjectsPage },
              { path: "/projects/new", Component: NewProjectPage },
              { path: "/projects/:id", Component: ProjectPage },
              { path: "/projects/:id/edit", Component: EditProjectPage },
              { path: "/search", Component: SearchPage },
              { path: "/habits", element: <SectionPage section="habits" /> },
              { path: "/groups", element: <SectionPage section="groups" /> },
              { path: "/money", element: <SectionPage section="money" /> },
              { path: "/settings", Component: SettingsPage },
              { path: "/settings/categories", Component: CategoriesPage },
              { path: "/settings/password", Component: PasswordPage },
              { path: "/settings/delete", Component: DeletePage },
              { path: "/settings/emails", Component: EmailsPage },
            ],
          },
        ],
      },
      { path: "*", Component: NotFoundPage },
    ],
  },
];
