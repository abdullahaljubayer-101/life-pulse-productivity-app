# Decisions

What I decided and why, by topic.

## Repository

| Decision | Why |
|---|---|
| The old API came in with one merge commit, into `legacy/api`. The old app moved to `legacy/app` | No old commit is lost, and the root is free for the new parts. `legacy/` goes away when the new parts replace it |
| npm workspaces with exact versions. The web app uses the React version of Expo (19.3.0) | Two versions of React in one repo cause errors that are hard to find |
| TypeScript 6.0 and not 7.1 | The lint tools support only versions below 6.1 today, and Expo SDK 58 uses 6.0 too |
| `shared/` has no build step. Vite, Metro and Node.js 24 read its TypeScript directly | Fewer steps, and nobody works with an old build by mistake |
| One Tailwind plugin in `shared/` gives colours and sizes to both apps | NativeWind 4 needs Tailwind 3, and the web app uses Tailwind 4. Both understand the same plugin, so a colour is written down once |

## API

| Decision | Why |
|---|---|
| NestJS 12 with its own `StandardSchemaValidationPipe` | It takes Zod schemas directly, also for the Swagger page. I need no extra package |
| `api-docs.ts` names the files of the Swagger page one by one | Vercel uploads only files that the code names. Without this, the page would be empty on the live site and fine on my computer. I found it by building the API with the builder of Vercel |
| For development I use `npm run dev`, not `vercel dev` | `vercel dev` runs TypeScript with a tool that leaves out the type information that NestJS needs to inject services. The real build on Vercel does it right |
| `/api/health` tells how long the API is running | The first answer after a start is slow, and this number shows which answers were first ones |
| My own sessions, and Supabase Auth only proves who somebody is | My apps share one login list, and demo visitors have no login. One kind of session fits both |
| Something later, like the end of a call, goes through an interface `Timer` | Vercel Queues can do it for free and to the minute, but it is in beta |

## Phone app

| Decision | Why |
|---|---|
| Expo SDK 58 with React Native 0.88 | The newest stable SDK. React Native 0.89 is newer on npm, but this SDK is not made for it |
| The `android` folder is not in the repo | `npx expo prebuild` makes it from `app.config.ts` in each build, so it cannot be out of date |
| Two APKs from the same code: one for phones, one for the emulator | Phones and GitHub machines have different processors. The one for the emulator asks an API on the same machine, so tests need no live site. The file for phones is smaller this way |
| Outfit is built into the app as one font family with four weights | No loading at the start, and `font-bold` works as on the web |
| The native parts are compressed inside the APK | The download has 35 MB and not 68 MB. The installed app needs a bit more space. Without it, the file for phones also could not be tested on an emulator |
| Permissions for drawing over other apps and for old storage are removed | Packages ask for them, but the app does not need them |
| Tests on the emulator use Maestro | Its files read like a list of steps, and it runs for free on the machines of GitHub |

## GitHub Actions

| Decision | Why |
|---|---|
| Outside actions are pinned to a commit | A tag can be moved to other code, a commit cannot |
| The cache of Gradle comes from `setup-java`, not from Gradle's own action | The caching part of Gradle's action has its own license that is not open source |
| The emulator hides messages like "Pixel Launcher isn't responding" | The machine is busy, and such a message of Android covered the app in a test. A crash of the app itself still fails the test and is printed |
| The APK is uploaded without a zip file | A phone can open the download directly |

## Data and offline

| Decision | Why |
|---|---|
| Changes are compared field by field, and the newest one wins | Two people who change different things both keep their change. A question on the screen would only confuse |
| Progress, streaks and money left are worked out and never stored | They cannot be wrong |
| A project has no own list of members. It is private, or it belongs to a group | One list is easier to understand, and only one place decides who may see something |
| No admin pages | Nobody needs them here, and nobody can read private things |

## Live chat

| Decision | Why |
|---|---|
| The channel of a group gets a new name when somebody leaves | Supabase checks a pass only when somebody joins. A new name shuts the person out at once and not after some minutes |
| The pass has the public role `anon` and a list of channels | The Supabase project is shared with my other apps. A copied pass is worth no more than the public key |
| Members can only listen on the channel. Only the API sends, also "is typing" | Nobody can fake a message, and nobody can use up the free messages without being counted |
| The API counts live deliveries (messages x people), not only messages | Supabase counts this way. A limit for messages alone would fail in a group of 30 |
| At the limit, the chat gets slower and does not stop | A message is always saved. Only the live part has a free limit |
| A guest of the demo has a second cookie | The guest and Nadia can be signed in in two tabs of one browser, and no token is ever in the reach of JavaScript |
