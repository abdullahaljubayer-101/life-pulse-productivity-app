import { randomUUID } from "node:crypto";
import type { AuthProvider, Login } from "../../ports/auth-provider.ts";

/** Knows its logins until the end of the process. The password is kept as it is, so it is never for real people. */
export class MemoryAuthProvider implements AuthProvider {
  private readonly logins = new Map<string, Login & { password: string }>();

  findLogin(email: string): Promise<Login | null> {
    return Promise.resolve(withoutPassword(this.logins.get(email.toLowerCase())));
  }

  createLogin(email: string, password: string): Promise<Login | null> {
    const key = email.toLowerCase();
    if (this.logins.has(key)) return Promise.resolve(null);
    const login = { subject: randomUUID(), email: key, password };
    this.logins.set(key, login);
    return Promise.resolve(withoutPassword(login));
  }

  checkPassword(email: string, password: string): Promise<Login | null> {
    const login = this.logins.get(email.toLowerCase());
    return Promise.resolve(login?.password === password ? withoutPassword(login) : null);
  }

  setPassword(subject: string, password: string): Promise<void> {
    const login = [...this.logins.values()].find((one) => one.subject === subject);
    if (!login) return Promise.reject(new Error("There is no login with this subject"));
    login.password = password;
    return Promise.resolve();
  }
}

function withoutPassword(login: Login | undefined): Login | null {
  return login ? { subject: login.subject, email: login.email } : null;
}
