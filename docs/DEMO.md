# Demo

One tap on "Try the demo" opens a filled app, on the phone and on the web. No account, no email.

## What a visitor sees today

A private Nadia with her profile, photo, theme, currency, time zone, export, and the emails that a real account gets. She has 25 to-dos, 2 projects, 3 habits with a history, spending and income for half a year with a budget, and two groups with sample people. Each group has a shared project, given to-dos and a chat, and one to-do is given to her. They also fill Home, the calendar and the search. Every date is counted from today, so something is always due today. The money of this month comes on fixed days, like the salary on the 1st and the rent on the 2nd, and only the days that have come are there. So the sum grows during a month, from ৳420 to ৳14,350 of ৳20,000.

## Each visitor gets a private copy

1. `POST /api/demo` makes a visit, a person called Nadia, and her data: to-dos, projects, 3 habits with a history, money for six months, and 2 groups with their chats. That is about 300 small rows, which I estimate at 100 to 200 KB.
2. Every row belongs to Nadia or to a group of this visit. So the normal rule "only your own things" also keeps visitors apart. No extra filter is needed.
3. The sample members (Tisha, Rafi, Imran and Mitu) are fixed rows for all visits. They cannot sign in, and nobody can change them.
4. The dates are set when the visit starts, so "today" always has something in it.
5. Coming back on the same day in the same browser or app opens the same visit.
6. Logging in, signing up or "Leave the demo" ends the visit at once, and its place is free.

**Real accounts** start with the same data, marked with "Sample". In the settings, one tap removes all of it. Before that, the app says how many samples there are, how many of them the person has changed or ticked off, and that these are deleted too. Everything else stays. An account from before stays as it is and has a button to add the samples. It adds only the parts that have no sample: to-dos with projects, habits, money, or groups. A sample group goes with everything that the person has written there, and the app says so before. A project that they have shared there comes back to them. Sample groups take no place of the 20 groups that somebody can have. While samples are in the numbers of money, the page says so and has a link to remove them.

## Chat and calls

- Sample members answer with ready-made messages after a few seconds. The page says: "Sample members send ready-made replies." This is the same in a demo and in the sample groups of a real account.
- The app asks for the next answer, so no server has to wait. The API decides what is said. Each message of a person gets one answer at most, and it counts for the limit of messages. With a guest in the group, the real people talk alone.
- In a real account, a sample group has no invite link.
- **With a friend, for real:** each demo group has an invite link. Whoever opens it writes a name and becomes a guest of this visit. The guest sees only this group: the chat, the people, the photos and the shared projects. A guest can write, and add, change and tick to-dos there. Only members can invite, block, bring projects or change them. It ends when the guest leaves, when the visitor leaves the demo, or with the visit. The phone app says to open such a link in a browser. It also works in a second tab of the same browser, because a guest has an own cookie. Nadia stays signed in in the first tab. [ARCHITECTURE.md](ARCHITECTURE.md) shows how.
- In a call with sample members, their tiles show that they are samples. A second tab or a friend makes it a real call.

## Limits

Approved on 30 and 31 December 2026. All limits are counted in the database. The page says in one line why something is limited, and when it works again.

| What | One visit | One network (IP) | The whole app |
|---|---|---|---|
| New visits | | 100 a day | 300 open at once |
| Messages | 200 | 600 a day | 5,000 a day |
| Live deliveries, see below | 2,000 | 6,000 a day | 40,000 a day |
| New to-dos, projects, habits, money entries and categories | 60 | | |
| Photos | 10, up to 3 MB each | 100 a day | 300 MB together, for the demo and real accounts |
| Calls | 45 participant minutes | 120 a day | 150 a day, 4,600 a month |
| Test payments | 5 | 20 a day | 200 a day |
| Guests with a link, also the ones who have left | 5 | | |

What guests write and add counts for the visit. Ticking something off, counting a habit and adding the samples do not count as new things.

A real account has: 300 new to-dos, projects, habits, money entries and categories, 500 messages, 4,000 live deliveries, 30 photos and 90 participant minutes a day.

**Visits.** A visit is open for 24 hours, so 300 open at once also means about 300 new ones a day. Whoever leaves the demo frees the place at once.

**Networks.** Many phones can share one address of a mobile network. That is why one network may open 100 visits a day, and there is also the limit for the whole app.

**Live deliveries.** Supabase counts each message once for sending and once for each person who gets it. A message in a group of 5 is 6 deliveries, and in a group of 30 it is 31. So the API counts deliveries and not only messages, and this holds for groups of every size:

- It adds 1 plus the number of real people in the group for everything that it sends live: messages, changes, reactions, read marks and "is typing". Sample members have no connection and do not count.
- 40,000 a day are at most 1.24 million a month. 2 million are free, and the rest is for my other apps and for people who have the same chat open on two devices.
- "Is typing" is sent at most every 3 seconds, and stops first, at 80 percent of a limit.
- At the limit, nothing is lost. The chat asks for new messages every 15 seconds, and the page says: "Live messages are off right now. New ones come every 15 seconds."

One full call (6 people, 15 minutes) uses 90 participant minutes, so the app allows about one full call a day, or 10 calls with one other person for 7 minutes.

At the limit for visits the page says: "The demo is full right now. The next place is free at 6:40 pm at the latest. You can also make an account." The time is the end of the oldest open visit. If somebody else takes that place first, the page shows the next time.

## Cleanup

- A visit ends 24 hours after its start. From then on it cannot be opened, also when the cleanup did not run.
- Each new visit first deletes up to 5 ended ones. So ended visits do not pile up during a busy day.
- Once a night a schedule deletes ended visits with their photos. It also removes sessions and codes that are over, and photos that nobody uses any more. `task_runs` has one row for each day, so a second run does nothing, and a missed one is made up the next night.
- A test lets real people and visitors use every feature, runs the cleanup twice, and compares every row: nothing of old visits is left, and nothing of real people has changed.

## Where a visitor can try each feature

This list grows with each phase. The browser and phone tests walk through it.

| Feature | Where | Phase |
|---|---|---|
| Start the demo | welcome screen, landing page | 3 |
| Sign-up, codes, password (shown, explained) | Settings | 3 |
| Profile, photo, theme, currency, time zone, export | Settings | 3, 5 |
| To-dos: date, time, priority, category, repeating, steps, reminder | To-dos | 4 |
| Projects: deadline, to-dos, progress | To-dos, Projects | 4 (members: 7) |
| Calendar | To-dos, Calendar | 4 |
| Search | the magnifying glass on the phone, the side menu on the web | 4 |
| Own categories, removing the sample data | Settings | 4 |
| Habits: daily, counted, week, streak | To-dos, Habits | 5 |
| Money: income, spending, budget, charts | Money | 5 |
| Home with real numbers | Home | 5 |
| Change things without internet | phone, flight mode | 6 |
| Groups: make, join, invite, roles, remove, leave | Groups | 7 |
| Shared and assigned to-dos | Groups | 7 |
| Chat: text, photo, reply, reaction, edit, delete, typing, online, read marks, to-do cards | Groups, Chat | 7 |
| A guest who joins with a link and a name | Groups, Invite people | 7 |
| Report a message, block somebody | Groups, Chat, Settings | 7 |
| Audio and video call, mute, camera, screen share | Groups, Call | 8 |
| Reminders and messages as notifications | phone, web | 9 |
| Pro: test payment, history, receipt, PDF report, themes, bigger groups | Pro | 10 |
| "Things to try" list | Home | 11 |
