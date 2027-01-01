# 💓 Life Pulse

To-dos, projects, habits, money and group plans in one app, on the phone and on the web.

> 🚧 I am rebuilding Life Pulse from the ground up on this branch. The first version was a university project from 2024. Its code is gone, but every commit of it is still in the history. You can already make an account or try the demo, plan with to-dos, projects and a calendar, build habits, write down your money, and plan and chat in groups. All other parts are built one after the other.

## 🚀 Run it on your computer

You need [Node.js 24](https://nodejs.org).

```bash
npm install
npm run dev
```

The web app opens at `http://localhost:5173`, and the reference of the API at `http://localhost:3001/api/docs`.

| Command | What it does |
| ------- | ------------ |
| `npm test` | All tests, except the ones in a browser and on phones |
| `npm run e2e` | Tests the built web app in Chrome and Safari. Needs `npm run build`, and once `npx playwright install` |
| `npm start --workspace mobile` | The phone app in Expo Go, see [the app on real phones](docs/PHONES.md) |
| `npm run supabase --workspace backend` | Starts a real Supabase Auth, Storage and Realtime in Docker, for the tests of the adapters, the chat and Android. `ci.yml` shows the addresses for the tests |
| `npm run lint`, `npm run typecheck` | Checks the code |
| `npm run build` | Builds the API and the web app |

Without any settings, the API keeps everything in memory and writes each email into the folder `backend/.emails`. So you can sign up, and the code is in the newest file there. To use a Postgres database, copy `backend/.env.example` to `backend/.env`, fill it in, and run `npm run migrate --workspace backend`.

GitHub Actions builds the phone app and uses it on an Android emulator and an iPhone simulator. Each run of "Android" and "iPhone" has pictures of every screen as downloads, and "Android" also has the APK.

## 📁 Folders

```text
backend/     the API (NestJS)
web/         the web app (React, Vite)
mobile/      the phone app (Expo)
shared/      colours, sizes and data shapes that all parts use
e2e/         tests of the web app in Chrome and Safari
docs/        the plan, and why I build it this way
```

Start with [the plan](docs/PLAN.md).

---

Made by **Abdullah Al Jubayer** · [GitHub](https://github.com/abdullahaljubayer-101) · [Portfolio](https://abdullahaljubayer.com)
