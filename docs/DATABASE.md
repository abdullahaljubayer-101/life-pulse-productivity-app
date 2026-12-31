# Database

All tables are in the Postgres schema `life_pulse` and belong to the role `life_pulse_app`. Nothing touches another schema. The one exception, from phase 7, is a policy on `realtime.messages`, in its own SQL file.

The role and the schema are made once by hand with [setup.sql](../backend/database/setup.sql), because the role of the app may not make a schema itself. It can also not look into the tables of my other apps, and a test with a real Postgres server proves that.

## Rules for every table

- Ids are UUIDs made by the app or the API, so the phone can make a row without internet.
- Times are `timestamptz` in UTC. A day, like the day of a habit, is a `date` in the time zone of the person. The default is Asia/Dhaka.
- Money is a `bigint` in the smallest unit (poisha), next to its currency. Never a float.
- Each row belongs to a person or a group. Every query takes the signed-in person, and a contract test tries each method with a stranger.
- Rows that sync have `field_times` (when each field was changed), `version` and `deleted_at`.

## Tables

This is the plan. Each table is made by a migration in the phase that needs it, so no empty table waits for its feature. These exist today: `users`, `sessions`, `email_codes`, `visits`, `files`, `file_removals`, `rate_limits`, `task_runs`, `categories`, `projects`, `todos`, `todo_steps`, `habits`, `habit_days`, `money_entries` and `budgets`. Migrations are in [backend/src/adapters/postgres/migrations](../backend/src/adapters/postgres/migrations).

| Table | Main columns |
|---|---|
| **People** | |
| `users` | id, kind (`real`, `demo`, and from phase 7 `guest`, `sample`), auth_subject, visit_id, email, name, photo_file_id, time_zone, currency, theme, created_at |
| `sessions` | token_hash, user_id, client (`web`, `phone`), created_at, last_used_at, expires_at |
| `email_codes` | id, purpose (`sign-up`, `reset`), email, name, code_hash, tries, expires_at, used_at |
| `visits` | id, created_at, ends_at |
| **Daily life** | |
| `categories` | id, owner_id, kind (`todo`, `spending`, `income`), name, created_at |
| `projects` | id, owner_id, group_id (from phase 7), name, deadline, finished_at, created_at, is_sample, changed_at |
| `todos` | id, owner_id, project_id, category_id, title, notes, due_day, due_time, priority, repeat_rule, reminder_minutes, completed_at, created_at, is_sample, changed_at, follows_id, and from phase 7 group_id, assignee_id, completed_by |
| `todo_steps` | id, todo_id, position, title, is_done |
| `habits` | id, owner_id, name, goal, unit, reminder_time, round, stopped_at, created_at, is_sample, changed_at |
| `habit_days` | habit_id, day, count, goal, round, tap_ids |
| `money_entries` | id, owner_id, kind (`spending`, `income`), amount, currency, category_id, note, day, time, created_at, is_sample, changed_at |
| `budgets` | owner_id, currency, month, amount, is_sample |
| **Groups** | |
| `groups` | id, name, owner_id, visit_id, channel_key, last_message_number |
| `group_members` | group_id, user_id, role (`owner`, `member`), joined_at, last_read_number, last_seen_at, is_muted |
| `group_invites` | id, group_id, code, created_by, expires_at, uses_left |
| `messages` | id, group_id, number, author_id, kind (`text`, `photo`, `todo`, `notice`), text, file_id, todo_id, reply_to_id, created_at, edited_at, deleted_at |
| `reactions` | message_id, user_id, emoji |
| `calls` | id, group_id, started_by, room, started_at, ends_at, ended_at |
| `call_people` | call_id, user_id, joined_at, left_at, reserved_minutes |
| **Files, notifications, payments** | |
| `files` | id, owner_id, group_id (from phase 7), storage_key, type, size, width, height, created_at |
| `file_removals` | storage_key, remove_after |
| `notifications` | id, user_id, kind, data, created_at, read_at |
| `push_targets` | id, user_id, kind (`expo`, `web`), address, keys, last_used_at |
| `notification_choices` | user_id, messages, calls, assignments, reminders |
| `payments` | id, user_id, gateway, gateway_reference, amount, currency, status, created_at, checked_at |
| `passes` | id, user_id, payment_id, starts_at, ends_at |
| **Behind the scenes** | |
| `sync_changes` | change_id, user_id, applied_at |
| `sync_counters` | owner, version |
| `rate_limits` | bucket, window_start, hits, expires_at |
| `usage_counters` | bucket, day, count |
| `task_runs` | task, run_key, started_at, finished_at |

- `todos.completed_at` is the only sign that a to-do is done. Progress, streaks, "money left" and all numbers on Home are worked out from the rows and never stored, so none can be wrong.
- A due day and a due time have no time zone. Friday at 5 pm stays Friday at 5 pm when somebody travels.
- `todos.follows_id` is the to-do before, in a row that repeats. It is unique, so a to-do that is ticked off twice at the same moment comes again only once.
- A habit that is ticked off once a day has the goal 1. Each day keeps the goal that it had, so a new goal changes nothing that is over.
- `habits.round` goes up when a stopped habit starts again, and each day has the round in which it was made. The streak counts only days of the newest round, so a day from before the stop never joins it.
- `habit_days.tap_ids` has the random numbers of the last taps, so a tap that arrives twice counts once.
- `budgets` has a row only for a month in which the budget changed. It counts until the next row. A row without an amount means: no budget from here on.
- `is_sample` and `changed_at` answer how many samples there are and how many of them were changed.
- Unique keys do the work where two requests can arrive together: `(habit_id, day)`, `(owner_id, currency, month)`, `(group_id, number)`, `(gateway, gateway_reference)`, `payment_id` in `passes`, and `change_id`.
- `sync_counters` goes up inside the transaction that changes a row. So the phone never misses a change that was saved late.
- A project is private, or it belongs to a group. Then the members of the group are the members of the project.

## Deleting

A deleted account takes everything with it. In groups with other people, its messages stay as "Deleted message" without a name, and the oldest member becomes the owner. The keys of its photos go on the list `file_removals` in the same statement, and are then removed from the storage. What fails is tried again by the nightly job. A new photo is on this list too until its row is saved, so an upload that stops in the middle leaves nothing behind. Sync rows with `deleted_at` are removed after 60 days.

## How much fits

The free database has 500 MB for all my apps together. Life Pulse may use about 150 MB: 300 demo visits with 200 KB each are 60 MB, and the other 90 MB are for real accounts.
