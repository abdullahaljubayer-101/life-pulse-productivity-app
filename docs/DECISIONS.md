# Decisions

What I decided and why, by topic.

## Repository

| Decision | Why |
|---|---|
| The old API came in with one merge commit, and the old code was removed in a normal commit after that | The new code has nothing to do with the old one, and no old commit is lost |
| npm workspaces with exact versions. The web app uses the React version of Expo (19.3.0) | Two versions of React in one repo cause errors that are hard to find |
| TypeScript 6.0 and not 7.1 | The lint tools support only versions below 6.1 today, and Expo SDK 58 uses 6.0 too |
| `shared/` has no build step. Vite, Metro and Node.js 24 read its TypeScript directly | Fewer steps, and nobody works with an old build by mistake |
| `overrides` in `package.json` gives newer versions to packages that other packages bring along: `minimatch` and `glob` below the build tools and Jest, `jsdom` below Jest, and `css-select` below `react-native-svg` | `npm audit` warned about the older ones, and their makers have no new version yet that fits Expo SDK 58. All of them belong to tools on my computer and to one part of `react-native-svg` that I never load. All tests pass with the new ones, also with coverage, this part of `react-native-svg` gives the same result as before, and a search in the finished phone app finds nothing of them. An entry can go when the package above it asks for the new version itself |
| One Tailwind plugin in `shared/` gives colours and sizes to both apps | NativeWind 4 needs Tailwind 3, and the web app uses Tailwind 4. Both understand the same plugin, so a colour is written down once |

## API

| Decision | Why |
|---|---|
| NestJS 12 with its own `StandardSchemaValidationPipe` | It takes Zod schemas directly, also for the Swagger page. I need no extra package |
| `api-docs.ts` names the files of the Swagger page one by one | Vercel uploads only files that the code names. Without this, the page would be empty on the live site and fine on my computer. I found it by building the API with the builder of Vercel |
| For development I use `npm run dev`, not `vercel dev` | `vercel dev` runs TypeScript with a tool that leaves out the type information that NestJS needs to inject services. The real build on Vercel does it right |
| `/api/health` tells how long the API is running | The first answer after a start is slow, and this number shows which answers were first ones |
| `main.ts` has no `await` at the top level, and a test checks it | With one, every request to the live API failed after 61 seconds. Vercel loads the whole file first and then waits for the server, so both waited for each other. On a computer it worked |
| The API does not start when a setting is missing or wrong | A wrong setting shows up right after a deployment and not weeks later in one feature. The log names the setting, never its value |
| On the live site, a part without its keys answers "not set up yet" | The in-memory versions would look as if they work, and forget everything |
| Limits count by network, and the database gets only a code of the address | An address is personal. The code cannot be turned back without the secret key |
| The database is called four times a day by Vercel Cron Jobs | The free database sleeps after a week without use. A cron job may run only once a day on the free plan, but there can be many |
| My own sessions, and Supabase Auth only proves who somebody is | My apps share one login list, and demo visitors have no login. One kind of session fits both |
| Something later, like the end of a call, goes through an interface `Timer` | Vercel Queues can do it for free and to the minute, but it is in beta |

## Quick changes

A theme or a tick shows at once and is saved a moment later. Everything like that goes through one file in each app, `src/api/quick-changes.ts`.

| Decision | Why |
|---|---|
| The app keeps what the API has said, and shows the changes that are still on their way on top of it | When one change fails, only this one goes back. Before, an old copy of everything came back |
| Changes of the same thing are sent one after the other | The last tap wins on the server too, also on a slow connection |
| An answer that was asked for before a change is thrown away | It can be older than the change |
| From an answer about the profile, only the changed field is used. The API also reads the row again before it answers | Two answers can arrive in any order |
| One message above the bottom bar says what was not saved | The person can be on another page by then |

## Database

