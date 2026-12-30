# Progress

## Done

**The base of the API**

- One format for all errors, checks for every input, and a number for each request that is also in the log.
- Postgres with migrations. Without a database, the API keeps everything in memory.
- `/api/health` asks the database a real question. Vercel calls it four times a day, so the free database stays awake.
- Limits for each network, counted in the database, and an answer for phone apps that are too old.
- An interface for each outside service with an in-memory version and a contract test. Postgres passes the same contract as the memory, also with a real server on GitHub.
- The API refuses to start with a wrong setting, and names it. A test fails if `main.ts` waits at the top level again, because that broke the first live version.

**The Blocks design on phone and web**

- Colours, sizes, names and the font with the Taka sign are in `shared/`, so both apps look the same.
- The basic components: blocks, buttons, inputs, check, progress, tags, loading, empty and error states. The page "Building blocks" shows all of them.
- The navigation: a bottom bar on phones, a side menu on tablets and computers. Every part has its page, and the page says that it is not built yet.
- Both apps show their page at once and say that the server is waking up.

**The phone app on both systems**

- It opens in Expo Go. Calls and push messages are switched off there, and the app says so. Reminders work there too.
- Android and iPhone run the same main test, light and dark, with a picture of every screen. A second test uses the app in Expo Go, and a third one uses very big letters.
- A finished app is used again when nothing in it has changed. The Android run then takes 8 minutes and not 21.

**The web app**

- Tests in Chrome and Safari open every page at 320, 375, 390, 768 and 1280 pixels, in light and dark. They check sideways scrolling, the size of buttons, contrast and names for screen readers, and letters that are twice as big.

The code of the first version is removed.

## Not done

- The live site still has the version before this one. The steps are in [HANDOVER.md](HANDOVER.md).
- Nobody has opened this version on a real phone yet. The tests used an Android 15 emulator and an iPhone 17 simulator.
- The steps for a Mac with Xcode were not tried.
- No real call and no real push message. Only the native part of LiveKit starts.
- The adapters for Supabase, Gmail, LiveKit, SSLCommerz and push come with their phases.

## Known problems

- An iPhone opens the app in Expo Go only when the computer and Expo Go are signed in to the same free Expo account. This is a rule of Expo.
- The "Run workflow" button for the phone tests shows up on GitHub only when the files are on `main`. Until then they are started with a command, see [HANDOVER.md](HANDOVER.md).

## Next

Phase 3: accounts, emails with codes, profile, settings, and "Try the demo" with a private copy.
