# Handover

For the person who deploys. This file and `PROGRESS.md` are removed before the merge into `main`.

## Now: put the first version online and measure it

There are no keys and no database yet.

1. On [vercel.com/new](https://vercel.com/new), import the repository `life-pulse-productivity-app`.
   - Name: `life-pulse-web`. The planned address is `https://life-pulse-web.vercel.app`. If Vercel gives another one, write it into `shared/src/site.ts`, the only place that has it.
   - Root directory: the root of the repo. Do not choose a framework, `vercel.json` has the settings for both parts.
   - No environment variables.
2. The branch `main` still has the old app, so its first build is useless. In **Settings > Environments > Production**, set the branch to `rebuild` and deploy it. Set it back to `main` after the merge.
3. Look at **Functions** in the deployment: the region has to be `sin1`.
4. Check these addresses:

   | Address | Expected |
   |---|---|
   | `/` | blue block with the logo. The button shows "Hello from the Life Pulse API" |
   | `/api/hello` | `{"message":"Hello from the Life Pulse API"}` |
   | `/api/health` | `{"status":"ok","uptimeSeconds":...}` |
   | `/api/docs` | the Swagger page with colours and two routes. A white page means that its files were not uploaded |
   | `/api/unknown` | 404 as JSON |
   | `/some/page` | the web app, not a 404 |

5. Measure. Run this right after a new deployment, once more after at least 60 minutes without any request, and once more directly after that:

   ```bash
   for i in 1 2 3 4 5 6 7 8 9 10; do
     curl -s -w '  first byte after %{time_starttransfer} s\n' https://life-pulse-web.vercel.app/api/health
   done
   ```

   `uptimeSeconds` near 0 means that this answer had to start the API first. Please write down: the first answer of each round, the middle one of the others, and from which country it was measured.

6. Install the APK on a phone. It is in the newest green run of the workflow **Android**, under "Artifacts", as `life-pulse-test-phones.apk`. Downloading needs a GitHub login, and the file is kept for 30 days. Open it and press the button. It must show the greeting from the live site.

## Settings

| Name | What it is | Where to get it | Secret |
|---|---|---|---|
| `PORT` | port of the API on a computer, 3001 without it. Vercel sets it | - | no |
| `EXPO_PUBLIC_API_URL` | another address of the API for a test build of the phone app. Not needed for phones | - | no |

## About the test APK

It is signed with the test key that every new React Native project has. So it is only for testing. The release gets its own key in the last phase, and then the test app has to be removed from the phone once, because Android does not mix two keys.
