# Architecture

One repository, one Vercel project, and one phone app. The web app and the phone app talk only to my API. The API is the only part that knows a secret, a database or another company.

```
Web app (React)          Phone app (Expo)
      |  same address          |
      +-----------+------------+
                  v
          API (NestJS, /api)
                  |
   Postgres | Login | Files | Email | Realtime | Calls | Payments | Push
```

There are two exceptions, because sound, video and live messages cannot go through a serverless API. Both apps connect directly to Supabase Realtime and to LiveKit, but only with a short-lived pass that the API made for one group.

## Folders

```
vercel.json          the two services and who gets which address
package.json         npm workspaces, and the scripts that run everything
shared/              Zod schemas, types, colours, sizes and pure rules (repeating, streaks, money, conflicts)
backend/src/
  main.ts            starts the app
  app.module.ts      puts the modules together
  common/            guards, the validation pipe, the exception filter, the number of a request
  config/            reads and checks the settings
  <feature>/         one folder for each module, see below
  ports/             the interfaces to the outside
  adapters/          memory/ for tests and for a computer without settings, and one folder for each company
  infrastructure/    picks one adapter for each interface
backend/database/    SQL that the person who deploys runs by hand
backend/scripts/     brings the tables up to date
backend/tests/       contract, service and API tests
web/src/             app/ (pages), features/, components/, api/
mobile/src/          app/ (screens), features/, components/, api/, and features/offline/ (the plans on the phone)
mobile/tests/        tests for the emulator and the simulator (Maestro), and unit/ (Jest)
e2e/                 tests in Chrome and Safari (Playwright)
docs/
```

Lint rules keep the borders: a service never imports from `adapters/`, `shared/` imports only Zod, and in the phone app only one file may import LiveKit.

## NestJS modules

[NESTJS.md](NESTJS.md) explains the parts of NestJS. The modules for groups, calls, notifications and payments come with their phases.

| Module | What it does |
|---|---|
| `AuthModule` | sign-up, codes, sign-in, passwords |
| `SessionsModule` | makes and reads sessions, in a cookie or as a bearer token. Its guards run for every route |
| `ProfileModule` | who is logged in, profile, photo, settings, export, delete account |
| `DemoModule` | visits, sample data, ready-made answers |
| `TasksModule` | the nightly cleanup |
| `EmailsModule` | what the emails say, and how they look |
| `LimitsModule` | counts how often something happens |
| `TodosModule`, `ProjectsModule`, `CategoriesModule`, `HabitsModule`, `MoneyModule` | one module for each part of life |
| `SamplesModule` | the sample data of the demo and of new accounts, and removing it |
| `OverviewModule` | calendar, search and the numbers of Home. It only reads |
| `SyncModule` | takes changes from the phone and gives back what is new |
| `GroupsModule`, `ChatModule`, `CallsModule` | groups and invites, messages and passes for the channel, calls and their limits |
| `FilesModule` | checks and stores photos, makes short-lived links |
| `NotificationsModule` | the bell, push targets, reminders for the web |
| `PaymentsModule`, `ProModule` | checkout and proof of payment, the pass, PDF reports, themes |
| `HealthModule` | `/api/health` |
| `InfrastructureModule` | picks one adapter for each interface. The only place that knows company names |
| `ConfigModule` | reads the settings once at the start. When one is missing or wrong, the API does not start, and the log names it |

Each module has a thin controller, a service with the rules, and gets everything else injected. What every request goes through, in this order:

1. **Guards:** `AppVersionGuard`, `RateLimitGuard`, `OwnSiteGuard` (web only, against other sites) and `SessionGuard` (who is it). `GroupRoleGuard` (member or owner) comes in phase 7.
2. **Pipe:** NestJS 12 has a `StandardSchemaValidationPipe` that takes Zod schemas directly. So one schema in `shared/` checks the input, types both apps and writes the Swagger page. No extra package is needed.
3. **Service**, which checks again that the row belongs to this person.
4. **Exception filter:** one format for all errors, never with a stack trace or a database message.

