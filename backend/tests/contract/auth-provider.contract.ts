import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { AuthProvider } from "../../src/ports/auth-provider.ts";

/** What every login service must do. It may already know other people, because the real one is shared. */
export function describeAuthProvider(name: string, open: () => Promise<AuthProvider>) {
  describe(`${name} keeps the login contract`, () => {
    let auth: AuthProvider;
    let email: string;
    beforeEach(async () => {
      auth = await open();
      email = `nadia-${randomUUID()}@example.com`;
    });

    it("finds a login by its email, without upper and lower case", async () => {
      expect(await auth.findLogin(email)).toBeNull();
      const login = await auth.createLogin(email, "right password 1");
      expect(login).toEqual({ subject: expect.any(String) as string, email });
      expect(await auth.findLogin(email.toUpperCase())).toEqual(login);
    });

    it("never changes a login that exists", async () => {
      const login = await auth.createLogin(email, "right password 1");
      expect(await auth.createLogin(email.toUpperCase(), "other password 2")).toBeNull();
      expect(await auth.checkPassword(email, "right password 1")).toEqual(login);
      expect(await auth.checkPassword(email, "other password 2")).toBeNull();
    });

    it("gives the same answer for a wrong password and an unknown email", async () => {
      await auth.createLogin(email, "right password 1");
      expect(await auth.checkPassword(email, "wrong password")).toBeNull();
      expect(await auth.checkPassword(`x${email}`, "right password 1")).toBeNull();
    });

    it("changes a password", async () => {
      const login = await auth.createLogin(email, "right password 1");
      await auth.setPassword(login!.subject, "new password 2");
      expect(await auth.checkPassword(email, "right password 1")).toBeNull();
      expect(await auth.checkPassword(email, "new password 2")).toEqual(login);
    });

    it("refuses to change the password of nobody", async () => {
      await expect(auth.setPassword(randomUUID(), "new password 2")).rejects.toThrow();
    });
  });
}
