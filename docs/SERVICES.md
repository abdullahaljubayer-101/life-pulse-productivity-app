# Services, limits, accounts and keys

Everything runs on free plans. I read the limits on the official pages on 30 December 2026. "Not stated" means that the page does not say it.

| Service | What for | Free limit that matters | When it is used up | Card | Page |
|---|---|---|---|---|---|
| GitHub Actions | checks, APK, Android emulator, iPhone simulator | free without a limit for public repos, also the machines with macOS | - | no | [runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) |
| GitHub Releases | the APK | 2 GB for each file, no limit for downloads | - | no | [releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) |
| Vercel Hobby | API and web app | 1 million requests, 4 hours of processor time, 100 GB data a month. Only for personal, non-commercial use | the feature stops until 30 days have passed | only for an upgrade | [plan](https://vercel.com/docs/plans/hobby) |
| Vercel Functions | API | 300 seconds, 4.5 MB for one upload | | no | [limits](https://vercel.com/docs/functions/limitations) |
| Vercel Services | API and web app together | beta, on all plans | | no | [docs](https://vercel.com/docs/services) |
| Vercel Cron Jobs | calls of `/api/health`, and the nightly cleanup | 100 for a project, each at most once a day, some time in the chosen hour | - | no | [limits](https://vercel.com/docs/cron-jobs/usage-and-pricing) |
| Vercel Queues | web reminders, end of a call | beta. 1 million operations a month, delay up to 7 days | not stated for this plan | no | [limits](https://vercel.com/docs/queues/pricing) |
| Supabase database | all data | 500 MB, shared with my other apps. Pauses after a week without use | a warning, then read-only. No bill | not stated | [pricing](https://supabase.com/pricing), [billing](https://supabase.com/docs/guides/platform/billing-faq) |
| Supabase Auth | proves who somebody is | 50,000 people a month | same | not stated | same |
| Supabase Storage | photos | 1 GB, 5 GB downloads a month, shared | same | not stated | same |
| Supabase Realtime | live chat | 200 connections, 100 messages a second, 2 million messages a month, shared | same | not stated | [limits](https://supabase.com/docs/guides/realtime/limits) |
| LiveKit Cloud, Build plan | calls | 5,000 participant minutes and 50 GB a month, 100 people at once | hard stop, new calls fail. No bill | not stated | [quotas](https://docs.livekit.io/deploy/admin/quotas-and-limits/), [pricing](https://livekit.com/pricing) |
| Gmail SMTP | sign-in codes | 500 emails a day. CompileX may use 300 of them, Life Pulse gets 150 | sending stops for up to 24 hours | no | [limits](https://support.google.com/mail/answer/22839?hl=en) |
| Expo Go | trying the app on real phones | free app and free account | | no | [Expo Go](https://docs.expo.dev/get-started/start-developing/) |
| Expo Push Service | push on Android | free, 600 a second | | not stated | [FAQ](https://docs.expo.dev/push-notifications/faq/) |
| Firebase, Spark plan | Expo delivers through it | Cloud Messaging has no cost | | no | [pricing](https://firebase.google.com/pricing) |
| Web Push | push in browsers | part of the browsers. On iPhone only for a web app on the Home Screen | | no | [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) |
| SSLCommerz sandbox | test payments | no real money | | no real card is needed to pay | [docs](https://developer.sslcommerz.com/doc/v4/) |
| Maestro | phone tests | free command line tool | | no | [docs](https://docs.maestro.dev) |

## Accounts and keys

I never write a key into the repo or a chat. Keys go to Vercel (for the API) or GitHub (for the app).

| Phase | Account | Key or setting |
|---|---|---|
| 1 | Vercel: the project, connected to GitHub | none |
| 2 | **Expo** (new, free) | none. Expo Go on an iPhone opens the app only when phone and computer are signed in to the same account |
| 2 | Supabase: the project that I already have | role `life_pulse_app` with a password, connection strings, certificate |
| 2 | none | a random key for the API, `SECRET_KEY` |
| 3 | Supabase | a secret key of its own, for the login list and the photos. A private bucket, `life-pulse` |
| 3 | Gmail: the address that sends the codes | an app password of its own |
| 3 | none | a random `CRON_SECRET`, for the nightly cleanup |
| 7 | Supabase | the old shared secret, which signs the passes for channels, and the publishable key. See the risks in [PLAN.md](PLAN.md) |
| 8 | **LiveKit Cloud** (new, free) | address, API key, API secret |
| 9 | Expo and **Firebase** (new, free) | Expo access token, `google-services.json`, Firebase service key (uploaded to Expo) |
| 9 | none | a key pair for Web Push, made on my computer |
| 10 | **SSLCommerz sandbox** (new, free) | store id and password of the sandbox |
| 12 | none | the signing key of the Android app, made on my computer, with a copy in a safe place |

Without these keys, everything runs on a computer with in-memory adapters. On the live site, the API needs the keys of phase 2 to start.
