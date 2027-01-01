# Handover

For the person who deploys. This file and `PROGRESS.md` are removed before the merge into `main`.

The site is online at [life-pulse-web.vercel.app](https://life-pulse-web.vercel.app). In Vercel, the production branch is `main` and stays so until the final merge. `main` still has the old app. So the branch `rebuild` is put live **by hand, at the end of each phase**.

## Now: groups and chat

New are one SQL file for the shared Supabase project, two settings in Vercel, and two migrations. No new account and no new bucket. Please keep this order, and put the new version live **last**.

### 1. The two rules for live messages

1. Open the shared project in Supabase, and there the **SQL Editor**.
2. Copy the whole file [backend/database/realtime.sql](../backend/database/realtime.sql) into it and run it. It says "Success. No rows returned".

Both rules are only about channels whose name starts with `life-pulse:`. A second run does no harm. The tests run this file twice on a real Realtime server, and a normal channel with `postgres_changes`, like the one of the other app, still gets its rows after that. The last lines of the file say how to take it back.

### 2. Two settings in Vercel

For **Production**. Both come from the shared project in Supabase.

| Name | Where to find it | Secret |
|---|---|---|
| `SUPABASE_JWT_SECRET` | Settings, JWT Keys, "Legacy JWT secret" | **yes** |
| `SUPABASE_PUBLISHABLE_KEY` | Settings, API Keys, the publishable key | no |

Nothing has to be added, rotated or revoked in Supabase. Please add both or none: with only one of them, the API does not start and the log names the missing one. Without both, it starts and the chat works, but new messages come every 15 seconds and not at once.

### 3. The new tables

From a fresh copy of the branch `rebuild`, with the same `backend/.env` as last time:

```bash
npm ci
npm run migrate --workspace backend
```

It says `Done: 0006-groups, 0007-chat`. A second run says that everything was already up to date. It makes the tables for groups, members, invite links, messages, reactions and blocked people, and adds columns for shared projects. All of it is in the schema `life_pulse`, and nothing that a person has written is changed.

The version that is live now keeps working with these tables. This was tried with a real Postgres: reading, writing, the phone, the demo, a new account, the nightly cleanup and deleting an account.

### 4. Put it live after that

1. In Vercel, open **Deployments** and find the newest one of the branch `rebuild`. Its commit is the one in the report.
2. Open its menu (…) and choose **Promote to Production**.

An installed APK from before keeps working with the new version. It shows no groups.

### 5. Check it on the web

On `https://life-pulse-web.vercel.app`, with your own account in one browser, and a second account in another browser or a private window. A sign-up with an email address that was never used is a good second account.

| Step | Expected |
|---|---|
| Open `/api/health` | `"status":"ok"` and `"database":"postgres"` |
| Log in with your own account from before | everything is as it was. **Groups** is empty. In the settings, "Sample data" can add two sample groups |
| **Groups**, **Make a group**, then **Make a link** | a link and a code. It says until when it works |
| Open the link with the second account | the name of the group and how many people are in it, and nothing else. Then **Join** |
| Open the chat on both, and write | the message is on the other page at once, and "is typing" before it. After a quiet night, the first minute can take 15 seconds for each message, and then it gets fast by itself |
| Send a photo, answer a message, react to one, change one and delete one | the other page shows each of them at once |
| On the page of the group: **New project**, add a to-do and give it to the other person | it is on To-dos, Home and the calendar of this person, and not on yours |
| As the owner, **Remove** the other person while their chat is open | their page says that the chat is over for them. The link does not let them in again, until you tap **Allow again** |
| **Report** a message of somebody else | one email comes to the address in `GMAIL_USER`. The same message a second time sends none |
| **Block** somebody, and take it back in Settings, **Blocked people** | their messages are gone, and come back |
| **Try the demo** in a private window, **Groups** | two groups with sample people. Write "Thank you", and after some seconds one of them answers. The page says that the answers are ready-made |
| In the demo: make a group, make a link, and open it in a new tab of the same browser | "Join as a guest" with only a name. The two tabs stay two people and can chat |

### 6. Check it on a phone

In Expo Go or with the newest APK ([PHONES.md](PHONES.md)), with your own account. The second account stays open on the website.

| Step | Expected |
|---|---|
| **Groups**, open the group, and chat with the website | both see everything at once |
| Turn on the flight mode, write a message | "Waits for the internet" below it |
| Close the app completely and open it again, still in flight mode | the newest 50 messages and the waiting one are there |
| Write something on the website, then turn off the flight mode | the phone gets it, and the waiting message is on the website once |
| In flight mode, add a to-do to a shared project, and turn off the flight mode | it is on the website |
| Open the link of a demo group: **Groups**, **Join with a code** | "Please open its link in a browser." Guests join on the web only |

### Good to know

- **A removed person** hears nothing more of the chat at once. An address of a photo that they have opened before works for 5 more minutes at most.
- **Limits:** 20 groups for each person, 10 people in a group, 500 messages a day for each person and 5,000 for everybody, 30 photos a day, 5 reports a day for each person and 10 for everybody, and 200 blocked people. A chat keeps its newest 2,000 messages and 200 photos. All numbers are in [limits.ts](../backend/src/limits/limits.ts).
- **Storage:** all photos together may use 300 MB, and the tables 150 MB. Before one of them is full, the chat says so. Then only new photos or new messages stop, and everything else works.
- **Live messages:** at most 40,000 deliveries a day. After that, the chat gets slower and does not stop.

### If something does not work

| What happens | Why |
|---|---|
| Every `/api` address fails, the web app opens | A setting is wrong, or only one of a pair is there. The log names it, never with a value |
| `/api/health` answers 503 with `unavailable`, or the demo says that the server has a problem | Step 3 is missing, or the database does not answer. The log has the code of the error |
| "This part of Life Pulse is not set up yet" | One of the pairs is missing, or it was added after the last deployment |
| No email comes | The log says `Background task failed` with `send ...` and the answer of Gmail. Code 535 means that the app password is wrong |
| The chat says "Live messages are off right now." | The two settings of step 2 are missing, or they were added after the last deployment. Or the free limit for today is used up, and then it is back tomorrow |
| New messages come only after 15 seconds, and the chat says nothing | Step 1 is missing, or the secret belongs to another project. The log of Supabase Realtime then says `Unauthorized` or `JwtSignatureError` |
| A photo cannot be saved | The bucket is missing, or the secret key belongs to another project |

If the new version has to go away again, use **Instant Rollback** in Vercel. The new tables do not disturb the older version. It shows no groups, and a shared project is hidden until the new version is back. If the owner of a group deletes their account in that time, the group has no owner afterwards.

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
gh workflow run android.yml --ref rebuild -f stories="plans habits-money" -f older_app=53138434768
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
| `SUPABASE_JWT_SECRET` | Vercel | signs the passes for live messages. A pass is for one person, lasts 10 minutes and only lets them listen | **yes** |
| `SUPABASE_PUBLISHABLE_KEY` | Vercel | opens the connection for live messages. The apps get it from the API | no |
| `GMAIL_USER` | Vercel | the address that sends the codes, and gets the reports | no |
| `GMAIL_APP_PASSWORD` | Vercel | lets the API send with this address | **yes** |
| `CRON_SECRET` | Vercel | comes with the nightly cleanup, so nobody else can start that | **yes** |
| `MIGRATION_DATABASE_URL` | `backend/.env` on the computer | the database for `npm run migrate`, port 5432 | **yes** |
| `PORT` | `backend/.env` on the computer | port of the API, 3001 without it | no |
| `EXPO_PUBLIC_API_URL` | terminal | another API for a test of the phone app | no |

Only one of a pair (`SUPABASE_URL` and `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET` and `SUPABASE_PUBLISHABLE_KEY`, or the two of `GMAIL_...`): the API does not start, and the log names the missing one. Both of a pair, or `CRON_SECRET`: the API starts, and only this part answers "not set up yet". For live messages, the chat then asks every 15 seconds. A setting counts after the next deployment.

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
