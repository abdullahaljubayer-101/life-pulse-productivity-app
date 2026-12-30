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

const sectionKeys = Object.keys(sections) as SectionKey[];

export const routes: RouteObject[] = [
  {
    ErrorBoundary: ErrorPage,
    children: [
      { path: "/", Component: WelcomePage },
      {
        Component: AppFrame,
        children: [
          { path: "/home", Component: HomePage },
          { path: "/add", Component: AddPage },
          { path: "/design", Component: DesignPage },
          ...sectionKeys.map((key) => ({ path: `/${key}`, element: <SectionPage section={key} /> })),
        ],
      },
      { path: "*", Component: NotFoundPage },
    ],
  },
];