| Decision | Why |
|---|---|
| Each phase makes only the tables that it needs | An empty table without code can be wrong and nobody notices |
| Migrations are files with a number, and run with one command from a computer, not at the start of the API | Several copies of the API start at the same time on Vercel |
| Tests run Postgres inside the test itself (PGlite), and on GitHub also a real server | Nobody needs Docker to run the tests. The real server shows what several connections and the rights of the role do |
| The connection to a remote database needs the certificate of the provider | Without it, the traffic would be encrypted, but nobody checks who answers |

## Accounts and the demo

| Decision | Why |
|---|---|
| Limits count by email, by device and by network, and a device that somebody has used before has its own counter | Many phones share one address, and a stranger must not be able to lock somebody out. See [SECURITY.md](SECURITY.md) |
| Every route is closed until it says `@Public()` | A forgotten line closes a door and does not open one |
| Both apps first ask `GET /session`, which answers "nobody" without an error | Being a visitor is normal. An error for every visitor would hide real ones in the log |
| No change of the email address | It is the login of my other apps too, so it does not belong into this one |
| No list of devices, only "Log out on all devices" | It answers the question that matters, after a lost phone |
| Photos are made square, 512 px, WebP, and lose everything that is written inside the file | A phone writes the place into each photo. Small files also save the free storage |
| A link to a photo lives for 1 minute, and the file says that no cache may keep it | The network of Supabase keeps a copy, and a deleted photo could still be opened with its old link. The answer to a link says "keep this until the link is over", whatever the file says. So the short link is what really helps. The apps ask for a new link when one is over |
| Both apps make a photo smaller before they send it | A Vercel function takes 4.5 MB, and a photo of a phone can be bigger |
| Files that have to go are first on a list | The database and the storage cannot change in one step. Whatever stops in the middle is removed later |
| The nightly cleanup is a Vercel Cron Job | Once a day is enough, and Schedules are still in beta |
| A demo visit is its session, without a mark in the browser | Leaving frees the place at once, and there is nothing more to protect |
| The phone app empties its safe store at the first start after an installation | An iPhone keeps it when an app is deleted |
| The theme is a setting of the person and not of the device | It comes along to the next device. After the log-out, the device decides again |

## To-dos, projects and the calendar

| Decision | Why |
|---|---|
| Repeating: every day, on chosen weekdays, every month, every year, with a last day if somebody wants one | Approved on 31 December 2026, like the next eight. These cover daily life, and everything else would make the form long |
| Finishing a late to-do makes the next one in the future. Missed dates are left out | Nobody wants to tick off five old ones |
| A month that is too short uses its last day, and the next one goes back to the chosen day. 29 February uses 28 February in other years | The rent of the 31st is due in each month |
| When a project is deleted, the app asks each time if its to-dos stay or go. "Stay" is on at first | The safe answer is the one without a tap |
| Home, Work, Health and Study are there at the start. People can add, rename and delete their own | A to-do whose category is deleted stays |
| One tap removes all samples, also changed ones. Before that, the app says how many there are, how many were changed, and that these go too | Everything that a person has added stays |
| Ticking off a sample counts as changing it | It is something that the person did, so the app should say it before it is gone |
| Accounts from before stay as they are, with a button "Add sample data" | Nobody finds invented to-dos between real ones |
| A reminder is off until somebody chooses one: at the time, 10 minutes, 1 hour or 1 day before. Without a time, it comes at 9 am | |
| The phone asks for permission only when there is something to remind of, once after each start | At the first start, nobody knows yet what it is for |
| `USE_EXACT_ALARM` and `SCHEDULE_EXACT_ALARM` on Android | Without them, Android can show a reminder many minutes late. Google Play allows the first one only for calendars and alarms, so this comes up again before a release in a store. The APK does not need Google Play |
| Dates and times on the phone are chosen with our own month and buttons, not with a native package | They look the same on both systems, also in Expo Go, and the time is chosen in steps of 5 minutes |
| A list keeps its order for a moment after a tick | The next to-do would jump under the finger |
| A person can have 5,000 to-dos, 500 open ones, 100 projects and 30 categories | All open ones go to the apps in one answer, and the free database is shared |
| A character that Postgres cannot save (number 0) is refused in the pipe that checks every input | One place, so no schema can forget it |

