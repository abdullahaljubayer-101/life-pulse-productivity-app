import { sections, type SectionKey } from "@life-pulse/shared";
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
import { NeedsSession } from "../features/session/needs-session.tsx";
import { DeletePage } from "../features/settings/delete-page.tsx";
import { EmailsPage } from "../features/settings/emails-page.tsx";
import { PasswordPage } from "../features/settings/password-page.tsx";
import { SettingsPage } from "../features/settings/settings-page.tsx";

const sectionKeys = Object.keys(sections) as SectionKey[];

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
              ...sectionKeys.map((key) => ({ path: `/${key}`, element: <SectionPage section={key} /> })),
              { path: "/settings", Component: SettingsPage },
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
