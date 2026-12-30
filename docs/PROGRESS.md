# Progress

## Done

- The history of the old API is in this repo, in one merge commit.
- A small NestJS API with `/api/hello`, `/api/health` and the Swagger page at `/api/docs`.
- A web page that asks the API.
- `vercel.json` for both parts in one project.
- A small Expo app with NativeWind, LiveKit and Expo Notifications.
- `ci.yml` checks every push.
- `android.yml` builds the APK and uses the app on an Android 15 emulator, with pictures. The [run of 30 December](https://github.com/abdullahaljubayer-101/life-pulse-productivity-app/actions/runs/52738577287) shows:
  - the app opens in light and dark, asks an API on the same machine and shows its greeting
  - Expo Notifications makes its channel, and the native part of LiveKit starts
  - the file for phones opens too, and says kindly that the live API does not answer yet
  - the file for phones has 35 MB. Building it takes 9 to 13 minutes, and the whole run about 16
- The plan.

## Not done

- The live test on Vercel with the times of the first and the later answers. The steps are in [HANDOVER.md](HANDOVER.md).
- The app was not opened on a real phone yet, and never on an iPhone.
- No real call and no real push message was tried. This phase only proves that the packages build and start.
- `docs/NESTJS.md` comes in phase 2, because most of what it explains (guards, pipe, filter) does not exist yet.

## Known problems

- Every change of the phone tests builds both APKs again, so a run takes 16 minutes. Phase 2 can keep the APKs when only the tests change.
- The "Run workflow" button for Android shows up on GitHub only when the file is on `main`.
- The old code in `legacy/` stays until phase 2.
- The Taka sign is not in the font Outfit. Phase 2 adds a second font for it.

## Next

Phase 2: folders, database and migrations, error format, interfaces with in-memory adapters, the Blocks components on phone and web, old code removed.
