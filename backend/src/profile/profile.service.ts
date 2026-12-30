import { Inject, Injectable } from "@nestjs/common";
import type { ChangeProfile, Export, Profile } from "@life-pulse/shared";
import { PasswordsService } from "../auth/passwords.service.ts";
import { emails } from "../emails/email-contents.ts";
import { Mailer } from "../emails/mailer.ts";
import { FilesService } from "../files/files.service.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits } from "../limits/limits.ts";
import type { BackgroundTasks } from "../ports/background-tasks.ts";
import type { Database } from "../ports/database.ts";
import { BACKGROUND_TASKS, DATABASE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";

/** Every method takes the person of the session and no other id, so nobody can ask for somebody else. */
@Injectable()
export class ProfileService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(BACKGROUND_TASKS) private readonly background: BackgroundTasks,
    private readonly files: FilesService,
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
      demo: user.kind === "demo" ? { endsAt: session.expiresAt.toISOString() } : null,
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
    await this.database.repositories.users.update(user.id, change);
    return this.show({ ...current, user: { ...user, ...change } });
  }

  async changePhoto(current: CurrentSession, file: Uint8Array, network: string): Promise<Profile> {
    const { user } = current;
    let photoFileId: string | null = null;
    await this.files.addPhoto(user, file, network, async ({ users, files }, photo) => {
      // Read again, because another device can have changed the photo during the upload.
      const before = (await users.find(user.id))?.photoFileId;
      await users.update(user.id, { photoFileId: photo.id });
      if (before) await files.release(user.id, before, new Date());
      photoFileId = photo.id;
    });
    this.files.cleanUpSoon();
    return this.show({ ...current, user: { ...user, photoFileId } });
  }

  async removePhoto(current: CurrentSession): Promise<Profile> {
    const { user } = current;
    await this.limiter.take(limits.changes, user.id);
    if (user.photoFileId) await this.database.repositories.files.release(user.id, user.photoFileId, new Date());
    this.files.cleanUpSoon();
    return this.show({ ...current, user: { ...user, photoFileId: null } });
  }

  async export(user: User): Promise<Export> {
    await this.limiter.take(limits.exports, user.id);
    const photo = await this.files.read(user.id, user.photoFileId);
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
    };
  }

  /** Removes everything in Life Pulse. The login stays, because my other apps use it too. */
  async delete(user: User, password: string): Promise<void> {
    await this.passwords.requirePassword(user, password);
    await this.database.repositories.users.remove(user.id);
    this.files.cleanUpSoon();
    this.background.run("tell about a deleted account", () => this.mailer.send(user.email, emails.accountDeleted()));
  }
}
