# Database

All tables are in the Postgres schema `life_pulse` and belong to the role `life_pulse_app`. Nothing touches another schema. The one exception is two rules on `realtime.messages`, in [their own SQL file](../backend/database/realtime.sql).

The role and the schema are made once by hand with [setup.sql](../backend/database/setup.sql), because the role of the app may not make a schema itself. It can also not look into the tables of my other apps, and a test with a real Postgres server proves that.

## Rules for every table

- Ids are UUIDs made by the app or the API, so the phone can make a row without internet.
- Times are `timestamptz` in UTC. A day, like the day of a habit, is a `date` in the time zone of the person. The default is Asia/Dhaka.
- Money is a `bigint` in the smallest unit (poisha), next to its currency. Never a float.
- Each row belongs to an owner, and an owner is a person or a group. Every query takes the owner, and a contract test tries each method with a stranger.
- Everything that the phone keeps without internet has a `version`. Most of these rows also have `field_times`: when each part was changed last. See [below](#for-the-phone-without-internet).

## Tables

This is the plan. Each table is made by a migration in the phase that needs it, so no empty table waits for its feature. These exist today: `owners`, `users`, `groups`, `group_members`, `group_invites`, `group_removals`, `messages`, `reactions`, `blocks`, `reports`, `sessions`, `email_codes`, `visits`, `files`, `file_removals`, `rate_limits`, `task_runs`, `categories`, `projects`, `todos`, `todo_steps`, `habits`, `habit_days`, `money_entries`, `budgets`, `sync_counters`, `sync_deletions` and `sync_changes`. Migrations are in [backend/src/adapters/postgres/migrations](../backend/src/adapters/postgres/migrations).

| Table | Main columns |
|---|---|
| **People** | |
| `owners` | id. The ids of all people and groups, so that one column `owner_id` can point to both |
| `users` | id, kind (`real`, `demo`, `guest`, `sample`), auth_subject, visit_id, email, name, photo_file_id, time_zone, currency, theme, created_at, locked_at |
| `sessions` | token_hash, user_id, client (`web`, `phone`), created_at, last_used_at, expires_at |
| `email_codes` | id, purpose (`sign-up`, `reset`), email, name, code_hash, tries, expires_at, used_at |
| `visits` | id, created_at, ends_at |
| **Daily life** | |
| `categories` | id, owner_id, kind (`todo`, `spending`, `income`), name, created_at, field_times, version |
| `projects` | id, owner_id, shared_by, name, deadline, finished_at, created_at, is_sample, changed_at, field_times, version |
| `todos` | id, owner_id, project_id, category_id, title, notes, due_day, due_time, priority, repeat_rule, reminder_minutes, completed_at, created_at, is_sample, changed_at, follows_id, added_by, assignee_id, completed_by, field_times, version |
| `todo_steps` | id, todo_id, position, title, is_done |
| `habits` | id, owner_id, name, goal, unit, reminder_time, round, stopped_at, created_at, is_sample, changed_at, field_times, version |
| `habit_days` | habit_id, day, count, goal, round, tap_ids, ticked_at, version |
| `money_entries` | id, owner_id, kind (`spending`, `income`), amount, currency, category_id, note, day, time, created_at, is_sample, changed_at, field_times, version |
| `budgets` | owner_id, currency, month, amount, is_sample, changed_at, version |
| **Groups** | |
| `groups` | id, name, visit_id, is_sample, channel_key, created_at, message_number, message_change |
| `group_members` | group_id, user_id, role (`owner`, `member`), joined_at, read_number, last_seen_at |
| `group_removals` | group_id, user_id, removed_at |
| `group_invites` | group_id, code, expires_at |
| `messages` | id, group_id, number, change, author_id, kind (`text`, `todo`, `notice`), text, file_id, todo_id, reply_to_id, notice, person_id, created_at, edited_at, deleted_at |
| `reactions` | message_id, user_id, emoji, created_at |
| `blocks` | user_id, blocked_id, created_at |
| `reports` | user_id, message_id, created_at |
| `calls` | id, group_id, started_by, room, started_at, ends_at, ended_at |
| `call_people` | call_id, user_id, joined_at, left_at, reserved_minutes |
| **Files, notifications, payments** | |
| `files` | id, owner_id (a person, or the group of a chat photo), storage_key, type, size, width, height, created_at |
| `file_removals` | storage_key, remove_after |
| `notifications` | id, user_id, kind, data, created_at, read_at |
| `push_targets` | id, user_id, kind (`expo`, `web`), address, keys, last_used_at |
| `notification_choices` | user_id, messages, calls, assignments, reminders |
| `payments` | id, user_id, gateway, gateway_reference, amount, currency, status, created_at, checked_at |
| `passes` | id, user_id, payment_id, starts_at, ends_at |
| **Behind the scenes** | |
| `sync_counters` | owner_id, version, changed_in, pruned_version |
| `sync_deletions` | owner_id, kind, row_key, version, deleted_at |
| `sync_changes` | user_id, change_id, applied_at |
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
- Unique keys do the work where two requests can arrive together: `(habit_id, day)`, `(owner_id, currency, month)`, `(group_id, number)`, `(gateway, gateway_reference)`, `payment_id` in `passes`, and `(user_id, change_id)`.
- `messages.number` counts up in its group without a gap, and `messages.change` goes up with each message that is new or looks different: an edit, a reaction, a ticked card. Both are counted in `groups`, and every change of a chat waits for its group. So the numbers come in the order in which others can see the messages, and nobody misses one.
- A project is private, or it belongs to a group. Then its `owner_id` is the group, and so is the one of its to-dos. The members of the group are the members of the project. Sharing a project only changes this column, and so does giving it back to the person in `shared_by`. So everything that counts and sorts the things of a person does the same for a group.
- The database adds and removes the rows of `owners` by itself. So an older version of the API, which does not know them, goes on as before.
- A group has exactly one owner, and a unique index makes sure of it.

## For the phone without internet

The phone asks for everything that is new since its last time.

- `sync_counters` has one number for each person and for each group. A change raises it, and triggers write the new number into `version` of each row that was changed. Because the database does this, nothing is ever missed: not a to-do that only lost its project, and not a change of an older version of the API that is still live. The triggers are only on the tables of this schema. A project that is shared or given back is deleted in one list and new in the other, and a trigger leaves the mark for it.
- Every change of a person's things goes through `database.change`, which takes this counter first. So two changes of one person come one after the other, a smaller number never appears after a bigger one, and two requests never wait for each other forever.
- A change in a group takes the counter of the group, and one that moves something between a person and a group takes both, the group first. When an account is deleted, its name also goes from things in groups, and this cannot keep the order. If Postgres then has to stop one of two requests, nothing of it is saved, and it runs again by itself.
- A row that is deleted leaves a mark in `sync_deletions`. The days of a habit go with their habit and need none. The nightly cleanup removes marks after 60 days and notes in `pruned_version` how far. A phone that knows less than this gets everything again.
- `sync_changes` has the random number of each change that came from a phone, so a change that is sent twice counts once. The API refuses changes that are older than 60 days, and the nightly cleanup removes the numbers after 70. So no change can come again after it was forgotten.
- `field_times` lets the newest change of each part win, when the same thing was changed on the phone and on the website. `habit_days.ticked_at` and `budgets.changed_at` do the same for their only part.

## Deleting

A deleted account takes everything with it. In groups with other people, its messages stay as "Deleted message" without a name, and the oldest member becomes the owner. When the row of a file goes, for whatever reason, the database puts its key on the list `file_removals`, and the file is then removed from the storage. What fails is tried again by the nightly job. This job also keeps only the newest 2,000 messages and 200 photos of each group, and removes invite links that are over. A new photo is on this list too until its row is saved, so an upload that stops in the middle leaves nothing behind.

## How much fits

The free database has 500 MB for all my apps together. Life Pulse may use about 150 MB: 300 demo visits with 200 KB each are 60 MB, and the other 90 MB are for real accounts.
