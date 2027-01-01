import { Inject, Injectable } from "@nestjs/common";
import { roomTexts, type RoomLeft } from "@life-pulse/shared";
import { AppError } from "../common/errors/app-error.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";
import { maxDatabaseSize, maxPhotoStorage } from "./limits.ts";

/** From here on, the apps warn. */
const nearlyFull = 0.9;
/** The sizes change slowly, and each look needs a query over all tables. */
const keepFor = 60_000;

/** How full the free database and the free storage are. */
@Injectable()
export class FreeRoom {
  private known: { at: number; database: number; photos: number } | null = null;

  constructor(@Inject(DATABASE) private readonly database: Database) {}

  async left(): Promise<{ messages: RoomLeft; photos: RoomLeft }> {
    const { database, photos } = await this.look();
    return { messages: leftOf(database, maxDatabaseSize), photos: leftOf(photos, maxPhotoStorage) };
  }

  async requireRoomForMessage(): Promise<void> {
    const { messages } = await this.left();
    if (messages === "none") throw new AppError("unavailable", roomTexts.messages.full);
  }

  private async look() {
    const now = Date.now();
    if (!this.known || now - this.known.at >= keepFor || now < this.known.at) {
      const [database, photos] = [await this.database.size(), await this.database.repositories.files.totalSize()];
      this.known = { at: now, database, photos };
    }
    return this.known;
  }
}

const leftOf = (size: number, max: number): RoomLeft => (size >= max ? "none" : size >= max * nearlyFull ? "little" : "enough");
