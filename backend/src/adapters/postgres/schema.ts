import type { CategoryKind, Currency, EntryKind, Priority, RepeatRule, Theme } from "@life-pulse/shared";
import type { ColumnType } from "kysely";

/** The Postgres schema that holds every table of this app. My other apps have their own, and nothing here touches them. */
export const schemaName = "life_pulse";

export interface Tables {
  visits: VisitTable;
  users: UserTable;
  sessions: SessionTable;
  email_codes: EmailCodeTable;
  files: FileTable;
  file_removals: FileRemovalTable;
  rate_limits: RateLimitTable;
  task_runs: TaskRunTable;
  categories: CategoryTable;
  projects: ProjectTable;
  todos: TodoTable;
  todo_steps: TodoStepTable;
  habits: HabitTable;
  habit_days: HabitDayTable;
  money_entries: MoneyEntryTable;
  budgets: BudgetTable;
}

interface VisitTable {
  id: string;
  created_at: Date;
  ends_at: Date;
}

export interface UserTable {
  id: string;
  kind: "real" | "demo";
  auth_subject: string | null;
  visit_id: string | null;
  email: string;
  name: string;
  photo_file_id: string | null;
  time_zone: string;
  currency: Currency;
  theme: Theme;
  created_at: Date;
}

export interface SessionTable {
  token_hash: string;
  user_id: string;
  client: "web" | "phone";
  created_at: Date;
  last_used_at: Date;
  expires_at: Date;
}

export interface EmailCodeTable {
  id: string;
  purpose: "sign-up" | "reset";
  email: string;
  name: string | null;
  code_hash: string;
  tries: number;
  expires_at: Date;
  used_at: Date | null;
}

export interface FileTable {
  id: string;
  owner_id: string;
  storage_key: string;
  type: string;
  size: number;
  width: number;
  height: number;
  created_at: Date;
}

/** Files that have to go from the storage. */
interface FileRemovalTable {
  storage_key: string;
  remove_after: Date;
}

interface RateLimitTable {
  bucket: string;
  window_start: Date;
  hits: number;
  expires_at: Date;
}

interface TaskRunTable {
  task: string;
  run_key: string;
  started_at: Date;
  finished_at: Date | null;
}

export interface CategoryTable {
  id: string;
  owner_id: string;
  kind: CategoryKind;
  name: string;
  created_at: Date;
}

/**
 * Always read them with the functions in `repositories/days.ts`. Without them, a plain date comes as a moment in the time
 * zone of the computer, and can become the day before.
 */
type DayColumn = string | null;

export interface ProjectTable {
  id: string;
  owner_id: string;
  name: string;
  deadline: DayColumn;
  finished_at: Date | null;
  created_at: Date;
  is_sample: boolean;
  changed_at: Date | null;
}

export interface TodoTable {
  id: string;
  owner_id: string;
  project_id: string | null;
  category_id: string | null;
  title: string;
  notes: string;
  due_day: DayColumn;
  due_time: DayColumn;
  priority: Priority;
  /** Written as JSON text. */
  repeat_rule: ColumnType<RepeatRule | null, string | null, string | null>;
  reminder_minutes: number | null;
  completed_at: Date | null;
  created_at: Date;
  is_sample: boolean;
  changed_at: Date | null;
  follows_id: string | null;
}

export interface TodoStepTable {
  id: string;
  todo_id: string;
  position: number;
  title: string;
  is_done: boolean;
}

export interface HabitTable {
  id: string;
  owner_id: string;
  name: string;
  goal: number;
  unit: string;
  reminder_time: DayColumn;
  round: number;
  stopped_at: Date | null;
  created_at: Date;
  is_sample: boolean;
  changed_at: Date | null;
}

export interface HabitDayTable {
  habit_id: string;
  day: string;
  count: number;
  goal: number;
  round: number;
  tap_ids: string[];
}

/** Comes as text, because it can be bigger than a number of JavaScript. */
type BigintColumn<Empty = never> = ColumnType<string | Empty, number | Empty, number | Empty>;

export interface MoneyEntryTable {
  id: string;
  owner_id: string;
  kind: EntryKind;
  amount: BigintColumn;
  currency: Currency;
  category_id: string | null;
  note: string;
  day: string;
  time: DayColumn;
  created_at: Date;
  is_sample: boolean;
  changed_at: Date | null;
}

export interface BudgetTable {
  owner_id: string;
  currency: Currency;
  month: string;
  amount: BigintColumn<null>;
  is_sample: boolean;
}
