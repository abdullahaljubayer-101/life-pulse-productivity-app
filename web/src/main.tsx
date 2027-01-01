import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { guestPages, isGuestTab } from "./api/client.ts";
import { createQueryClient } from "./api/query-client.ts";
import { guestRoutes, routes } from "./app/routes.tsx";
import { sessionQuery } from "./features/session/session.ts";
import "./index.css";

const queryClient = createQueryClient();
// Asked at once, while the browser still loads the file of the page.
void queryClient.prefetchQuery(sessionQuery);
const router = isGuestTab() ? createBrowserRouter(guestRoutes, { basename: guestPages }) : createBrowserRouter(routes);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
