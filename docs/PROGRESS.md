# Progress

## Done

**The base of the API**

- One format for all errors, checks for every input, and a number for each request that is also in the log.
- Postgres with migrations. Without a database, the API keeps everything in memory.
- `/api/health` asks the database a real question. Vercel calls it four times a day, so the free database stays awake.
- Limits for each network, counted in the database, and an answer for phone apps that are too old.
- An interface for each outside service with an in-memory version and a contract test. Postgres passes the same contract as the memory, also with a real server on GitHub.
- The API refuses to start with a wrong setting, and names it. A test fails if `main.ts` waits at the top level again, because that broke the first live version.

**Accounts and the demo, on phone and web**

- Sign up with a code from an email, log in, forgotten password, change password, log out here or on all devices, delete the account. Somebody with a login from my other apps can use it here.
- Profile with a photo, theme, currency, time zone, and all own data as a file.
- "Try the demo" opens a private copy with one tap. It ends after a day, and a nightly cleanup removes what is left.
- Limits that count by email, device and network, and lock nobody else out. [SECURITY.md](SECURITY.md) explains them.
- Tests: people who try the ids of others, strangers who try to lock somebody out or to find out who has an account, a cleanup that compares every row, and the adapters with a real Supabase Auth, a real Supabase Storage and a real mail server on GitHub.

**To-dos, projects and the calendar, on phone and web**

- To-dos with a date, a time, notes, a priority, a category, steps, and a reminder. They can come again every day, on chosen weekdays, every month or every year, also until a last day.
- Projects with a deadline and their progress. When somebody deletes one, the app asks each time if its to-dos stay.
- A calendar for each month with everything that has a date, also the next days of a to-do that repeats. A search over to-dos, steps, notes and projects.
- Own categories. The four first ones are Home, Work, Health and Study.
- A tick shows at once, and many fast ones all stay. The same way to save now holds for theme, currency and time zone.
- Reminders on the phone, made by the phone itself, so they come without internet and with a closed app.
- The demo and each new account start with samples. One tap removes all of them, after the app has said how many there are and how many were changed. An account from before gets them with a button in the settings.
- Tests: the ends of months, 29 February, time zones and the change to summer time, ticks whose answers come late and in another order, two ticks at the same moment, people who try the ids of others, and the nightly cleanup and the export with the new tables.

**Habits, money and Home, on phone and web**

- Habits that are ticked off once a day or counted, like 8 glasses. With the week, the streak and the longest streak. Today and the 7 days before can be corrected. A habit can be stopped and started again.
- Money: spending and income with categories, a budget that counts from its month on, where the money went, and six months next to each other. Every currency is counted for itself.
- Home shows the to-dos of today, the best streak, the money that is left and the next project. Every number comes from the database. The next to-do can be ticked off there.
- Habits and money are also in the calendar, the search, the export, the samples and the nightly cleanup, and go with a deleted account.
- The phone reminds of a habit at a chosen time, but not on a day that is done already.
- The web app loads each page only when somebody opens it. The first visit needs 148 KB and not 166.
- Tests: five fast taps are five, also with late answers, on two devices and when a request comes twice. Streaks around midnight and in other time zones, big amounts, months at the change of the year, two currencies, people who try the ids of others, 20 habits and many to-dos with reminders, and the step from the version before with filled accounts.

**The phone app without internet**

- To-dos, projects, habits, money, categories, the calendar, the search and Home work without internet, also after a restart of the phone. Only the first log-in needs it.
- What was changed goes to the server when the internet is back. The same thing can be changed on the phone and on the web: different parts are both kept, the newest change of the same part wins, and deleting wins.
- One bar says why nothing is sent and how many changes wait. A page "Not saved" shows what the server has refused and why, with "Try again" and "Delete".
- Logging out or leaving a demo removes everything from the phone, also without internet. Before changes are lost, the app says how many, and asks. The next person on the same phone never sees or sends them.
- Each change counts once, also when the answer of the server gets lost, and for the day on which it was made. Streaks, budgets and reminders are right after a midnight and a new month without internet.
- The web app and an app from before work with the new API, and the old API works with the new tables.
- Tests: hundreds of random days with two phones and the web, with restarts, lost answers and wrong clocks; log-out, another person, a login that ends by itself, a file from a backup, and a broken file.

