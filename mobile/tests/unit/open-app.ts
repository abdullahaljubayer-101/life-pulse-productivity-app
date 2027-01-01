import type { ApiError, Change, Profile, SyncQuestion } from "@life-pulse/shared";
import { File, Paths } from "expo-file-system";
import { renderRouter } from "expo-router/testing-library";
import { waitFor } from "@testing-library/react-native";
import { phone } from "../../src/features/offline/phone.ts";
import { fakePlans } from "../../../shared/tests/fake-plans.ts";
import { answerSync } from "./fake-sync.ts";
import { forgetFiles } from "./native-parts.ts";

export const safePlace = (globalThis as unknown as { safePlace: Map<string, string> }).safePlace;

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
export const nadia: Profile = { ...tisha, name: "Nadia", email: "nadia@example.com", demo: { endsAt: new Date(Date.now() + 12 * 60 * 60_000).toISOString(), isGuest: false } };

type Answer = (body: unknown) => Promise<Response>;

const json = (body: object, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response);
/** An answer without a body. Reading it as JSON fails, like on a real phone. */
const nothing = Promise.resolve({ ok: true, status: 204, json: () => Promise.reject(new SyntaxError("Unexpected end")) } as Response);
export const ok = (body: object) => () => json(body);
export const refused =
  (status: number, code: string, message: string, fields: Record<string, string> = {}): Answer =>
  () =>
    json({ error: { code, message, fields, requestId: "1" } }, status);
export const never: Answer = () => new Promise(() => undefined);

/** An API that knows one person at a time, by the token that it gave. Each route can be changed during a test. */
export function fakeApi(profile: Profile | null) {
  const token = "token-of-this-session";
  const api = {
    profile,
    plans: fakePlans(),
    routes: {} as Record<string, Answer>,
    sent: [] as { route: string; address: string; body: unknown; headers: Record<string, string> }[],
    /** Every change of the plans that the phone has sent, in its order. */
    changes: [] as Change[],
    /** Says no to a change that the phone has made without internet. */
    refuse: (() => null) as (change: Change) => ApiError | null,
    /** An answer to a log-in: from then on, this person is logged in. */
    letIn:
      (person: Profile, isNew = false): Answer =>
      () => {
        api.profile = person;
        return json({ next: "signed_in", isNew, token, deviceToken: person.demo ? null : "token-of-this-phone" });
      },
  };
  safePlace.clear();
  forgetFiles();
  if (profile) safePlace.set("session", token);

  api.routes["GET /health"] = ok({ status: "ok", database: "postgres", uptimeSeconds: 1 });
  api.routes["GET /session"] = () =>
    json({ profile: api.sent.at(-1)!.headers.Authorization === `Bearer ${token}` ? api.profile : null });
  api.routes["PATCH /me"] = (change) => json((api.profile = { ...api.profile!, ...(change as object) }));
  api.routes["POST /auth/sign-out"] = ok({ done: true });
  const known = new Set<string>();
  api.routes["POST /sync"] = (question) => {
    api.changes.push(...((question as SyncQuestion).changes as unknown as Change[]));
    return json(answerSync(api.plans, known, api.refuse, question as SyncQuestion));
  };

  globalThis.fetch = ((address: string, { method, body, headers }: RequestInit) => {
    const route = `${method} ${address.split("/api")[1]}`;
    const content: unknown = typeof body === "string" ? JSON.parse(body) : body;
    api.sent.push({ route, address, body: content, headers: headers as Record<string, string> });
    const answer = api.routes[route];
    if (answer) return answer(content);
    const plan = api.plans.answer(route, content as Record<string, unknown>);
    if (plan === undefined) throw new Error(`The test has no answer for ${route}`);
    return plan ? json(plan) : nothing;
  }) as typeof fetch;
  return api;
}

/** Waits until the API knows everything that somebody has done on the phone. */
export const allSent = () =>
  waitFor(
    () => {
      expect(phone.open!.plans.getState().waitingCount).toBe(0);
      expect(phone.open!.loop.getState().isBusy).toBe(false);
    },
    { timeout: 15_000 },
  );

/** An answer that waits until the test lets it go, for answers that come late or in another order. */
export function held() {
  const waiting: { body: unknown; go: (answer: Answer) => void }[] = [];
  const answer: Answer = (body) =>
    new Promise((resolve) => waiting.push({ body, go: (answer) => resolve(answer(body)) }));
  return { answer, waiting };
}

/** Opens the whole app at one address. The app was started on this phone before, except in a test about the first start. */
export async function openApp(path: string, { isFirstStart = false } = {}) {
  const mark = new File(Paths.document, "installed");
  if (isFirstStart && mark.exists) mark.delete();
  if (!isFirstStart && !mark.exists) mark.create();
  await renderRouter("./src/app", { initialUrl: path });
}
