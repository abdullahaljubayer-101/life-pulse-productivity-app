import type { BlockRepository } from "./block-repository.ts";
import type { CategoryRepository } from "./category-repository.ts";
import type { EmailCodeRepository } from "./email-code-repository.ts";
import type { FileRepository } from "./file-repository.ts";
import type { GroupRepository } from "./group-repository.ts";
import type { HabitRepository } from "./habit-repository.ts";
import type { MessageRepository } from "./message-repository.ts";
import type { MoneyRepository } from "./money-repository.ts";
import type { ProjectRepository } from "./project-repository.ts";
import type { RateLimitRepository } from "./rate-limit-repository.ts";
import type { SessionRepository } from "./session-repository.ts";
import type { SyncRepository } from "./sync-repository.ts";
import type { TaskRunRepository } from "./task-run-repository.ts";
import type { TodoRepository } from "./todo-repository.ts";
import type { UserRepository } from "./user-repository.ts";
import type { VisitRepository } from "./visit-repository.ts";

/** All repositories, grouped so that a service gets them together and a transaction can hand out its own set. */
export interface Repositories {
  users: UserRepository;
  sessions: SessionRepository;
  emailCodes: EmailCodeRepository;
  visits: VisitRepository;
  groups: GroupRepository;
  messages: MessageRepository;
  blocks: BlockRepository;
  files: FileRepository;
  rateLimits: RateLimitRepository;
  taskRuns: TaskRunRepository;
  categories: CategoryRepository;
  projects: ProjectRepository;
  todos: TodoRepository;
  habits: HabitRepository;
  money: MoneyRepository;
  sync: SyncRepository;
}

export interface Database {
  /** Where the data is. In memory, it is gone after a restart. */
  readonly kind: "postgres" | "memory";

  /** For single steps outside a transaction. */
  readonly repositories: Repositories;

  /**
   * Runs `work` completely or not at all. If it throws, nothing is saved and the error is passed on.
   * Use only the repositories that `work` receives: the others would wait for a connection that this one holds.
   */
  transaction<T>(work: (repositories: Repositories) => Promise<T>): Promise<T>;

  /**
   * The same for everything that changes the things of one person or one group: to-dos, projects, habits, money and
   * categories. Such changes come one after the other, so the phones never miss one.
   */
  change<T>(ownerId: string, work: (repositories: Repositories) => Promise<T>): Promise<T>;

  /** How much room all tables of this app need, in bytes. */
  size(): Promise<number>;

  /** Makes a small real query. Throws when the database cannot answer or its tables are missing. */
  check(): Promise<void>;

  close(): Promise<void>;
}
