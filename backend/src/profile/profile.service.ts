import { Inject, Injectable } from "@nestjs/common";
import type { ChangeProfile, Export, Profile } from "@life-pulse/shared";
import { PasswordsService } from "../auth/passwords.service.ts";
import { AppError } from "../common/errors/app-error.ts";
import { emails } from "../emails/email-contents.ts";
import { Mailer } from "../emails/mailer.ts";
import { FilesService } from "../files/files.service.ts";
import { GroupsService } from "../groups/groups.service.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits } from "../limits/limits.ts";
import { toEntry } from "../money/entry-answers.ts";
import type { BackgroundTasks } from "../ports/background-tasks.ts";
import type { Database } from "../ports/database.ts";
import { BACKGROUND_TASKS, DATABASE } from "../ports/tokens.ts";
import type { TodoWithNames } from "../ports/todo-repository.ts";
import type { User } from "../ports/user-repository.ts";
import { toProject } from "../projects/project-answers.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { toTodo } from "../todos/todo-answers.ts";

/** Every day that a calendar can show. */
const everyDay = ["1900-01-01", "2200-12-31"] as const;

/** Every method takes the person of the session and no other id, so nobody can ask for somebody else. */
@Injectable()
export class ProfileService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(BACKGROUND_TASKS) private readonly background: BackgroundTasks,
    private readonly files: FilesService,
    private readonly groups: GroupsService,
    private readonly limiter: Limiter,
    private readonly mailer: Mailer,
    private readonly passwords: PasswordsService,
  ) {}

  async show({ user, session }: CurrentSession): Promise<Profile> {
    const { id, name, email, timeZone, currency, theme } = user;
    return {
      id,
      name,
      email,
      photoUrl: await this.files.linkTo(id, user.photoFileId),
      timeZone,
      currency,
      theme,
      createdAt: user.createdAt.toISOString(),
      demo: user.visitId ? { endsAt: session.expiresAt.toISOString(), isGuest: user.kind === "guest" } : null,
    };
  }

  async change(current: CurrentSession, { name, timeZone, currency, theme }: ChangeProfile): Promise<Profile> {
    const { user } = current;
    await this.limiter.take(limits.changes, user.id);
    // Named one by one, so a new field of a person is never open by accident.
    const change = {
      ...(name !== undefined && { name }),
      ...(timeZone !== undefined && { timeZone }),
      ...(currency !== undefined && { currency }),
      ...(theme !== undefined && { theme }),
    };
    return this.showNow(current, await this.database.repositories.users.update(user.id, change));
  }

  async changePhoto(current: CurrentSession, file: Uint8Array, network: string): Promise<Profile> {
    const { user } = current;
    let changed: User | null = null;
    await this.files.addPhoto(user, file, network, async ({ users, files }, photo) => {
      // Read again, because another device can have changed the photo during the upload.
      const before = (await users.find(user.id))?.photoFileId;
      changed = await users.update(user.id, { photoFileId: photo.id });
      if (before) await files.release(user.id, before, new Date());
    });
    this.files.cleanUpSoon();
    return this.showNow(current, changed);
  }

  async removePhoto(current: CurrentSession): Promise<Profile> {
    const { user } = current;
    await this.limiter.take(limits.changes, user.id);
    const { users, files } = this.database.repositories;
    const photo = (await users.find(user.id))?.photoFileId;
    if (photo) await files.release(user.id, photo, new Date());
    this.files.cleanUpSoon();
    return this.showNow(current, await users.find(user.id));
  }

  /**
   * Answers with what the database says after a change. The person of the session was read at the start of the request,
   * and another request can have changed something since then.
   */
  private showNow(current: CurrentSession, user: User | null): Promise<Profile> {
    if (!user) throw new AppError("not_signed_in", "Please log in first.");
    return this.show({ ...current, user });
  }

  async export(user: User): Promise<Export> {
    await this.limiter.take(limits.exports, user.id);
    const photo = await this.files.read(user.id, user.photoFileId);
    const { todos, projects, categories, habits, money } = this.database.repositories;
    const viewer = { user, groups: [] };
    const allCategories = await categories.list(user.id);
    return {
      app: "Life Pulse",
      exportedAt: new Date().toISOString(),
      profile: {
        name: user.name,
        email: user.email,
        timeZone: user.timeZone,
        currency: user.currency,
        theme: user.theme,
        createdAt: user.createdAt.toISOString(),
      },
      photo: photo && { type: photo.type, base64: Buffer.from(photo.bytes).toString("base64") },
      todos: (await todos.listAll(user.id)).map(toTodo(viewer)),
      projects: (await projects.list([user.id])).map(toProject(viewer)),
      categories: allCategories.flatMap(({ kind, name }) => (kind === "todo" ? [name] : [])),
      habits: (await habits.listOfDays(user.id, ...everyDay)).map(({ id, name, goal, unit, reminderTime, stoppedAt, createdAt, isSample, days }) => ({
        ...{ id, name, goal, unit, reminderTime, isSample, days },
        stoppedAt: stoppedAt?.toISOString() ?? null,
        createdAt: createdAt.toISOString(),
      })),
      money: {
        entries: (await money.listAll(user.id)).map(toEntry),
        budgets: (await money.listBudgets(user.id)).map(({ month, amount, currency }) => ({ month, amount, currency })),
        categories: allCategories.flatMap(({ kind, name }) => (kind === "todo" ? [] : [{ kind, name }])),
      },
      groups: await this.exportGroups(user),
    };
  }

  /** Only what is theirs. What others have written and shared belongs to the others. */
  private async exportGroups(user: User): Promise<Export["groups"]> {
    const { groups, messages, projects, todos } = this.database.repositories;
    const own = await groups.listOwn(user.id);
    const viewer = { user, groups: own };
    const all: Export["groups"] = [];
    for (const { id, name, role, isSample, joinedAt } of own) {
      const written = await messages.listOfAuthor(id, user.id);
      const isMine = ({ addedBy, assignee }: TodoWithNames) => addedBy === user.id || assignee?.id === user.id;
      all.push({
        name,
        isOwner: role === "owner",
        isSample,
        joinedAt: joinedAt.toISOString(),
        messages: written.map(({ text, photo, createdAt, editedAt }) => ({ text, hasPhoto: photo !== null, createdAt: createdAt.toISOString(), editedAt: editedAt?.toISOString() ?? null })),
        projects: (await projects.list([id])).map(toProject(viewer)).filter(({ sharedBy }) => sharedBy?.id === user.id),
        todos: (await todos.listAll(id)).filter(isMine).map(toTodo(viewer)),
      });
    }
    return all;
  }

  /** Removes everything in Life Pulse. The login stays, because my other apps use it too. */
  async delete(user: User, password: string): Promise<void> {
    await this.passwords.requirePassword(user, password);
    await this.groups.removeAccount(user);
    this.files.cleanUpSoon();
    this.background.run("tell about a deleted account", () => this.mailer.send(user.email, emails.accountDeleted()));
  }
}
