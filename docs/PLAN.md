# Plan

The rebuild of Life Pulse, in short. The details are in these files:

| File | What is in it |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | folders, NestJS modules, interfaces, sign-in, live chat, calls, offline |
| [DATABASE.md](DATABASE.md) | the tables |
| [API.md](API.md) | the routes, and who may do what |
| [DEMO.md](DEMO.md) | the demo and all limits |
| [PHONES.md](PHONES.md) | the app in Expo Go, on Android and on an iPhone |
| [SERVICES.md](SERVICES.md) | free services with their limits, accounts and keys |
| [DECISIONS.md](DECISIONS.md) | what I decided and why |
| [PROGRESS.md](PROGRESS.md) | what is done and what is not |
| [HANDOVER.md](HANDOVER.md) | the steps for putting it online |

## Risks

| Risk | What I do about it |
|---|---|
| **Google starts to check who made an Android app.** From January 2027, in all countries over several months, a phone refuses an APK from a developer who is not registered. People can allow it, but only after a setup with a wait of one day ([Google](https://developer.android.com/developer-verification/guides/faq), [report](https://androidauthority.com/android-sideloading-rules-developer-verification-global-3737188/)) | Full registration costs $25 and needs an ID. A free account exists for up to 50 chosen devices. On Android, `/get` keeps the APK button first, with the short install steps. Under it stands one honest sentence about this rule of Google, and the web app as the second way. Open question 1 |
| **Vercel Services, Queues and Schedules are in beta** | Each one is behind an interface or in one file. CompileX uses Services too. For Queues there is a second way, see ARCHITECTURE.md |
| **A pass for a private chat channel needs a signing key that Supabase knows** | If the shared project still has its old shared secret, nothing has to change. If not, my own key has to be added there and made active once. My other apps keep working only if they read the public keys from Supabase, so this is checked first, in phase 7. If it is not possible, channels get names that nobody can guess and carry only "something is new". That needs no key |
| **All my apps share one free database and one Gmail account** | Fixed parts for each app: 150 MB, 300 MB of photos, 150 emails and 40,000 live deliveries a day. The API stops before a limit is reached |
| **The first request after a quiet time is slow**, because the API has to start | The apps show their frame at once. The live test of this phase measures it |
| **NativeWind 4 does not name Expo SDK 58 on its page**, only SDK 57 | It works: the emulator test of this phase uses it, in light and dark. If a later version breaks, the colours and sizes are in `shared/` and do not depend on it |
| **Stripe has no lasting sandbox without an account.** It ends after 7 days ([Stripe](https://docs.stripe.com/cli/sandbox)) | Open question 3 |
| **LiveKit has 50 GB a month**, less than 5,000 minutes in high quality need | At most 360p, and small pictures for people who are not speaking |
| **There is no real iPhone app to test** | Open question 5 |

## Open questions

| | Question | What I recommend |
|---|---|---|
| 1 | Register as an Android developer for $25, once? | Not now. Decide before phase 11, and look at the rules in Bangladesh again then |
| 2 | Are the numbers in DEMO.md right? | Yes, start with them. All stand in one file and are easy to change |
| 3 | Remove Stripe from the design? | Yes. SSLCommerz shows everything that a payment needs |
| 4 | Pro: groups with up to 30 people, and 10 without Pro? | Yes. A call stays at 6 people for everybody |
| 5 | Build the app for the iPhone simulator on GitHub too? | Yes, from phase 2. It is free and shows that the same code works there |
| 6 | Is a project either private, or shared by a whole group? | Yes. One list of members is easier to understand than two |
| 7 | Is `com.abdullahaljubayer.lifepulse` the right name for the app inside Android? | Yes. It can never change after the first release |
| 8 | Send codes from the same Gmail address as CompileX? | Yes, with 150 emails a day for Life Pulse |
