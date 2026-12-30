import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { PasswordRefused, type AuthProvider } from "../../src/ports/auth-provider.ts";

interface Opened {
  auth: AuthProvider;
  /** Another app of mine makes a login in the same list. */
  addLogin: (email: string, password: string, isConfirmed: boolean) => unknown;
}

/** What every login service must do. It may already know other people, because the real one is shared. */
export function describeAuthProvider(name: string, open: () => Promise<Opened>) {
  describe(`${name} keeps the login contract`, () => {
    let auth: AuthProvider;
    let addLogin: Opened["addLogin"];
    let email: string;
    beforeEach(async () => {
      ({ auth, addLogin } = await open());
      email = `nadia-${randomUUID()}@example.com`;
    });

    it("can be used", async () => {
      await expect(auth.check()).resolves.toBeUndefined();
    });

    it("finds a login by its email, without upper and lower case, and makes nobody by looking", async () => {
      expect(await auth.findLogin(email)).toBeNull();
      expect(await auth.findLogin(email)).toBeNull();
      const login = await auth.createLogin(email, "right password 1");
      expect(login).toEqual({ subject: expect.any(String) as string, email });
      expect(await auth.findLogin(email.toUpperCase())).toEqual(login);
    });

    it("never changes a login that exists, also one of another app", async () => {
      await addLogin(email, "right password 1", true);
      expect(await auth.createLogin(email.toUpperCase(), "other password 2")).toBeNull();
      expect(await auth.checkPassword(email, "right password 1")).toMatchObject({ email });
      expect(await auth.checkPassword(email, "other password 2")).toBeNull();
    });

    it("treats an email that was never confirmed as free, and the password from before stays useless", async () => {
      await addLogin(email, "from a stranger 1", false);
      expect(await auth.findLogin(email)).toBeNull();
      expect(await auth.checkPassword(email, "from a stranger 1")).toBeNull();

      const login = await auth.createLogin(email, "right password 1");
      expect(login).toMatchObject({ email });
      expect(await auth.checkPassword(email, "from a stranger 1")).toBeNull();
      expect(await auth.checkPassword(email, "right password 1")).toEqual(login);
    });

    it("gives the same answer for a wrong password and an unknown email", async () => {
      await auth.createLogin(email, "right password 1");
      expect(await auth.checkPassword(email, "wrong password 1")).toBeNull();
      expect(await auth.checkPassword(`x${email}`, "right password 1")).toBeNull();
    });

    it("changes a password", async () => {
      const login = await auth.createLogin(email, "right password 1");
      await auth.setPassword(login!.subject, "new password 2");
      expect(await auth.checkPassword(email, "right password 1")).toBeNull();
      expect(await auth.checkPassword(email, "new password 2")).toEqual(login);
    });

    it("refuses a password without a letter or a number, and changes nothing", async () => {
      await expect(auth.createLogin(email, "123456789012")).rejects.toThrow(PasswordRefused);
      expect(await auth.findLogin(email)).toBeNull();
      const login = await auth.createLogin(email, "right password 1");
      await expect(auth.setPassword(login!.subject, "only letters")).rejects.toThrow(PasswordRefused);
      expect(await auth.checkPassword(email, "right password 1")).toEqual(login);
    });

    it("refuses to change the password of nobody", async () => {
      await expect(auth.setPassword(randomUUID(), "new password 2")).rejects.toThrow();
    });
  });
}