```json
{ "error": { "code": "not_found", "message": "This address does not exist.", "fields": {}, "requestId": "..." } }
```

The code is for the app, the message is for the person, and the number leads to the line in the log.

A private thing of somebody else gives 404 and not 403, so nobody can find out which ids exist.

## Interfaces

Shown short. The full ones are in [backend/src/ports](../backend/src/ports). Each one has a token for injection, an in-memory adapter and a contract test. The adapter of the company comes with the phase that needs it, and has to pass the same contract test. Today these are Postgres, Supabase Auth, Supabase Storage, Supabase Realtime and Gmail.

```ts
interface Database            { kind; repositories; transaction(work); check(); close() }
interface AuthProvider        { check(); findLogin(email); createLogin(email, password); checkPassword(email, password); setPassword(subject, password) }
interface FileStorage         { put(key, bytes, type); read(key); temporaryLink(key, seconds); remove(keys) }
interface EmailSender         { check(); send({ to, subject, html, text }) }
interface RealtimeBroadcaster { address; createPass(personId, channels, seconds); send(channel, event, data) }
interface CallProvider        { openRoom(name, maxPeople); createPass(room, person, rights, seconds); closeRoom(name); readWebhook(body, signature) }
interface PaymentGateway      { start(order); check(reference): { status, amount, currency, orderId } }
interface PushSender          { send(targets, message): which targets are gone }
interface Timer               { runAt(time, task) }
interface BackgroundTasks     { run(name, work); finish() }
```

`Timer` is new. Ending a call after 15 minutes and web reminders both need something that happens later, and a serverless API cannot wait. See "Things that happen later".

**In-memory adapters never run on the live site.** There, an interface without its company answers "not set up yet" to every call. Otherwise people could sign up at a login service that forgets everything.

## Sign-in on the phone and on the web

Supabase Auth only proves who somebody is. My API makes its own session, as in my project CompileX. The login list is shared with my other apps, so "sign out everywhere" at Supabase would sign people out there too, and demo visitors have no login at all.

| | Web | Phone |
|---|---|---|
| What is kept | one random token | one random token |
| Where | cookie: `HttpOnly`, `Secure`, `SameSite=Lax`, name starts with `__Host-` | Expo SecureStore |
| How it is sent | by the browser | `Authorization: Bearer` |
| Protection against other sites | check of `Sec-Fetch-Site` or `Origin`, and a header that a form cannot send | not needed, there is no cookie |

- The database has only the hash of the token. A session ends after 30 quiet days.
- "Sign out of all devices" deletes the rows, and works at once.
- An iPhone keeps the secure store when somebody deletes the app. So the first start after an installation empties it.
- A cookie is never accepted from the phone, and a bearer token never from a browser. So a stolen token of one kind does not open the other door.

**Two people in one browser**

A visitor can open the invite link of the demo in a second tab and chat with the first one. All tabs share their cookies, so with one cookie the guest would throw Nadia out. That is why there are two:

| Cookie | Who | Pages |
|---|---|---|
| `__Host-session` | the main person: a real account or Nadia of the demo | all pages, except the ones below |
| `__Host-guest` | the guest of a demo visit | only pages under `/guest/` |

1. `/join/<code>` shows the name of the group. If the group belongs to a demo visit, "Join" makes a guest, sets the guest cookie and opens `/guest/groups/<id>`. The main cookie is not touched. A real group is joined by the main person as usual.
2. Pages under `/guest/` send the header `X-Session: guest` with each request. It only says which of the two cookies `SessionGuard` has to read. It holds no secret and gives no right: without the cookie, the answer is 401.
3. Both cookies are `HttpOnly`, and both have the same checks against other sites.
4. Signing out in one tab ends only that session.
5. The guest sees the same pages as everybody, but only the ones of a group, and without a menu. Going from one person to the other loads the app again, so nothing of the one is left for the other.