## Habits, money and Home

Approved on 31 December 2026.

| Decision | Why |
|---|---|
| Each entry and each budget keeps its currency. Nothing is converted, and two currencies are never added together. The app says so before somebody changes the currency | A converted number would be a guess for a day in the past. Going back to the old currency shows its entries again |
| Today does not break a streak until it is over, in the time zone of the person | The evening is still there to do it |
| Today and the 7 days before it can be ticked off | Somebody forgets to tap, but a habit is not written down for a whole month at once |
| A day keeps the goal that it had | Nobody loses a streak because of a higher goal |
| "Stop" hides a habit and keeps its days. After "Start again", the streak begins at 0, and the longest one stays. "Delete" removes everything, after a question | A break is not the end, but it is also not a streak |
| A budget counts from its month on until the next change | Most people have the same one every month |
| Money left is the budget minus the spending. Income does not raise it. Above the budget, the app says "৳500 over budget" | A minus in front of a number is easy to miss |
| Each money sample has a fixed day of the month and is only there when this day has come | Before, all of them were pushed into the days until today, so on the 1st there were 17 on one day. Now a month starts small, like in real life |
| The samples count in the numbers of money while they are there, and the page says so with a link to remove them | A new account shows what the page can do, and nobody takes it for their own money |
| Reminders of habits and to-dos share the 50 that the app plans, the earliest first | An iPhone keeps 64 at most. **With 20 habits that all remind, 50 are enough for about two and a half days.** Whoever does not open the app for longer gets no reminder after that. Each start and each tick fills them up again |
| Home shows the habit with the longest streak right now | It is the one that somebody wants to keep |
| No entries in the future, and none that repeat by themselves | Money left would count something that has not happened |
| At most 20 habits, 5,000 money entries and 30 money categories | The free database is shared |
| The app chooses the id of a new thing, and not the API | On a bad connection, something can be saved and only the answer gets lost. The person taps again, and without this the same spending would be there twice |
| Only a new habit, entry or category counts in the limit of 60 (demo) or 300 new things a day. Ticks, taps and samples do not | Using the app should never run into a limit |

## Design

| Decision | Why |
|---|---|
| The colours that were still open: quiet surface `#211e28`, projects `#b9a7f0` and errors `#ff9a91` in the dark theme, errors `#b3261e` in the light one | They fit the others, and the browser tests check the contrast |
| The Taka sign comes from Hind Siliguri and is built into my copy of Outfit | Outfit has no ৳. As part of the same font it looks the same on every phone and browser, and one text needs no second font |
| Every part that is not built yet has its page, and the page says so | The navigation can be tried now, and no button does nothing |
| A page "Building blocks" shows all components | I can look at each of them in both themes on every device. It goes away before the release |
| Both apps ask the server at the start and say what they wait for | The first answer after a quiet time takes 2 to 3 seconds |

## Web app

| Decision | Why |
|---|---|
| Each page is in a file of its own, and comes when somebody opens it. Only the first page is in the main file | The first visit needed 542 KB of scripts, and now 478 KB (packed for the way: 166 and 148 KB). 445 KB of that are React and the other libraries, and only 29 KB is my own code. A new page makes the first visit no slower |
| The libraries have their own file | They change rarely, so a browser keeps this file when a new version of the app goes live |
| Until the next page is there, the page before stays. After 0.3 seconds a small sign says that it is loading | Nobody sees an empty page, and a quick answer does not flicker |
| When the file of a page is missing, the app loads itself again, at most once a minute | After a new version went live, the files of the old one are gone, and somebody can still have the old one open. Without internet it does not do that, because then only the error page of the browser would come |

## Phone app

