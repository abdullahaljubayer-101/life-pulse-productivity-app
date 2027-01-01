import { Inject, Injectable } from "@nestjs/common";
import { mostBlocked, type Blocked } from "@life-pulse/shared";
import { AppError } from "../common/errors/app-error.ts";
import { notHere } from "../common/request/id.pipe.ts";
import { Limiter } from "../limits/limiter.ts";
import { limits } from "../limits/limits.ts";
import type { Database } from "../ports/database.ts";
import { DATABASE } from "../ports/tokens.ts";

/** Whom a person does not want to read. The apps hide them, and the API leaves them out of the number of new messages. */
@Injectable()
export class BlocksService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly limiter: Limiter,
  ) {}

  /** Nobody can learn from it which ids exist, because people from other groups get the same answer as invented ones. */
  async block(userId: string, otherId: string): Promise<Blocked[]> {
    await this.limiter.take(limits.changes, userId);
    const { blocks } = this.database.repositories;
    const blocked = await blocks.list(userId);
    if (blocked.some(({ id }) => id === otherId)) return blocked;
    if (otherId === userId || !(await blocks.hasMet(userId, otherId))) throw notHere("person");
    if (blocked.length >= mostBlocked) throw new AppError("too_many_requests", `You can block ${mostBlocked} people.`);
    await blocks.add(userId, otherId, new Date());
    return blocks.list(userId);
  }

  async takeBack(userId: string, otherId: string): Promise<Blocked[]> {
    await this.limiter.take(limits.changes, userId);
    const { blocks } = this.database.repositories;
    await blocks.remove(userId, otherId);
    return blocks.list(userId);
  }
}
