import type { CategoryKind, Currency, EntryKind, FieldTimes, NoticeKind, Priority, ReactionEmoji, RepeatRule, Theme } from "@life-pulse/shared";
import type { ColumnType, Generated } from "kysely";

/** The Postgres schema that holds every table of this app. My other apps have their own, and nothing here touches them. */
export const schemaName = "life_pulse";

export interface Tables {
  visits: VisitTable;
  owners: OwnerTable;
  users: UserTable;
  sessions: SessionTable;
  email_codes: EmailCodeTable;
  groups: GroupTable;
  group_members: GroupMemberTable;
  group_removals: GroupRemovalTable;
  group_invites: GroupInviteTable;
  messages: MessageTable;
  reactions: ReactionTable;
  blocks: BlockTable;
  reports: ReportTable;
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
  sync_counters: SyncCounterTable;
  sync_deletions: SyncDeletionTable;
  sync_changes: SyncChangeTable;
}

interface VisitTable {
  id: string;
  created_at: Date;
  ends_at: Date;
}

/** People and groups, so both can own something. The database writes and removes the rows by itself. */
interface OwnerTable {
  id: string;
}

export interface GroupTable {
  id: string;
  name: string;
  visit_id: string | null;
  is_sample: boolean;
  channel_key: string;
  created_at: Date;
  message_number: Generated<number>;
  message_change: Generated<number>;
}

export interface GroupMemberTable {
  group_id: string;
  user_id: string;
  role: "owner" | "member";
  joined_at: Date;
  read_number: Generated<number>;
  last_seen_at: Generated<Date | null>;
}

interface GroupRemovalTable {
  group_id: string;
  user_id: string;
  removed_at: Date;
}

export interface GroupInviteTable {
  group_id: string;
  code: string;
  expires_at: Date;
}

export interface MessageTable {
  id: string;
  group_id: string;
  number: number;
  change: number;
  author_id: string | null;
  kind: "text" | "todo" | "notice";
  text: string;
  file_id: string | null;
  todo_id: string | null;
  reply_to_id: string | null;
  notice: NoticeKind | null;
  person_id: string | null;
  created_at: Date;
  edited_at: Date | null;
  deleted_at: Date | null;
}

interface ReactionTable {
  message_id: string;
  user_id: string;
  emoji: ReactionEmoji;
  created_at: Generated<Date>;
}

/** Whom somebody does not want to see in any chat. */
interface BlockTable {
  user_id: string;
  blocked_id: string;
  created_at: Date;
}

interface ReportTable {
  user_id: string;
  message_id: string;
  created_at: Date;
}

export interface UserTable {
  id: string;
  kind: "real" | "demo" | "guest" | "sample";
  auth_subject: string | null;
  visit_id: string | null;
  email: string;
  name: string;
  photo_file_id: string | null;
  time_zone: string;
  currency: Currency;
  theme: Theme;
  created_at: Date;
  locked_at: Generated<Date | null>;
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

/** Comes as text, because it can be bigger than a number of JavaScript. */
type BigintColumn<Empty = never> = ColumnType<string | Empty, number | Empty, number | Empty>;
/** The database writes it by itself, see the migration. */
type VersionColumn = ColumnType<string, undefined, never>;
/** Written as JSON text. */
type FieldTimesColumn = ColumnType<FieldTimes, string | undefined, string>;

export interface CategoryTable {
  id: string;
  owner_id: string;
  kind: CategoryKind;
  name: string;
  created_at: Date;
  field_times: FieldTimesColumn;
  version: VersionColumn;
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
  field_times: FieldTimesColumn;
  version: VersionColumn;
  shared_by: string | null;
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
  field_times: FieldTimesColumn;
  version: VersionColumn;
  added_by: string | null;
  assignee_id: string | null;
  completed_by: string | null;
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
  field_times: FieldTimesColumn;
  version: VersionColumn;
}

export interface HabitDayTable {
  habit_id: string;
  day: string;
  count: number;
  goal: number;
  round: number;
  tap_ids: string[];
  ticked_at: Date | null;
  version: VersionColumn;
}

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
  field_times: FieldTimesColumn;
  version: VersionColumn;
}

export interface BudgetTable {
  owner_id: string;
  currency: Currency;
  month: string;
  amount: BigintColumn<null>;
  is_sample: boolean;
  changed_at: Date | null;
  version: VersionColumn;
}

interface SyncCounterTable {
  owner_id: string;
  version: BigintColumn;
  changed_in: string;
  pruned_version: BigintColumn;
}

interface SyncDeletionTable {
  owner_id: string;
  kind: string;
  row_key: string;
  version: BigintColumn;
  deleted_at: Date;
}

interface SyncChangeTable {
  user_id: string;
  change_id: string;
  applied_at: Date;
}
