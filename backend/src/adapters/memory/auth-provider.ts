import { randomUUID } from "node:crypto";
import { PasswordRefused, type AuthProvider, type Login } from "../../ports/auth-provider.ts";

interface MemoryLogin extends Login {
  password: string;
  isConfirmed: boolean;
}

/** Knows its logins until the end of the process. The password is kept as it is, so it is never for real people. */
export class MemoryAuthProvider implements AuthProvider {
  private readonly logins = new Map<string, MemoryLogin>();

  check(): Promise<void> {
    return Promise.resolve();
  }

  /** A login that another app has made. */
  addLogin(email: string, password: string, isConfirmed: boolean): Login {
    const login = { subject: randomUUID(), email: email.toLowerCase(), password, isConfirmed };
    this.logins.set(login.email, login);
    return withoutPassword(login);
  }

  findLogin(email: string): Promise<Login | null> {
    const login = this.confirmed(email);
    return Promise.resolve(login ? withoutPassword(login) : null);
  }

  createLogin(email: string, password: string): Promise<Login | null> {
    if (this.confirmed(email)) return Promise.resolve(null);
    if (isTooSimple(password)) return Promise.reject(new PasswordRefused());
    return Promise.resolve(this.addLogin(email, password, true));
  }

  checkPassword(email: string, password: string): Promise<Login | null> {
    const login = this.confirmed(email);
    return Promise.resolve(login?.password === password ? withoutPassword(login) : null);
  }

  setPassword(subject: string, password: string): Promise<void> {
    const login = [...this.logins.values()].find((one) => one.subject === subject);
    if (!login) return Promise.reject(new Error("There is no login with this subject"));
    if (isTooSimple(password)) return Promise.reject(new PasswordRefused());
    login.password = password;
    return Promise.resolve();
  }

  private confirmed(email: string): MemoryLogin | undefined {
    const login = this.logins.get(email.toLowerCase());
    return login?.isConfirmed ? login : undefined;
  }
}

/** The rule "letters and digits", which a Supabase project can switch on. */
const isTooSimple = (password: string) => !/[a-z]/i.test(password) || !/[0-9]/.test(password);

const withoutPassword = ({ subject, email }: MemoryLogin): Login => ({ subject, email });
