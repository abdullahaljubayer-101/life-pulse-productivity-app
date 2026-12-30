# 💓 Life Pulse

To-dos, projects, habits, money and group plans in one app, on the phone and on the web.

> 🚧 I am rebuilding Life Pulse from the ground up on this branch. The first version, a university project from 2024, is in `legacy/` until the new one replaces it.

## 🚀 Run it on your computer

You need [Node.js 24](https://nodejs.org).

```bash
npm install
npm run dev
```

The web app opens at `http://localhost:5173`, and the reference of the API at `http://localhost:3001/api/docs`.

| Command | What it does |
| ------- | ------------ |
| `npm test` | All tests |
| `npm run lint`, `npm run typecheck` | Checks the code |
| `npm run build` | Builds the API and the web app |

GitHub Actions builds the Android app, because it needs the Android tools. Each run of the workflow "Android" has the APK and pictures of the app as downloads.

## 📁 Folders

```text
backend/     the API (NestJS)
web/         the web app (React, Vite)
mobile/      the phone app (Expo)
shared/      colours, sizes and data shapes that all parts use
docs/        the plan, and why I build it this way
legacy/app   the first phone app (Expo, JavaScript)
legacy/api   its API (Express, MySQL), with the history of the old repo life-pulse-api
```

Start with [the plan](docs/PLAN.md).

---

Made by **Abdullah Al Jubayer** · [GitHub](https://github.com/abdullahaljubayer-101) · [Portfolio](https://abdullahaljubayer.com)
