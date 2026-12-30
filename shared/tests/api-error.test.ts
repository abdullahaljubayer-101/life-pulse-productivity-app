import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ApiError, isWorthAnotherTry, noConnection, readAnswer } from "../src/index.ts";

const schema = z.object({ name: z.string() });
const answer = (ok: boolean, body: unknown) => ({ ok, json: () => Promise.resolve(body) });
const refused = { error: { code: "invalid_input", message: "Please check.", fields: { name: "Too long" }, requestId: "1" } };

describe("an answer of the API", () => {
  it("is checked before a page sees it", async () => {
    await expect(readAnswer(answer(true, { name: "Nadia", more: 1 }), schema)).resolves.toEqual({ name: "Nadia" });
    await expect(readAnswer(answer(true, { name: 1 }), schema)).rejects.toMatchObject({ code: "internal_error" });
  });

  it("becomes an error with its code, message and fields", async () => {
    const error = await readAnswer(answer(false, refused), schema).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: "invalid_input", message: "Please check.", fields: { name: "Too long" } });
  });

  it("may have a code that this app does not know yet", async () => {
    const newer = { error: { ...refused.error, code: "from_the_future" } };
    await expect(readAnswer(answer(false, newer), schema)).rejects.toMatchObject({ code: "from_the_future" });
  });

  it("may not be JSON at all, for example when the server before the API fails", async () => {
    const broken = { ok: false, json: () => Promise.reject(new SyntaxError("Unexpected token A")) };
    await expect(readAnswer(broken, schema)).rejects.toMatchObject({ code: "internal_error" });
  });
});

it("is asked for again once, and only when the server was not ready", () => {
  const notReady = new ApiError("unavailable", "");
  expect([noConnection(), notReady].map((error) => isWorthAnotherTry(0, error))).toEqual([true, true]);
  expect(isWorthAnotherTry(1, notReady)).toBe(false);
  expect(isWorthAnotherTry(0, new ApiError("invalid_input", ""))).toBe(false);
  expect(isWorthAnotherTry(0, new Error("a mistake in our code"))).toBe(false);
});