**Groups and chat, on phone and web**

- Groups with up to 10 people, or 30 with Pro. Somebody joins with a link or a code that works for 7 days. Before that, they see only the name of the group and how many people are in it.
- The owner can remove people, allow them to come back, end the link and pass the group on. When the owner deletes the account, the person who joined first takes over. A guest or a sample person never owns a group.
- Projects that belong to a whole group, with to-dos for its members. A to-do is on To-dos, Home and the calendar only for the person who has to do it, and only this person is reminded. A project goes back to the person who has shared it when the group ends or the sharing stops.
- A live chat with photos, answers, reactions, changing and deleting, "is typing", who is online and who has seen it, and to-dos that can be ticked off in the chat. Without live messages, it asks every 15 seconds.
- On the phone, groups, shared projects and the newest 50 messages of each chat are there without internet. A message waits and is sent later, once.
- Reporting a message, and blocking a person in all groups. A command on the computer deletes a message or locks an account.
- The demo and the samples have two filled groups whose people answer with ready-made sentences. A guest can join a group of the demo with only a name.
- A chat keeps its newest 2,000 messages and 200 photos. When the free storage is nearly full, the chat says so, and everything else still works.
- Tests: two people who chat, in Chrome, in Safari and on Android with a real Realtime server, and on the iPhone with a small stand-in for it; outsiders, removed people and guests who try every address; late, lost and repeated messages; leaving, deleting and blocking in every order; and the other app's kind of channel next to the new rules.

**The Blocks design on phone and web**

- Colours, sizes, names and the font with the Taka sign are in `shared/`, so both apps look the same.
- The basic components: blocks, buttons, inputs, check, progress, tags, loading, empty and error states. The page "Building blocks" shows all of them.
- The navigation: a bottom bar on phones, a side menu on tablets and computers. Every part has its page.
- Both apps show their page at once and say that the server is waking up.

**The phone app on both systems**

- It opens in Expo Go. Calls and push messages are switched off there, and the app says so. Reminders work there too.
- Android and iPhone run the same tests, light and dark, with a picture of every screen: one walks through the demo, one makes an account with the code from the email, one plans with to-dos, projects and the calendar, one uses habits and money, three use groups and chat with somebody who is on the website, and two wait for the reminder of a to-do and of a habit with a closed app. Others use very big letters, the photos of the phone, and Expo Go.
- A finished app is used again when nothing in it has changed. The Android run then takes 8 minutes and not 21.

**The web app**

- Tests in Chrome and Safari open every page at 320, 375, 390, 768 and 1280 pixels, in light and dark. They check sideways scrolling, the size of buttons, contrast and names for screen readers, and letters that are twice as big.

The code of the first version is removed.

## Not done

- The live site still has the version before this one. The steps are in [HANDOVER.md](HANDOVER.md).
- How long the network of Supabase really keeps a deleted photo can only be seen on the live site. The link lives for 1 minute.
- The website cannot remind. That, and the choice of notifications, come with the notifications in phase 9.
- With 20 habits that all remind, the phone has planned about two and a half days ahead. Whoever does not open the app for longer gets no reminder after that.
- Nothing is sent while the app is closed. Somebody who ticks something off without internet and then does not open the app sees it on the web only later.
- The website needs the internet for everything.
- An iPhone simulator has no flight mode. So on the iPhone, the tests take the server away and not the internet of the phone.
- New messages only show as a number on Groups and Home. Messages on a closed app come with the notifications in phase 9.
- Photos, reactions, invites, joining and leaving need the internet. Only the text of a message waits.
- A guest of a demo joins in the browser, not in the phone app.
- The Macs of GitHub cannot run a real Realtime server. So on the iPhone, a small stand-in sends the live messages in the tests. Android, Chrome and Safari use the real one.
- On real phones, this version was not opened yet. Expo Go and the APK on a real Android phone are still open.
- The steps for a Mac with Xcode were not tried.
- No real call and no real push message. Only the native part of LiveKit starts.

## Known problems

- An iPhone opens the app in Expo Go only when the computer and Expo Go are signed in to the same free Expo account. This is a rule of Expo.
- The "Run workflow" button for the phone tests shows up on GitHub only when the files are on `main`. Until then they are started with a command, see [HANDOVER.md](HANDOVER.md).

## Next

Phase 8: audio and video calls.
