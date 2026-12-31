# Handover

For the person who deploys. This file and `PROGRESS.md` are removed before the merge into `main`.

The site is online at [life-pulse-web.vercel.app](https://life-pulse-web.vercel.app). In Vercel, the production branch is `main` and stays so until the final merge. `main` still has the old app. So the branch `rebuild` is put live **by hand, at the end of each phase**.

## Now: habits, money and Home

Nothing new is needed: no setting, no key, no account and no bucket. There is one migration, `0004-habits-money`. **Do it before the new version goes live, and put the new version live right after it.**

### 1. The new tables

From a fresh copy of the branch `rebuild`, with the same `backend/.env` as last time:

```bash
npm ci
npm run migrate --workspace backend
```

It says `Done: 0004-habits-money`. A second run says that everything was already up to date. It makes the tables for habits, their days, money entries and budgets. Each account that is there already gets the categories for money: Food, Rent, Transport, Fun, Phone and internet, and Salary. It changes nothing else.

### 2. Put it live, right after that

1. In Vercel, open **Deployments** and find the newest one of the branch `rebuild`. Its commit is the one in the report.
2. Open its menu (…) and choose **Promote to Production**.

Between the two steps, the old version works, with two small flaws. It shows the categories for money in the list for to-dos too. And somebody who signs up in these minutes gets no categories for money. They can add them in the settings.

### 3. Check it

On `https://life-pulse-web.vercel.app`. A demo that was open before has no habits and no money: leave it and open a new one.

| Step | Expected |
|---|---|
| Open `/api/health` | `"status":"ok"` and `"database":"postgres"` |
| **Try the demo** | Home shows the to-dos of today, "Read 20 minutes" with 12 days, ৳5,650 left to spend, and "Cox's Bazar trip" with 6/10 |
| Tick off a to-do on Home | the number goes up at once, and stays after a reload |
| **Habits**: tap **Add one** at "Drink 8 glasses" as fast as you can, five times | 11 of 8 glasses. The same after a reload |
| **Mark done** at "Read 20 minutes" | 13 days in a row, and the longest streak on its page stays 21 |
| On its page, **Stop the habit**, then **Start the habit again** | the streak begins again, and the longest one is still there |
| **Money, Add spending or income**: 250 for Food | ৳5,400 left |
| **Change the budget** to 14000 | "৳600 over budget", also on Home. The month before still has ৳20,000 |
| Settings, another currency | the hint says before that nothing is converted. Money shows nothing, and says that there are entries in Bangladeshi taka. Back to taka, everything is there again |
| **Calendar**, today | the habits that are done, and the money of the day |
| **Search** for "bus" | "Bus fare" and "Bus card" |
| Log in with your own account from before | it is as it was, with no habits and no money. The button for samples in the settings adds only the parts without samples |
| **Remove the sample data** | the samples are gone from the numbers of money too, and your own entries stay |

On a phone, in Expo Go or with the newest APK ([PHONES.md](PHONES.md)):

| Step | Expected |
|---|---|
| Add a habit with a reminder a few minutes from now, close the app and wait | the reminder comes at its minute. A tap opens the habit |
| Add another one, and tick it off before its time | no reminder comes today |
| Look at Home, Habits and Money in the light and the dark theme | the same numbers as on the web |

### If something does not work

| What happens | Why |
|---|---|
| Every `/api` address fails, the web app opens | A setting is wrong, or only one of a pair is there. The log names it, never with a value |
| `/api/health` answers 503 with `unavailable`, or the demo says that the server has a problem | Step 1 is missing, or the database does not answer. The log has the code of the error |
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
gh workflow run ios.yml --ref rebuild -f stories="plans phone-parts"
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
