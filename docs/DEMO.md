# Demo

One tap on "Try the demo" opens a filled app, on the phone and on the web. No account, no email.

## Each visitor gets a private copy

1. `POST /api/demo` makes a visit, a person called Nadia, and her data: to-dos, projects, 3 habits with a history, money for two months, and 2 groups. That is about 250 small rows, which I estimate at 100 to 200 KB.
2. Every row belongs to Nadia or to a group of this visit. So the normal rule "only your own things" also keeps visitors apart. No extra filter is needed.
3. The sample members (Rafi, Tisha, Imran and others) are fixed rows for all visits. They cannot sign in, and nobody can change them.
4. The dates are set when the visit starts, so "today" always has something in it.
5. Coming back on the same day in the same browser or app opens the same visit.

**Real accounts** start with the same kind of data, marked with "Sample", and one tap removes all of it.

## Chat and calls

- Sample members answer with ready-made messages after a few seconds. The page says: "Demo chat: sample members send ready-made replies".
- The browser asks for the next answer, so no server has to wait. The API decides what is said.
- **With a friend, for real:** each demo group has an invite link. Whoever opens it becomes a guest of this visit and can chat and call. The guest sees only this group, and the link stops with the visit.
- In a call with sample members, their tiles show that they are samples. A second tab or a friend makes it a real call.

## Limits

All limits are counted in the database. The page says in one line why something is limited, and when it works again.

| What | One visit | One network (IP) | The whole app |
|---|---|---|---|
| New visits | | 30 a day | 100 open at once, 300 a day |
| Messages | 200 | 600 a day | 5,000 a day |
| Photos | 10, up to 3 MB each | 30 a day | 300 MB together, for the demo and real accounts |
| Calls | 45 participant minutes | 120 a day | 150 a day, 4,600 a month |
| Test payments | 5 | 20 a day | 200 a day |
| Guests with a link | 5 | | |

A real account has: 500 messages, 30 photos and 90 participant minutes a day.

Supabase counts each message once for sending and once for each person who gets it. 5,000 messages a day in groups of 10 are 1.65 million a month, and 2 million are free. "Is typing" is sent at most every 3 seconds, and the live connection is open only while a chat is on the screen.

One full call (6 people, 15 minutes) uses 90 participant minutes, so the app allows about one full call a day, or 10 calls with one other person for 7 minutes.

At the limit for visits the page says: "The demo is full right now. Please try again in an hour, or make an account."

## Cleanup

- A visit ends 24 hours after its start. From then on it cannot be opened, also when the cleanup did not run.
- Once a night a schedule deletes ended visits with their photos. `task_runs` has one row for each day, so a second run does nothing, and a missed one is made up the next night.
- A test lets real people and visitors use every feature, runs the cleanup twice, and compares every row: nothing of old visits is left, and nothing of real people has changed.

## Where a visitor can try each feature

This list grows with each phase. The browser and phone tests walk through it.

| Feature | Where | Phase |
|---|---|---|
| Start the demo | welcome screen, landing page | 3 |
| Sign-up, codes, password (shown, explained) | Settings | 3 |
| Profile, photo, theme, currency, time zone, export | Settings | 3, 5 |
| To-dos: date, time, priority, category, repeating, steps, reminder | To-dos | 4 |
| Projects: deadline, members, progress | To-dos, Projects | 4 |
| Calendar, search | To-dos, Calendar | 4 |
| Habits: daily, counted, week, streak | To-dos, Habits | 5 |
| Money: income, spending, budget, charts | Money | 5 |
| Home with real numbers | Home | 5 |
| Change things without internet | phone, flight mode | 6 |
| Groups: make, join, invite, roles, remove, leave | Groups | 7 |
| Shared and assigned to-dos | Groups | 7 |
| Chat: text, photo, reply, reaction, edit, delete, typing, online, read marks, to-do cards | Groups, Chat | 7 |
| Audio and video call, mute, camera, screen share | Groups, Call | 8 |
| Reminders and messages as notifications | phone, web | 9 |
| Pro: test payment, history, receipt, PDF report, themes, bigger groups | Pro | 10 |
| "Things to try" list | Home | 11 |