| Decision | Why |
|---|---|
| Expo SDK 58 with React Native 0.88 | The newest stable SDK. React Native 0.89 is newer on npm, but this SDK is not made for it |
| The `android` folder is not in the repo | `npx expo prebuild` makes it from `app.config.ts` in each build, so it cannot be out of date |
| Two APKs from the same code: one for phones, one for the emulator | Phones and GitHub machines have different processors. The one for the emulator asks an API on the same machine, so tests need no live site. The file for phones is smaller this way |
| The native parts are compressed inside the APK | The download has 35 MB and not 68 MB. The installed app needs a bit more space. Without it, the file for phones also could not be tested on an emulator |
| Permissions for drawing over other apps and for old storage are removed | Packages ask for them, but the app does not need them. A photo comes from the photo picker of the phone, which shows the app only the chosen one |
| LiveKit is loaded only outside Expo Go, by one file. A lint rule stops other files from importing it | Expo Go does not have its native part, and already loading it stops the app |
| In Expo Go, the app does not ask for a push token and does not listen for one | On Android, both throw an error there. Reminders that the phone makes itself still work |
| In Expo Go on Android, reminders use the general channel and not our own | Expo Go fails when an app makes a channel. I saw it on the emulator with SDK 58. The installed app has its own channel |
| `enableRemoteNotifications: false` for iPhone | A free Apple ID cannot sign an app that may get push messages. Reminders do not need this right |
| The font files are part of the app, and the app loads them when it starts, not a config plugin | Expo Go ignores plugins. This way the text looks the same there and in the installed app |
| Tests on the emulator and the simulator use Maestro | Its files read like a list of steps, and it runs for free on the machines of GitHub |

## GitHub Actions

| Decision | Why |
|---|---|
| A finished app is kept and used again when nothing in it has changed | Building takes most of the time. The key is made from all files that go into the app, the system and the settings. The app shows this key, and the test compares it, so an old app can never pass for a new one |
| Every push gets the quick checks, with the web app in Chrome and Safari. The phone tests are started by hand, at the end of a bigger piece of work | A phone run takes long, and most changes do not need it |
| The iPhone app is built for the simulator only | It needs no Apple account, and shows that the same code works on iOS |
| Outside actions are pinned to a commit | A tag can be moved to other code, a commit cannot |
| The cache of Gradle comes from `setup-java`, not from Gradle's own action | The caching part of Gradle's action has its own license that is not open source |
| The emulator hides messages like "Pixel Launcher isn't responding" | The machine is busy, and such a message of Android covered the app in a test. A crash of the app itself still fails the test and is printed |
| The APK is uploaded without a zip file | A phone can open the download directly |

## Data and offline

