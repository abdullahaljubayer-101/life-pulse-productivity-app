import { Inject, Injectable } from "@nestjs/common";
import type { CodeSent } from "@life-pulse/shared";
import { fieldError } from "../common/errors/app-error.ts";
import { emails } from "../emails/email-contents.ts";
import { Mailer } from "../emails/mailer.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits } from "../limits/limits.ts";
import { PasswordRefused, type AuthProvider } from "../ports/auth-provider.ts";
import type { BackgroundTasks } from "../ports/background-tasks.ts";
import { AUTH_PROVIDER, BACKGROUND_TASKS } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import { SessionsService, type CurrentSession } from "../sessions/sessions.service.ts";
import { CodesService, passwordTooEasy, wrongCode, type CodeAnswer } from "./codes.service.ts";
import { PeopleService, type Arrival } from "./people.service.ts";
import type { Visitor } from "./visitor.ts";

/** A password counts for all my apps, because they share the login. Both apps say so on the page. */
@Injectable()
export class PasswordsService {
  constructor(
    @Inject(AUTH_PROVIDER) private readonly auth: AuthProvider,
    @Inject(BACKGROUND_TASKS) private readonly background: BackgroundTasks,
    private readonly codes: CodesService,
    private readonly limiter: Limiter,
    private readonly mailer: Mailer,
    private readonly people: PeopleService,
    private readonly sessions: SessionsService,
  ) {}

  /** The answer is the same for every address. An unknown one gets no email. */
  async forgot({ email }: { email: string }, visitor: Visitor): Promise<CodeSent> {
    await this.auth.check();
    await this.mailer.check();
    const { codeId, code } = await this.codes.create("reset", email, null, visitor);
    this.background.run("send a code for a new password", async () => {
      if (await this.auth.findLogin(email)) await this.mailer.send(email, emails.reset(code));
    });
    return { codeId };
  }

  /** Saves the new password, ends the sessions on all devices and lets the person in. */
  async reset(answer: CodeAnswer & { password: string }, visitor: Visitor): Promise<Arrival> {
    const { email } = await this.codes.check("reset", answer, visitor);
    const login = await this.auth.findLogin(email);
    if (!login) throw wrongCode();

    await this.codes.useForPassword(answer.codeId, () => this.auth.setPassword(login.subject, answer.password));
    const arrival = await this.people.welcome(login);
    await this.sessions.endAll(arrival.user.id);
    this.tellAboutNewPassword(email);
    return arrival;
  }

  /** Ends the sessions on all other devices. */
  async change({ user, session }: CurrentSession, input: { currentPassword: string; newPassword: string }): Promise<void> {
    const subject = await this.requirePassword(user, input.currentPassword, "currentPassword");
    if (input.newPassword === input.currentPassword) throw fieldError("newPassword", "This is your password already.");
    try {
      await this.auth.setPassword(subject, input.newPassword);
    } catch (error) {
      throw error instanceof PasswordRefused ? passwordTooEasy("newPassword") : error;
    }
    await this.sessions.endAll(user.id, session);
    this.tellAboutNewPassword(user.email);
  }

  /** Asks for the password again before something important, because an open phone alone is not enough. */
  async requirePassword(user: User, password: string, field = "password"): Promise<string> {
    await this.limiter.take(limits.passwordChecks, user.id);
    const login = await this.auth.checkPassword(user.email, password);
    if (!login || login.subject !== user.authSubject) throw fieldError(field, "This is not your password.");
    return login.subject;
  }

  private tellAboutNewPassword(email: string): void {
    this.background.run("tell about a new password", () => this.mailer.send(email, emails.passwordChanged()));
  }
}