A browser has room for one guest. The same link opens the same guest again, and a link of another visit takes its place. A third person needs a private window or another device.

**Sign-up**

1. Email and name. The answer is always the same, also when the address is known. Nothing is created yet.
2. The API makes a 6-digit code, keeps only its hash, and sends its own email. 10 minutes, 5 tries, one use. The code works only together with an id that the device got, so nobody else can try to guess it.
3. After the right code: a new person chooses a password, and only now the login is created, already confirmed. A person who has a login from another app of mine is signed in, gets a Life Pulse profile, and the password stays as it is.

The limits, and how a stranger is kept from locking somebody out, are in [SECURITY.md](SECURITY.md).

**Forgot password** uses the same codes. A new password counts for all my apps, because the login is shared, and the page says so. **Delete my account** removes everything in Life Pulse and keeps the shared login, and the page says that too.

## Live chat: how a client gets into one channel only

A message always goes to the API first. It checks, saves and only then broadcasts.

1. The app asks `POST /api/groups/:id/channel`. `GroupRoleGuard` checks that the person is a member now.
2. The API answers with the name of the channel, `life-pulse:<group>:<key>`, and a pass for 10 minutes. The pass is a signed token that lists exactly the channels of this group.
3. The app joins the private channel. Supabase asks the row-level security policies on `realtime.messages`. They only compare the name of the channel with the list in the pass, and only for names that start with `life-pulse:`. So they need no table and cannot touch another app.
4. The app asks for a new pass before the old one ends. The API checks the membership again. Without a new one, the channel ends with the pass.

Members may only listen on this channel. Everything that is sent goes through the API, "is typing" too. So nobody can fake a message, not even a member, and every sent message is counted.

**Who is online:** while a chat is on the screen, the app tells the API once a minute, and the answer says who else was there in the last two minutes. This needs no live message.

**When the free messages of the day are used up**, the chat goes on more slowly. Messages are saved as always, and the open chat asks for new ones every 15 seconds. The limits are in [DEMO.md](DEMO.md).

**When somebody leaves or is removed**

Supabase checks a pass only when somebody joins, so an open connection would go on until the pass ends. That is why the name of the channel has a key:

1. One transaction removes the member and gives the group a new key.
2. The API sends "this channel has moved" on the old channel, without any content.
3. Everybody asks for the new channel. Members get it, the removed person gets 404.
4. Nothing is ever sent on the old channel again. So the removed person hears nothing from the first second, and all API calls are refused too.

**After a lost connection** the app asks for everything that has changed after the last change it knows. Changes are counted inside each group, so a gap is easy to see. A live message is only used when it is the very next one. Otherwise the app asks the API what is missing.

**One chat for both apps:** `ChatRoom` in [shared/src/chat-room.ts](../shared/src/chat-room.ts) puts together what the API answers, what comes live and what still waits to be sent. The web app and the phone app only draw it. Its tests run against the real API, with connections that lose messages.

**Who may listen: two rules in the shared project.** They are in [realtime.sql](../backend/database/realtime.sql), and both are only about names that start with `life-pulse:`. The first one lets a person listen on the channels that stand in the pass. The second one keeps these channels closed when another app of mine gets a wide rule later.

**What the tests with a real Realtime server show**

- A wrong, old or invented pass, the public key alone and a login of another app are refused. Nobody can send, also not a member.
- The project setting "Allow public access" can stay as it is. A public channel with the same name is another channel and hears nothing.
- The rules can be set again without a change, and the changes of a table still reach another app on its normal channel.
- The pass has the role `anon` and an extra list of channels. So whoever copies it can do no more in the shared project than with the public key. It is signed with the old shared secret of the project, which only the API has.
- After a quiet time, the first ones who join are refused for some seconds, because Realtime first makes its tables for the day. The apps try again by themselves, and load the messages from the API meanwhile.

**Without the two keys for live messages**, the chat works too. It then asks for new messages every 15 seconds.

