import { Inject, Injectable } from "@nestjs/common";
import type { CodeSent } from "@life-pulse/shared";
import { emails } from "../emails/email-contents.ts";
import { Mailer } from "../emails/mailer.ts";
import type { AuthProvider } from "../ports/auth-provider.ts";
import type { BackgroundTasks } from "../ports/background-tasks.ts";
import { AUTH_PROVIDER, BACKGROUND_TASKS } from "../ports/tokens.ts";
import { CodesService, wrongCode, type CodeAnswer } from "./codes.service.ts";
import { PeopleService, type Arrival } from "./people.service.ts";
import type { Visitor } from "./visitor.ts";

/**
 * The login list is shared with my other apps. So a sign-up never tells that an email is known, never changes a password
 * and gives no access before the code. Only the mailbox itself learns more.
 */
@Injectable()
export class SignUpService {
  constructor(
    @Inject(AUTH_PROVIDER) private readonly auth: AuthProvider,
    @Inject(BACKGROUND_TASKS) private readonly background: BackgroundTasks,
    private readonly codes: CodesService,
    private readonly mailer: Mailer,
    private readonly people: PeopleService,
  ) {}

  /** The answer is the same for every address, and nothing is made yet. */
  async start({ email, name }: { email: string; name: string }, visitor: Visitor): Promise<CodeSent> {
    await this.auth.check();
    await this.mailer.check();
    const { codeId, code } = await this.codes.create("sign-up", email, name, visitor);
    this.background.run("send a sign-up code", async () => {
      const login = await this.auth.findLogin(email);
      await this.mailer.send(email, login ? emails.signUpWithLogin(code) : emails.signUp(code));
    });
    return { codeId };
  }

  /**
   * A new person first gets `choose_password`, and then sends the same code again with one.
   * Somebody with a login from another app of mine is in at once, and the password stays as it is.
   */
  async confirm(answer: CodeAnswer & { password?: string | undefined }, visitor: Visitor): Promise<Arrival | "choose_password"> {
    const { codeId, password } = answer;
    const { email, name } = await this.codes.check("sign-up", answer, visitor);

    const known = await this.auth.findLogin(email);
    if (known) {
      await this.codes.use(codeId);
      return this.people.welcome(known, name);
    }
    if (password === undefined) {
      await this.codes.giveMoreTime(codeId);
      return "choose_password";
    }
    const login = await this.codes.useForPassword(codeId, () => this.auth.createLogin(email, password));
    // The same person confirmed this address somewhere else in the last moment.
    if (!login) throw wrongCode();
    return this.people.welcome(login, name);
  }
}
