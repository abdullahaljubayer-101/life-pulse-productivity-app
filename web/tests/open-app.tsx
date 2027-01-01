import type { Profile } from "@life-pulse/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, configure, render, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { expect, vi } from "vitest";
import { fakePlans } from "../../shared/tests/fake-plans.ts";
import { guestPages, isGuestTab } from "../src/api/client.ts";
import { createQueryClient } from "../src/api/query-client.ts";
import { guestRoutes, routes } from "../src/app/routes.tsx";

// The first page of a test loads its code too, and that takes a moment on a busy computer.
configure({ asyncUtilTimeout: 5000 });

export const tisha: Profile = {
  id: "4c1f1a5e-6f0b-4a54-9d3c-1a2b3c4d5e6f",
  name: "Tisha",
  email: "tisha@example.com",
  photoUrl: null,
  timeZone: "Asia/Dhaka",
  currency: "BDT",
  theme: "system",
  createdAt: "2026-12-30T12:00:00.000Z",
  demo: null,
};
export const nadia: Profile = { ...tisha, name: "Nadia", email: "nadia@example.com", demo: { endsAt: "2026-12-31T12:40:00.000Z", isGuest: false } };
export const guest: Profile = { ...tisha, name: "Sam", email: "guest@example.com", demo: { endsAt: "2026-12-31T12:40:00.000Z", isGuest: true } };

export type Answer = (body: unknown) => Response | Promise<Response>;

export const ok = (body: object) => () => Response.json(body);
export const signedIn = (isNew = false) => ok({ next: "signed_in", isNew, token: null, deviceToken: null });
export const refused =
  (status: number, code: string, message: string, fields: Record<string, string> = {}): Answer =>
  () =>
    Response.json({ error: { code, message, fields, requestId: "1" } }, { status });
export const never: Answer = () => new Promise(() => undefined);

/** An API that knows one person at a time. Each route can be changed during a test, like `api.routes["POST /demo"] = ...`. */
export function fakeApi(profile: Profile | null) {
  const api = {
    profile,
    plans: fakePlans(),
    routes: {} as Record<string, Answer>,
    /** Everything that was sent to change something. */
    sent: [] as { route: string; body: unknown; headers: Record<string, string> }[],
  };
  api.routes["GET /session"] = () => Response.json({ profile: api.profile });
  api.routes["PATCH /me"] = (change) => Response.json((api.profile = { ...api.profile!, ...(change as object) }));
  api.routes["POST /auth/sign-out"] = () => {
    api.profile = null;
    return Response.json({ done: true });
  };

  vi.stubGlobal(
    "fetch",
    vi.fn(async (address: string, options: RequestInit = {}) => {
      const route = `${options.method ?? "GET"} ${address.replace("/api", "")}`;
      const body: unknown = typeof options.body === "string" ? JSON.parse(options.body) : options.body;
      if (!route.startsWith("GET ")) api.sent.push({ route, body, headers: options.headers as Record<string, string> });
      const answer = api.routes[route];
      if (answer) return await answer(body);
      const plan = api.plans.answer(route, body as Record<string, unknown>);
      if (plan === undefined) throw new Error(`The test has no answer for ${route}`);
      return plan ? Response.json(plan) : new Response(null, { status: 204 });
    }),
  );
  return api;
}

/** An answer that waits until the test lets it go, for answers that come late or in another order. */
export function held() {
  const waiting: { body: unknown; go: (answer: Answer) => void }[] = [];
  const answer: Answer = (body) =>
    new Promise((resolve) => waiting.push({ body, go: (answer) => resolve(answer(body)) }));
  return { answer, waiting };
}

/** Shows the first moment of the web app at one address, like after loading the page again. */
export function startApp(path: string) {
  cleanup();
  vi.stubGlobal("scrollTo", vi.fn());
  const queryClient = createQueryClient();
  queryClient.setDefaultOptions({ ...queryClient.getDefaultOptions(), queries: { ...queryClient.getDefaultOptions().queries, retry: false } });
  // Like main.tsx: the address says whose tab it is.
  window.history.replaceState(null, "", path);
  const router = isGuestTab() ? createMemoryRouter(guestRoutes, { initialEntries: [path], basename: guestPages }) : createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, pathNow: () => router.state.location.pathname };
}

/** The same, and waits until the file of the page is there. */
export async function openApp(path: string) {
  const { router, pathNow } = startApp(path);
  await waitFor(() => expect(router.state.initialized).toBe(true));
  return { pathNow };
}
