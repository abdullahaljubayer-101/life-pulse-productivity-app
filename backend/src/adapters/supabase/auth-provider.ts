import type { AuthError } from "@supabase/supabase-js";
import { PasswordRefused, type AuthProvider, type Login } from "../../ports/auth-provider.ts";
import { connect, type SupabaseOptions } from "./client.ts";

/**
 * Uses Supabase Auth only to keep emails and passwords. Codes, emails and sessions are ours, because the project is
 * shared: its email templates and its sessions belong to other apps too.
 */
export class SupabaseAuthProvider implements AuthProvider {
  private readonly admin;

  constructor(private readonly options: SupabaseOptions) {
    this.admin = connect(options).auth.admin;
  }

  check(): Promise<void> {
    return Promise.resolve();
  }

  async findLogin(email: string): Promise<Login | null> {
    const login = await this.findAnyLogin(email);
    return login?.isConfirmed ? { subject: login.subject, email: login.email } : null;
  }

  async createLogin(email: string, password: string): Promise<Login | null> {
    const created = await this.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { app: "life-pulse" },
    });
    if (!created.error) return toLogin(created.data.user);
    if (created.error.code !== "email_exists") throw failure("create a login", created.error);

    const known = await this.findAnyLogin(email);
    if (!known || known.isConfirmed) return null;
    // Both in one call, so there is no moment in which the older password works.
    const { data, error } = await this.admin.updateUserById(known.subject, { password, email_confirm: true });
    if (error) throw failure("confirm a login", error);
    return toLogin(data.user);
  }

  async checkPassword(email: string, password: string): Promise<Login | null> {
    // A client of its own, because it keeps the session of the person who signs in.
    const { data, error } = await connect(this.options).auth.signInWithPassword({ email, password });
    if (error?.code === "invalid_credentials" || error?.code === "email_not_confirmed") return null;
    if (error) throw failure("check a password", error);

    // We only wanted to know if the password is right. "local" ends this session and no session of another app.
    const ended = await this.admin.signOut(data.session.access_token, "local");
    if (ended.error) throw failure("end the session of a password check", ended.error);
    return toLogin(data.user);
  }

  async setPassword(subject: string, password: string): Promise<void> {
    const { error } = await this.admin.updateUserById(subject, { password });
    if (error) throw failure("set a password", error);
  }

  /** There is no "find by email". Making a link takes an email, creates nobody and sends nothing. The link is thrown away. */
  private async findAnyLogin(email: string): Promise<(Login & { isConfirmed: boolean }) | null> {
    const { data, error } = await this.admin.generateLink({ type: "recovery", email });
    if (error?.code === "user_not_found") return null;
    if (error) throw failure("look up a login", error);
    return { ...toLogin(data.user), isConfirmed: Boolean(data.user.email_confirmed_at) };
  }
}

const toLogin = ({ id, email = "" }: { id: string; email?: string }): Login => ({ subject: id, email });

/** Keeps the code, which says enough, and leaves out the message, which could repeat an email address. */
function failure(step: string, { code, status }: AuthError): Error {
  if (code === "weak_password") return new PasswordRefused();
  return new Error(`Supabase Auth could not ${step} (${code ?? "no code"}, status ${status ?? "none"})`);
}
