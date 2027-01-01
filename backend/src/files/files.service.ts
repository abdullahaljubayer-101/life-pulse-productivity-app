import { randomUUID } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { roomTexts } from "@life-pulse/shared";
import { AppError } from "../common/errors/app-error.ts";
import { describeError } from "../common/errors/describe-error.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits, maxPhotoStorage } from "../limits/limits.ts";
import type { BackgroundTasks } from "../ports/background-tasks.ts";
import type { Database, Repositories } from "../ports/database.ts";
import type { StoredFile } from "../ports/file-repository.ts";
import type { FileStorage } from "../ports/file-storage.ts";
import { BACKGROUND_TASKS, DATABASE, FILE_STORAGE } from "../ports/tokens.ts";
import type { User } from "../ports/user-repository.ts";
import { shrinkPhoto, type PhotoShape } from "./shrink-photo.ts";

const minute = 60_000;
/** An upload that takes longer than this has failed. */
const uploadTime = 60 * minute;
/**
 * A photo is loaded right after the answer that holds its link, so this is enough. Caches on the way keep a copy as long
 * as the link lives, also when the photo is deleted. So it is also the longest time that a deleted photo can be seen.
 */
const linkSeconds = 60;
/** A chat has many photos, and somebody looks at them for longer. Whoever is removed from the group can use an old link for at most this time. */
export const chatLinkSeconds = 5 * 60;

/** Checks and stores photos. A photo opens only with a link that works for a few minutes. */
@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    @Inject(BACKGROUND_TASKS) private readonly background: BackgroundTasks,
    private readonly limiter: Limiter,
  ) {}

  /** Stores the photo, and saves its row together with `change`: either both, or none of them. */
  async addPhoto(
    owner: User,
    file: Uint8Array,
    network: string,
    change: (repositories: Repositories, photo: StoredFile) => Promise<void>,
  ): Promise<void> {
    const photo = await this.upload(owner, file, network, owner.id, "square");
    await this.database.transaction(async (repositories) => {
      await repositories.files.add(photo);
      await change(repositories, photo);
    });
  }

  /**
   * Puts a photo into the storage that will belong to `ownerId`, a person or a group. Its row comes next, with
   * `files.add` in the transaction that needs it. Without a row, the photo is removed again after an hour.
   */
  async upload(user: User, file: Uint8Array, network: string, ownerId: string, shape: PhotoShape): Promise<StoredFile> {
    await this.countPhoto(user, network);
    const { bytes, type, width, height } = await shrinkPhoto(file, shape);
    const { files } = this.database.repositories;
    if ((await files.totalSize()) + bytes.length > maxPhotoStorage) {
      throw new AppError("unavailable", roomTexts.photos.full);
    }
    const id = randomUUID();
    const photo = { id, ownerId, storageKey: `photos/${id}`, type, size: bytes.length, width, height, createdAt: new Date() };
    await files.announce(photo.storageKey, new Date(Date.now() + uploadTime));
    await this.storage.put(photo.storageKey, bytes, type);
    return photo;
  }

  /** `null` when there is no file, or when the storage does not answer. A page without its photo is better than no page. */
  async linkTo(ownerId: string, fileId: string | null, seconds = linkSeconds): Promise<string | null> {
    const file = fileId ? await this.database.repositories.files.find(ownerId, fileId) : null;
    if (!file) return null;
    try {
      return await this.storage.temporaryLink(file.storageKey, seconds);
    } catch (error) {
      this.logger.error({ message: "No link to a photo", error: describeError(error) });
      return null;
    }
  }

  async read(ownerId: string, fileId: string | null): Promise<{ type: string; bytes: Uint8Array } | null> {
    const file = fileId ? await this.database.repositories.files.find(ownerId, fileId) : null;
    const bytes = file && (await this.storage.read(file.storageKey));
    return file && bytes ? { type: file.type, bytes } : null;
  }

  /** Removes the files on the list from the storage. What fails now stays on the list for the next time. */
  async cleanUp(): Promise<number> {
    const { files } = this.database.repositories;
    // The clock of the database can be a moment ahead.
    const soon = new Date(Date.now() + minute);
    let count = 0;
    for (;;) {
      const keys = await files.listToRemove(soon, 100);
      if (keys.length === 0) return count;
      await this.storage.remove(keys);
      await files.forgetRemoved(keys);
      count += keys.length;
    }
  }

  cleanUpSoon(): void {
    this.background.run("remove files", () => this.cleanUp());
  }

  private async countPhoto(owner: User, network: string): Promise<void> {
    if (!owner.visitId) return this.limiter.take(limits.photosOfPerson, owner.id);
    await this.limiter.take(limits.photosOfVisit, owner.visitId);
    await this.limiter.take(limits.photosOfDemoNetwork, network);
  }
}
