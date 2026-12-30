# Progress

## Done

- The history of the old API is in this repo, in one merge commit.
- A small NestJS API with `/api/hello`, `/api/health` and the Swagger page at `/api/docs`.
- A web page that asks the API.
- `vercel.json` for both parts in one project.
- A small Expo app with NativeWind, LiveKit and Expo Notifications.
- `ci.yml` checks every push. `android.yml` builds the APK.
- The plan.

## Not done

- The live test on Vercel with the times of the first and the later answers. The steps are in [HANDOVER.md](HANDOVER.md).
- The test on the Android emulator does not run to its end yet.
- The app was not opened on a real phone yet.
- `docs/NESTJS.md` comes in phase 2, because most of what it explains (guards, pipe, filter) does not exist yet.

## Known problems

- The "Run workflow" button for Android shows up on GitHub only when the file is on `main`.
- The old code in `legacy/` stays until phase 2.
- The Taka sign is not in the font Outfit. Phase 2 adds a second font for it.

## Next

Phase 2: folders, database and migrations, error format, interfaces with in-memory adapters, the Blocks components on phone and web, old code removed.