| Decision | Why |
|---|---|
| The phone keeps the plans in one SQLite file, with what the API said and a waiting list next to it | A page shows the first with the second on top. So a change that is refused goes away by itself, and nothing has to be undone |
| The rules and the sums are in `shared/`, and the API, the web app and the phone use the same ones | Without internet, the phone has to say no for the same reasons as the API. A test plays hundreds of random days with two phones and compares every page with the answers of the API |
| Only two new packages, `expo-sqlite` and `expo-network`. No ready-made sync service | Both belong to Expo and work in Expo Go. A service would cost money or need its own server |
| Everything goes through one address, `POST /sync`, with up to 100 changes at once | 300 changes after a week without internet are three requests. So they never reach the limit of 120 a minute |
| Nothing is sent while the app is closed | Both systems start a closed app only when they want to. The reminders are made by the phone itself and do not need it |
| One bar for everything, and no mark on single items | A small cloud on each item would be on every second line after a day without internet, and nobody can do anything about it |
| A change that was refused is not tried again by itself. Later changes of the same new thing stay with it | The reason does not go away by waiting. And ticks of a habit that is not there would each fail alone, with a reason that nobody understands |
| A change that is older than 60 days can only be deleted, and has no "Try again" | It would be refused again for the same reason |
| A change counts for the day on which it was made, and a new thing for the limit of the day on which it arrives | A tick from yesterday belongs to the streak of yesterday. The limit protects the free database, and it gets the rows today |
| At most 3,000 changes a day from the phone for one account, and 1,000 for a demo visit | The database remembers the number of each one for 70 days. Without a limit, one person could fill the free database with ticks |
| When a login ends by itself, only the changes that were not sent stay in the file, and the log-in page says how many | They are nowhere else. Anybody can look at this page, so it shows no name and no content |
| Somebody else who logs in is asked before these changes are deleted | They belong to another person. But a lost phone or a shared one must not be blocked by them for ever |
| A file that cannot be read any more is replaced by a new one, after the app has taken out the changes that were not sent. Any other problem, like a full storage, leaves the file as it is | Everything else comes back from the API. So only these changes matter, and a short problem must never cost them |
| The file is not encrypted by the app | Both systems encrypt the storage and protect it with the lock of the phone. A second key next to the file would add nothing. The login itself is in the safe store |
| The file is not in Android backups. On an iPhone it is | Android has a switch for it. For an iPhone, no package of Expo can take out a single file. A new phone that gets this file, also from a cable between two Android phones, has no login: it shows nothing until the same person logs in, and what was sent before does not count twice |
| After a tap, only the page that somebody sees is drawn again, and in a long list only the line that has changed. The reminders are planned half a second later | With 5,000 to-dos and 5,000 money entries, all open pages together made a tick take a second on a slow phone |
| Changes are compared field by field, and the newest one wins | Two people who change different things both keep their change. A question on the screen would only confuse |
| Progress, streaks and money left are worked out and never stored | They cannot be wrong |
| SSLCommerz is the only gateway | The sandbox of Stripe ends after 7 days without an account, and Bangladesh is not on its country list |
| A project has no own list of members. It is private, or it belongs to a group | One list is easier to understand, and only one place decides who may see something |
| No admin pages | Nobody needs them here, and nobody can read private things |

## Live chat

| Decision | Why |
|---|---|
| The channel of a group gets a new name when somebody leaves | Supabase checks a pass only when somebody joins. A new name shuts the person out at once and not after some minutes |
| The pass has the public role `anon` and a list of channels | The Supabase project is shared with my other apps. A copied pass is worth no more than the public key |
| Members can only listen on the channel. Only the API sends, also "is typing" | Nobody can fake a message, and nobody can use up the free messages without being counted |
| The API counts live deliveries (messages x people), not only messages | Supabase counts this way. A limit for messages alone would fail in a group of 30 |
| Each group counts its changes, and a live message is only used when it is the next one | Live messages can get lost or come in another order. With a gap, the app asks the API, so both people always see the same |
| A chat behind another tab or app does not listen | It would use up live messages that nobody reads, and others would believe that the person is there |
| At the limit, the chat gets slower and does not stop | A message is always saved. Only the live part has a free limit |
| The apps hide blocked people, and the API sends all messages | It works without internet, and a live message can be the same for everybody. The person who blocks could see the messages before, so nothing secret is sent |
| A page shows no message before it knows who is blocked | Otherwise a message of a blocked person could be there for a moment |
| A report goes out at once and not in the background | Then the app can say if it did not work, and the person can try again |
| A command on the computer deletes reported messages and locks accounts, and no page | It is needed rarely. A page for it would be one more door |
| The ready-made answers fit to a few words, like "Hello" or a question, and are chosen by fixed rules | No outside service is needed, and the same message always gets the same answer. The page says that they are ready-made |
| How far somebody has read is told at most every two seconds | In a busy chat, each message would be one more request and one more live message for everybody |
| Only the person who has added a shared to-do and the owner of the group can delete it. Everybody can change it and tick it off | A tick or a change can be taken back. A deleted to-do cannot |
| A guest can write and tick, but not invite, block, or change a project | A link of a demo can go to anybody. So a guest can only do what the demo itself shows |
| A guest of the demo has a second cookie | The guest and Nadia can be signed in in two tabs of one browser, and no token is ever in the reach of JavaScript |
