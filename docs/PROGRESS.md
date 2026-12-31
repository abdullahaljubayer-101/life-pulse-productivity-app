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

**The Blocks design on phone and web**

- Colours, sizes, names and the font with the Taka sign are in `shared/`, so both apps look the same.
- The basic components: blocks, buttons, inputs, check, progress, tags, loading, empty and error states. The page "Building blocks" shows all of them.
- The navigation: a bottom bar on phones, a side menu on tablets and computers. Every part has its page, and the page says that it is not built yet.
- Both apps show their page at once and say that the server is waking up.

**The phone app on both systems**

- It opens in Expo Go. Calls and push messages are switched off there, and the app says so. Reminders work there too.
- Android and iPhone run the same tests, light and dark, with a picture of every screen: one walks through the demo, one makes an account with the code from the email. Others use very big letters, the photos of the phone, and Expo Go.
- A finished app is used again when nothing in it has changed. The Android run then takes 8 minutes and not 21.

**The web app**

- Tests in Chrome and Safari open every page at 320, 375, 390, 768 and 1280 pixels, in light and dark. They check sideways scrolling, the size of buttons, contrast and names for screen readers, and letters that are twice as big.

The code of the first version is removed.

## Not done

- The live site still has the version before this one. The steps are in [HANDOVER.md](HANDOVER.md).
- Emails through the real Gmail account, photos in the real bucket, and the nightly start by Vercel can only be checked on the live site.
- Reminder times and the choice of notifications come with the notifications, and the settings say so. So does the sample data, which comes with each part.
- On real phones, this version was not opened yet. The one before runs in Expo Go on an iPhone 16. Expo Go and the APK on a real Android phone are still open.
- The steps for a Mac with Xcode were not tried.
- No real call and no real push message. Only the native part of LiveKit starts.

## Known problems

- An iPhone opens the app in Expo Go only when the computer and Expo Go are signed in to the same free Expo account. This is a rule of Expo.
- The "Run workflow" button for the phone tests shows up on GitHub only when the files are on `main`. Until then they are started with a command, see [HANDOVER.md](HANDOVER.md).
- `npm audit` finds nothing in the API and the web app, and 27 entries below two packages of the phone app. [DECISIONS.md](DECISIONS.md) says why they stay for now.

## Next

Phase 4: to-dos, projects and the calendar, with sample data in the demo.
