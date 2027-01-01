# Handover

For the person who deploys. This file and `PROGRESS.md` are removed before the merge into `main`.

The site is online at [life-pulse-web.vercel.app](https://life-pulse-web.vercel.app). In Vercel, the production branch is `main` and stays so until the final merge. `main` still has the old app. So the branch `rebuild` is put live **by hand, at the end of each phase**.

## Now: the phone app without internet

Nothing new is needed: no setting, no key, no account and no bucket. There is one migration, `0005-sync`. **Do it before the new version goes live.**

### 1. The new tables

From a fresh copy of the branch `rebuild`, with the same `backend/.env` as last time:

```bash
npm ci
npm run migrate --workspace backend
```

It says `Done: 0005-sync`. A second run says that everything was already up to date. It makes three small tables for the phone (`sync_counters`, `sync_changes`, `sync_deletions`), adds a few columns to the tables of the plans, and gives each row a number. All of it is in the schema `life_pulse`. Nothing that a person has written is changed.

### 2. Put it live after that

1. In Vercel, open **Deployments** and find the newest one of the branch `rebuild`. Its commit is the one in the report.
2. Open its menu (…) and choose **Promote to Production**.

Between the two steps, the old version works as before. An installed APK from before also keeps working with the new version.

### 3. Check it on the web

On `https://life-pulse-web.vercel.app`.

| Step | Expected |
|---|---|
| Open `/api/health` | `"status":"ok"` and `"database":"postgres"` |
| Log in with your own account from before | to-dos, projects, habits and money are as they were |
| Leave an old demo, and open a new one with **Try the demo** | Home, To-dos, Habits and Money are filled. The money of this month depends on the day: ৳420 on the 1st, and up to ৳14,350 late in the month |
| Add, change, tick off and delete a to-do, and reload | everything stays |

### 4. Check it on a phone

In Expo Go or with the newest APK ([PHONES.md](PHONES.md)), with your own account, and with the website open next to it.

| Step | Expected |
|---|---|
| Log in, and wait until Home is there. Turn on the flight mode | above the bar at the bottom it says "No internet." |
| Add a to-do, tick off a habit, add 250 as spending, and change the name of a to-do | all of it shows at once, and the bar says "No internet. 4 changes wait." |
| Close the app completely, switch the phone off and on, and open the app, still in flight mode | everything is there, and the 4 changes still wait |
| On the website, give the same to-do a high priority | - |
| Turn off the flight mode | the bar goes away after some seconds. On the phone and on the website, the to-do has the new name **and** the high priority. The spending is there once |
| Flight mode on, add a to-do, then Settings, **Log out** | "1 change is not sent yet. If you log out now, it is lost." Tap **Stay** |
| On the website: Settings, **Log out on all devices**. Then turn off the flight mode of the phone | the log-in page says "1 change is waiting on this phone. Log in again to send it." Log in, and the to-do is there, also on the website |
| Open the demo, turn on the flight mode, tap **Leave the demo** | the first page. Nothing of the demo is left |

The page "Not saved" only comes when the server refuses something. To see it: in flight mode, add a habit on the phone. Meanwhile, add habits on the website until it says that there is room for 20. Then turn off the flight mode. The phone says "1 change could not be saved.", and a tap shows why.

### If something does not work

| What happens | Why |
|---|---|
| Every `/api` address fails, the web app opens | A setting is wrong, or only one of a pair is there. The log names it, never with a value |
| `/api/health` answers 503 with `unavailable`, or the demo says that the server has a problem | Step 1 is missing, or the database does not answer. The log has the code of the error |
| "This part of Life Pulse is not set up yet" | One of the pairs is missing, or it was added after the last deployment |
| No email comes | The log says `Background task failed` with `send ...` and the answer of Gmail. Code 535 means that the app password is wrong |
| The phone says "The server has a problem." for longer than a minute, and the web works | The migration `0005-sync` is missing. The log has the code of the error. Nothing on the phone is lost |
| A photo cannot be saved | The bucket is missing, or the secret key belongs to another project |

If the new version has to go away again, use **Instant Rollback** in Vercel. The new tables do not disturb the older version.

## A reported message

A report comes as an email to the address in `GMAIL_USER`. It has the text of the message, who has written it, who has reported it, and the ids for these commands. They run on the computer, with the same `backend/.env` as `npm run migrate`:

```bash
npm run moderate --workspace backend -- show <id of the group> <id of the message>
npm run moderate --workspace backend -- delete-message <id of the group> <id of the message>
npm run moderate --workspace backend -- lock <id of the person>
npm run moderate --workspace backend -- unlock <id of the person>
```

- Each one first shows the message or the person, and what will happen. Nothing is done before you type `yes`.
- `show` changes nothing. For a message with a photo, it gives a link that works for 5 minutes. For this it also needs `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `backend/.env`.
- `delete-message` takes away the text and the photo for everybody. "Deleted message" stays in its place. Nobody can bring it back. The file of the photo goes with the next cleanup, at night at the latest.
- `lock` logs the person out on all devices, and they cannot log in again. Nothing of theirs is deleted, and their messages stay. `unlock` opens the account again.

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
gh workflow run ios.yml --ref rebuild -f stories="plans phone-parts"
```

An APK from before has to work with the new API too. This takes the app of an older run, with the number from its address, and uses it with the API of the branch:

```bash
gh workflow run android.yml --ref rebuild -f stories="plans habits-money" -f older_app=53048928452
```

Free Macs are rare at GitHub on some days. When a run ends after 15 minutes with "The job was not acquired by Runner", nothing is wrong with the app. Start it again.

## All settings

| Name | Where | What it is | Secret |
|---|---|---|---|
| `DATABASE_URL` | Vercel | the address of the database for the running API, with port **6543** | **yes** |
| `DATABASE_CA_CERT` | Vercel | the certificate of the database, as one line or several | no |
| `SECRET_KEY` | Vercel | hides emails, codes and addresses of visitors in the database. Never change it | **yes** |
| `DATABASE_MAX_CONNECTIONS` | nowhere, 3 without it | how many connections one copy of the API may open | no |
| `SUPABASE_URL` | Vercel | the address of the shared project, `https://<project-ref>.supabase.co` | no |
| `SUPABASE_SECRET_KEY` | Vercel | opens the login list and the photos | **yes** |
| `GMAIL_USER` | Vercel | the address that sends the codes | no |
| `GMAIL_APP_PASSWORD` | Vercel | lets the API send with this address | **yes** |
| `CRON_SECRET` | Vercel | comes with the nightly cleanup, so nobody else can start that | **yes** |
| `MIGRATION_DATABASE_URL` | `backend/.env` on the computer | the database for `npm run migrate`, port 5432 | **yes** |
| `PORT` | `backend/.env` on the computer | port of the API, 3001 without it | no |
| `EXPO_PUBLIC_API_URL` | terminal | another API for a test of the phone app | no |

Only one of a pair (`SUPABASE_...`, `GMAIL_...`): the API does not start, and the log names the missing one. Both of a pair, or `CRON_SECRET`: the API starts, and only this part answers "not set up yet". A setting counts after the next deployment.

The bucket for photos was made once with [backend/database/bucket.sql](../backend/database/bucket.sql).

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
