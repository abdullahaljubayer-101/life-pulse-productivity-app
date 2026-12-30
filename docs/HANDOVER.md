# Handover

For the person who deploys. This file and `PROGRESS.md` are removed before the merge into `main`.

The site is online at [life-pulse-web.vercel.app](https://life-pulse-web.vercel.app). In Vercel, the production branch is `main` and stays so until the final merge. `main` still has the old app. So the branch `rebuild` is put live **by hand, at the end of each phase**.

## Now: connect the database, then put `rebuild` live

Do it in this order. From this version on, **the live API does not start without its settings**. The web app would open, but every address under `/api` would fail.

### 1. Make the role and the schema, once

1. Make a password: `openssl rand -hex 32`. Keep it in the password manager.
2. Open [backend/database/setup.sql](../backend/database/setup.sql), put the password where it says `CHANGE_ME`, and run it in the **SQL Editor** of the shared Supabase project. Do not save the password in the repo.

It makes the role `life_pulse_app` and the schema `life_pulse`, and touches nothing else.

### 2. Make the tables

1. In Supabase, open the **Database settings** and download the server root certificate.
2. Press **Connect** and copy the address of the pooler. Copy it, because it cannot be worked out from the region.
3. In a clone of the branch `rebuild`, copy `backend/.env.example` to `backend/.env` and fill in two lines. The user is `life_pulse_app.` and then the reference of the project:

   ```bash
   MIGRATION_DATABASE_URL=postgresql://life_pulse_app.<project-ref>:<password>@<pooler-host>:5432/postgres
   DATABASE_CA_CERT="-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----"
   ```

   This prints the certificate as one line: `awk '{printf "%s\\n", $0}' <file>`

4. Run `npm ci` and then `npm run migrate --workspace backend`. It says `Done: 0001-foundation`. A second run says that everything was already up to date.

### 3. Settings in Vercel

In **Settings > Environment Variables**, for **Production**:

| Name | What it is | Where to get it | Secret |
|---|---|---|---|
| `DATABASE_URL` | the address of the database for the running API. Same as above, but with port **6543** | Supabase, Connect | **yes** |
| `DATABASE_CA_CERT` | the certificate, as one line or several | Supabase, Database settings | no |
| `SECRET_KEY` | hides the addresses of visitors in the database, at least 32 characters | `openssl rand -hex 32` | **yes** |
| `DATABASE_MAX_CONNECTIONS` | how many connections one copy of the API may open. 3 without it. Leave it out | - | no |

`PORT` is set by Vercel. `MIGRATION_DATABASE_URL` stays on the computer and does not belong in Vercel.

Previews of the branch have no settings, so their `/api` does not answer. That is fine, and keeps the live database away from them.

### 4. Put it live

1. In Vercel, open **Deployments** and find the newest one of the branch `rebuild`.
2. Open its menu (…) and choose **Promote to Production**. Vercel builds it again with the settings for Production.
3. Check these addresses on `https://life-pulse-web.vercel.app`:

   | Address | Expected |
   |---|---|
   | `/` | a big blue block with the logo, "Life Pulse", and the button "Look around" |
   | `/home` | the coloured blocks, and "The server is ready." It must **not** say "It keeps its data only in memory" |
   | `/todos`, `/money`, `/design` | the pages. A reload of the browser stays on the page |
   | `/api/health` | `{"status":"ok","database":"postgres","uptimeSeconds":...}` |
   | `/api/docs` | the Swagger page with colours and one route |
   | `/api/unknown` | 404 as JSON, with `"code":"not_found"` |
   | `/some/page` | the web app says "This page does not exist" |

4. Look at **Settings > Cron Jobs**: there are four calls of `/api/health` a day. They keep the free database awake.
5. Look at all pages in Safari on an iPhone and in Chrome on a computer, in the light and the dark theme.

### If something does not work

| What happens | Why |
|---|---|
| Every `/api` address fails, the web app opens | A setting is missing or wrong. The log of the function says `These settings are missing or wrong:` with the names, never with a value |
| `/api/health` answers 503 with `unavailable` | The database does not answer, or step 2 is missing. The log has the code of the error |

If the new version has to go away again, use **Instant Rollback** in Vercel. The new table does not disturb the older version.

## Phones

[PHONES.md](PHONES.md) has the steps for Expo Go on both phones, for the APK and for a Mac with Xcode. For Expo Go on an iPhone, a free Expo account is needed.

The APK is in the newest green run of the workflow **Android**, as `life-pulse-test-phones.apk`. It asks the live site.

The full phone tests are started by hand. The button for it shows up on GitHub only when the files are on `main`, so until then:

```bash
gh workflow run android.yml --ref rebuild
gh workflow run ios.yml --ref rebuild
```

## All settings

| Name | Where | What it is | Secret |
|---|---|---|---|
| `DATABASE_URL`, `DATABASE_CA_CERT`, `SECRET_KEY`, `DATABASE_MAX_CONNECTIONS` | Vercel | see above | see above |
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

These numbers are without a database. Please measure once more with it: the first answer after an hour without any request, and ten after that.

```bash
for i in 1 2 3 4 5 6 7 8 9 10; do
  curl -s -w '  first byte after %{time_starttransfer} s\n' https://life-pulse-web.vercel.app/api/health
done
```

`uptimeSeconds` near 0 means that this answer had to start the API first.

## About the test APK

It is signed with the test key that every new React Native project has. So it is only for testing. The release gets its own key in the last phase, and then the test app has to be removed from the phone once, because Android does not mix two keys.