## Things that happen later

| What | How |
|---|---|
| Reminders on the phone | made on the phone itself, so they need no server |
| Web reminders, end of a call | **Vercel Queues**: a message that is delivered after a delay of up to 7 days. 1 million operations a month are free |
| Calls to `/api/health`, four a day | Vercel Cron Jobs in `vercel.json`. Each one may run once a day on the free plan, so there are four |
| Nightly cleanup | Vercel Cron Jobs too: `/api/tasks/nightly`, once between midnight and 1 am in Dhaka. Vercel sends `CRON_SECRET` with it, and without the right one the API refuses |

I took Cron Jobs for the cleanup and not Vercel Schedules, because once a day is enough and Schedules are still in beta. Vercel calls Cron Jobs the older way and says that they keep working. Changing later means one line in `vercel.json`.

Vercel can start a job twice or miss one. The cleanup only removes what is over already, so both do no harm. `task_runs` remembers that a day is done.

Queues are better than a timer every 15 minutes: a reminder comes at its minute, and nothing runs when there is nothing to do. The nightly job puts the reminders of the next two days into the queue. The message holds only an id. When it arrives, the API looks at the row again, so a reminder that was changed or already sent does nothing.

Queues are in beta, and I have not tried them with NestJS on Vercel yet. If they do not work, a schedule every 15 minutes does the same job, only less exactly.

## Calls

- `POST /api/groups/:id/calls` opens a room for at most 6 people, and gives a pass only to members of the group. The pass is good for joining within 5 minutes.
- After 15 minutes the API closes the room. The clock starts when the room opens, and the page shows the minutes that are left.
- Minutes are reserved when somebody joins and given back when they leave. LiveKit tells the API about both with a signed webhook. So the limits in [DEMO.md](DEMO.md) cannot be passed by opening many calls at once.
- Video has at most 360p. One reason is the data: 5,000 minutes are free, but only 50 GB, and full HD would use that up long before the minutes.

## Quick changes: a tick, the theme, the currency

These show at once and are saved behind the scenes. Both apps do it in the same way, in `api/quick-changes.ts`:

1. The app keeps only what the API has said. A change that is on its way is put on top when the page is drawn, and never into what was loaded. So a late answer cannot take back a newer change.
2. Changes of the same thing are sent one after the other, so the last tap is the last one saved. Different things do not wait for each other. A tap on a counted habit says "one more" and not "now six", so taps on two devices add up.
3. When one fails, only this one goes away again, with a message.
4. When the last one is back, the app asks the API once for the newest state.

The API changes only the fields that a request names, inside one transaction that holds the row. So two devices that change different things both keep theirs.

## Days, repeating and reminders

The rules are in `shared/`, so the API and both apps count in the same way: `days.ts`, `repeating.ts` and `reminders.ts`.

- A due day is a day on the calendar, and "today" is worked out in the time zone of the person.
- Finishing a to-do that repeats makes the next one, with open steps. It is always in the future, and missed days are left out.
- The rule keeps the chosen date. So the 31st becomes 28 February and then 31 March again.
- The phone plans the next 50 reminders itself, for to-dos and habits together and the earliest first, up to 30 days ahead. It compares them after each change, each tick and each time it is opened. When a session ends, also from another device, they are cancelled. In a demo, none comes after its end.

## Streaks and money

Also in `shared/`, in `habit-rules.ts` and `money-rules.ts`. Nothing of it is stored.

- A streak is the number of days in a row that reached their goal. Today does not break it until the day is over. A person can still correct today and the 7 days before.
- The API sends the newest days of a habit, and what was before them as one number. So a long history does not make the answer long.
- Amounts are whole numbers in the smallest unit from the database to the screen, so nothing is ever rounded.
- Each entry and each budget has its currency. A sum always asks for one currency, and nothing is converted.
- Money left is the budget minus the spending. Income stands next to it. Above the budget, both apps say how much is over it.

## Offline on the phone

