# Handover

For the person who deploys. This file and `PROGRESS.md` are removed before the merge into `main`.

The site is online at [life-pulse-web.vercel.app](https://life-pulse-web.vercel.app). In Vercel, the production branch is `main` and stays so until the final merge. `main` still has the old app. So the branch `rebuild` is put live **by hand, at the end of each phase**.

## Now: accounts and the demo

Do it in this order. Steps 1 to 3 change nothing on the version that is live now, so there is no hurry between them.

### 1. The bucket for photos, once

Run [backend/database/bucket.sql](../backend/database/bucket.sql) in the **SQL Editor** of the shared Supabase project. It makes one private bucket, `life-pulse`. If it is there already, nothing is left to do here. A second run changes nothing.

### 2. The new tables

With the same `backend/.env` as last time, from a fresh copy of the branch `rebuild`:

```bash
npm ci
npm run migrate --workspace backend
```

It says `Done: 0002-accounts`. A second run says that everything was already up to date.

### 3. Settings in Vercel

In **Settings > Environment Variables**, for **Production** only. The settings from before stay as they are. **Do not change `SECRET_KEY`.** With another one, all codes that are on their way stop working, and every phone and browser counts as new.

| Name | What it is | Where to get it | Secret |
|---|---|---|---|
| `SUPABASE_URL` | the address of the shared project, `https://<project-ref>.supabase.co` | Supabase, Settings, Data API | no |
| `SUPABASE_SECRET_KEY` | opens the login list and the photos. Make a new one with the name `life_pulse`, so it can be taken back without touching my other apps | Supabase, Settings, API Keys, **Secret keys**. It starts with `sb_secret_` | **yes** |
| `GMAIL_USER` | the address that sends the codes | the Gmail account | no |
| `GMAIL_APP_PASSWORD` | lets the API send with this address. 16 letters, the spaces do not matter. It needs 2-Step Verification | [Google app passwords](https://myaccount.google.com/apppasswords). Make a new one with the name "Life Pulse" | **yes** |
| `CRON_SECRET` | Vercel sends it with the nightly cleanup, so nobody else can start that. At least 16 characters | `openssl rand -hex 32` | **yes** |

What happens when some are missing:

- **Only one of a pair** (`SUPABASE_...`, `GMAIL_...`): the API does not start, and the log says `These settings are missing or wrong:` with the name.
- **Both of a pair, or `CRON_SECRET`:** the API starts, and everything else works. The log says `These parts are not set up yet` with the names. Accounts then answer "This part of Life Pulse is not set up yet". The demo works without them, except for photos.

A setting only counts after the next deployment.

### 4. Put it live

1. In Vercel, open **Deployments** and find the newest one of the branch `rebuild`.
2. Open its menu (…) and choose **Promote to Production**.

### 5. Check it

On `https://life-pulse-web.vercel.app`. Use an email address of your own that has no login in my other apps, and a second one that has.

| Step | Expected |
|---|---|
| Open `/api/health` | `"status":"ok"` and `"database":"postgres"` |
| Look into the log of the function | **no** line `These parts are not set up yet` |
| Open `/`, press **Try the demo** | "Good ..., Nadia" within a few seconds, and a black bar that says until when the demo is open |
| Settings, **Add a photo** | the photo appears round. In Supabase, Storage, the bucket `life-pulse` has one file |
| Settings, theme **Dark**, then reload | the page stays dark, without a white flash |
| **Leave the demo** | the first page says that the data is deleted. The file in the bucket is gone after a few seconds |
| **Sign up** with the new address | an email from "Life Pulse" with 6 numbers comes within a minute. Please look if it is in the spam folder |
| Type the code, choose a password | "Good ..., your name" |
| **Log out**, then **Log in** with a wrong password | "The email or the password is wrong." Then with the right one, and you are in |
| **Sign up** with the address that has a login already | the page looks exactly the same. The email says "You have a login already". The code logs you in, and the password of my other apps still works there |
| **Forgot your password?** with the new address | a second email. After the new password, other browsers are logged out |
| Settings, **Download my data** | a file with your profile and photo |
| Settings, **Delete account** with the new address | "Everything that you had in Life Pulse is deleted." In Supabase, Authentication, the login is still there. That is right |
| Vercel, **Settings > Cron Jobs** | five jobs. Press **Run** at `/api/tasks/nightly`. The log says `Nightly cleanup` with the numbers of what was removed. A second run on the same day does nothing |
| Open `/api/tasks/nightly` in the browser | 403, `"code":"not_allowed"` |

The same for the phone app is in [PHONES.md](PHONES.md).

### If something does not work

| What happens | Why |
|---|---|
| Every `/api` address fails, the web app opens | A setting is wrong, or only one of a pair is there. The log names it, never with a value |
| `/api/health` answers 503 with `unavailable`, or the demo says that the server has a problem | Step 2 is missing, or the database does not answer. The log has the code of the error |
| "This part of Life Pulse is not set up yet" | One of the pairs is missing, or it was added after the last deployment |
| No email comes | The log says `Background task failed` with `send ...` and the answer of Gmail. Code 535 means that the app password is wrong |
| A photo cannot be saved | The bucket is missing, or the secret key belongs to another project |

If the new version has to go away again, use **Instant Rollback** in Vercel. The new tables do not disturb the older version.

## Phones

[PHONES.md](PHONES.md) has the steps for Expo Go on both phones, for the APK and for a Mac with Xcode. For Expo Go on an iPhone, a free Expo account is needed.

The APK is in the newest green run of the workflow **Android**, as `life-pulse-test-phones.apk`. It asks the live site.

The full phone tests are started by hand. The button for it shows up on GitHub only when the files are on `main`, so until then:

```bash
gh workflow run android.yml --ref rebuild
gh workflow run ios.yml --ref rebuild
```

After a failure, only the stories that failed can run again. The names are the ones of the files in `mobile/tests`:

```bash
gh workflow run ios.yml --ref rebuild -f stories="accounts phone-parts"
```

Free Macs are rare at GitHub on some days. When a run ends after 15 minutes with "The job was not acquired by Runner", nothing is wrong with the app. Start it again.

## All settings

| Name | Where | What it is | Secret |
|---|---|---|---|
| `DATABASE_URL` | Vercel | the address of the database for the running API, with port **6543** | **yes** |
| `DATABASE_CA_CERT` | Vercel | the certificate of the database, as one line or several | no |
| `SECRET_KEY` | Vercel | hides emails, codes and addresses of visitors in the database. Never change it | **yes** |
| `DATABASE_MAX_CONNECTIONS` | nowhere, 3 without it | how many connections one copy of the API may open | no |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `CRON_SECRET` | Vercel | see above | see above |
| `MIGRATION_DATABASE_URL` | `backend/.env` on the computer | the database for `npm run migrate`, port 5432 | **yes** |
| `PORT` | `backend/.env` on the computer | port of the API, 3001 without it | no |
| `EXPO_PUBLIC_API_URL` | terminal | another API for a test of the phone app | no |

## What the first version showed

Measured from Bangladesh on 30 December 2026. The API runs in `sin1`, Singapore.

| When | First byte after |
|---|---|
| first answer after about 50 quiet minutes, so the API had to start | 2.2 s |
| the next six | 0.22 to 0.39 s, the middle one 0.26 s |
| ten answers soon after a deployment, on a slower connection | the middle one 0.85 s |

These numbers are without a database. Please measure once more with it, if that has not happened yet: the first answer after an hour without any request, and ten after that.

```bash
for i in 1 2 3 4 5 6 7 8 9 10; do
  curl -s -w '  first byte after %{time_starttransfer} s\n' https://life-pulse-web.vercel.app/api/health
done
```

`uptimeSeconds` near 0 means that this answer had to start the API first.

## About the test APK

It is signed with the test key that every new React Native project has. So it is only for testing. The release gets its own key in the last phase, and then the test app has to be removed from the phone once, because Android does not mix two keys.
