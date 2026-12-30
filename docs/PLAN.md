# Plan

The rebuild of Life Pulse, in short. The details are in these files:

| File | What is in it |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | folders, NestJS modules, interfaces, sign-in, live chat, calls, offline |
| [DATABASE.md](DATABASE.md) | the tables |
| [API.md](API.md) | the routes, and who may do what |
| [DEMO.md](DEMO.md) | the demo and its limits |
| [SECURITY.md](SECURITY.md) | how accounts are protected |
| [NESTJS.md](NESTJS.md) | the parts of NestJS, explained with files from this repo |
| [PHONES.md](PHONES.md) | the app in Expo Go, on Android and on an iPhone |
| [SERVICES.md](SERVICES.md) | free services with their limits, accounts and keys |
| [DECISIONS.md](DECISIONS.md) | what I decided and why |
| [PROGRESS.md](PROGRESS.md) | what is done and what is not |
| [HANDOVER.md](HANDOVER.md) | the steps for putting it online |

## Risks

| Risk | What I do about it |
|---|---|
| **Google starts to check who made an Android app.** The official pages say that installing an APK directly is not covered yet, and that it comes to the whole world in 2027 or later ([Google](https://developer.android.com/developer-verification/guides/faq)) | Nothing is paid now. Full registration costs $25 and needs an ID, and a free account covers up to 50 devices. I look at the rules again before phase 11, when `/get` is built |
| **Vercel Services and Queues are in beta** | Each one is behind an interface or in one file. CompileX uses Services too. For Queues there is a second way, see ARCHITECTURE.md |
| **A pass for a private chat channel needs a signing key that Supabase knows** | If the shared project still has its old shared secret, nothing has to change. If not, my own key has to be added there and made active once. My other apps keep working only if they read the public keys from Supabase, so this is checked first, in phase 7. If it is not possible, channels get names that nobody can guess and carry only "something is new". That needs no key |
| **All my apps share one free database and one Gmail account** | Fixed parts for each app: 150 MB, 300 MB of photos, 150 emails and 40,000 live deliveries a day. The API stops before a limit is reached |
| **The first request after a quiet time is slow**, because the API has to start | On the live site it took 2.2 seconds, without a database. Both apps show their page at once and say that the server is waking up |
| **NativeWind 4 does not name Expo SDK 58 on its page**, only SDK 57 | It works: the tests on Android and iPhone use it, in light and dark. If a later version breaks, the colours and sizes are in `shared/` and do not depend on it |
| **LiveKit has 50 GB a month**, less than 5,000 minutes in high quality need | At most 360p, and small pictures for people who are not speaking |
| **Expo Go is the main way to test on real phones, and it supports only the newest Expo SDK** | The app uses that SDK. When a new one comes out, the app is updated first. What Expo Go cannot do (calls, push) is switched off there, and the app says so |

## Decided on 30 December 2026

| | Question | Answer |
|---|---|---|
| 1 | Register as an Android developer for $25? | Not now. It comes up again before phase 11 |
| 2 | The limits in DEMO.md | Yes. They stand in one file and are easy to change |
| 3 | Payments | Only the sandbox of SSLCommerz. Stripe is out, because its sandbox ends after 7 days without an account |
| 4 | Size of a group | 10 people, or 30 with Pro. A call stays at 6 people for everybody |
| 5 | Test the app on an iPhone simulator on GitHub | Yes |
| 6 | Who sees a project | It is private, or shared with one whole group |
| 7 | Name of the app inside Android and iOS | `com.abdullahaljubayer.lifepulse`. It can never change after the first release |
| 8 | Who sends the emails | The same Gmail address as CompileX, at most 150 a day for Life Pulse |