To-dos, projects, habits, money, categories, the calendar, the search and Home work without internet. They are kept in one SQLite file on the phone. Logging in, the profile, the settings, the export, the sample data and deleting the account need the internet, and say so.

**How a page gets its data.** The phone keeps what the API has said last, and a waiting list of its own changes. A page shows the first with the second on top. The rules and the sums for that are in `shared/src/offline`, so the API and the phone use the same ones. Hundreds of random changes on two phones are played in the tests, and after each round every page of the phone is the same as the answer of the API.

**How a change goes to the API.**

1. A tap is checked with the same rules as on the server, written on the waiting list in the file, and shown. The list is on the disk before the page changes, so it is still there when the phone stops at that moment.
2. The list goes to `POST /sync`: a moment after a change, when the app opens, when the internet is back, and every minute while the app is open. Up to 100 changes and 90 KB go in one request. A request has one minute, because the API can have to start first.
3. The answer says what became of each change, and brings everything that is new, also from the website. All of it is written in one step. If the phone stops in the middle, it is as if the answer never came, and the same changes are sent again.
4. Each change has a random number that the API remembers for 70 days. So a change that is sent twice counts once. A change that is older than 60 days and was never sent is refused.

**When two devices change the same thing.**

- Changes of **different parts** are both kept. If I rename a to-do on the phone and somebody changes its date on the web, it has the new name and the new date. A form that sends a part with its old value has not changed it.
- For **the same part**, the newest change wins. The clock of the phone is compared with the one of the server each time, so a wrong clock does no harm.
- **Deleting wins.** What was deleted in one place does not come back from another one.
- **Counting adds up.** One glass on the phone and one on the web are two glasses.

**Chats without internet.** The newest 50 messages of each group are in the same file, so they can be read. A text that somebody writes is in the file before it is on the screen, and it is sent in its order as soon as there is internet, whatever page is open by then. It has its number from the start, so it is there once, also when the answer got lost. Photos, reactions, changes and deleting need the internet, and say so. What was read without internet is told later.

**When the API says no**, for example because of a limit, the change is not tried again by itself. It goes to the page "Not saved", together with all later changes that need it, like the ticks of a habit that could not be added. Everything else goes on.

**One file, one person.** The file knows whose it is.

| What happens | What the phone does |
|---|---|
| Somebody logs out | It sends the last changes. If that does not work, it says how many would be lost, and asks. Then the file is deleted. Without internet, the old key stays in the safe place of the phone for one last request: to end the login on the server |
| The login ends by itself | Everything is removed apart from the changes that were not sent. The login page says how many there are, and nothing else |
| The same person logs in again | They are sent |
| Somebody else logs in or opens the demo | The app first asks before it deletes them |
| A demo ends, or a visitor leaves it | Everything is deleted, also without internet and also what was not sent |
| An iPhone backup comes to another iPhone | The file is there and the login is not, so it is the same as for a login that has ended. What was sent before does not count twice |

The file is a normal one. The phone protects it with its lock, like the data of other apps. It is not in the backups of Android. On an iPhone it is, because no package of Expo can take a single file out.

A repeating to-do that was finished in two places makes one next to-do, not two. No question pops up when a change from the phone has lost: the item shows the newer value.

**What the person sees.** Above the bar at the bottom there is one line, only when something is not as it should be: why nothing is sent ("No internet.", "The server cannot be reached."), how many changes wait, and how many could not be saved. A tap on the last one opens the page "Not saved". It says what each change was, why the API refused it, and how many later changes belong to it. "Try again" sends them all in their order, and "Delete" first says how many go. A change that is older than 60 days can only be deleted.

## The app and the API can have different versions

The phone app sends `X-App-Version`. When a version is too old, the API answers with code 426 and `update_required`, and the phone app says so in its bar and keeps what waits. A page with a button to `/get` comes together with `/get` in phase 11. Fields are only added to answers. A field is removed only after the oldest allowed version does not need it any more.
