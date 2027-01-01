# Security

How accounts are protected, in short. The code is in [backend/src/auth](../backend/src/auth) and [backend/src/sessions](../backend/src/sessions).

## Limits that do not hit the wrong person

Many phones in one mobile network can share one address, so a limit for a network alone would stop people who did nothing. And a limit for an email alone would let a stranger lock somebody out. That is why there are several counters, and all are in one file, [limits.ts](../backend/src/limits/limits.ts).

| Counted | Log in | Codes by email |
|---|---|---|
| this email on a device where it was used before | 10 in 15 minutes | 5 an hour |
| this email from one network, on a new device | 10 in 15 minutes | 8 a day |
| this email from all new devices together | 50 an hour | 20 a day |
| one network with all emails, on new devices | 300 in 15 minutes | 50 a day |
| everybody together | - | 130 a day, at most 90 for new accounts |

All emails together are 150 a day. A report of a message is one of them, so there are at most 5 a day for each person and 10 for everybody. The 130 codes always have their place, whatever somebody reports.

- **A known device has its own counter.** After each log-in, the device gets a signed token that says "this email was used here before". It opens nothing. It only means that a stranger cannot use up the tries of this device ([the idea is from OWASP](https://owasp.org/www-community/Slow_Down_Online_Guessing_Attacks_with_Device_Cookies)).
- **One stranger cannot use up the counter for all new devices**, because the counter for one network stops them first. Somebody with many networks could. Then the person can still log in on every device that they have used before, and on a new one after an hour.
- A code has 5 tries, and only the device that asked for it can use them.
- The counters are in the database, and the names of them are hashes. Nobody can read an email or an address there.

## Nobody can find out who has an account

- Sign-up and "Forgot your password?" always give the same answer, also at a limit. Only the email itself says if there is a login already.
- The email is sent after the answer. So the time does not depend on what was found.
- A wrong password and an unknown email give the same answer, after at least 0.7 seconds.

## The login is shared with my other apps

- A sign-up changes no password. Somebody with a login from another app is in after the code, and their password stays.
- A login whose email was never confirmed opens nothing. Whoever proves the email gets it, with a new password.
- A new password counts for all apps. The pages and the emails say so.
- "Log out on all devices" and "Delete my account" only touch Life Pulse.

## What is on the phone

- The plans are in one file, and it belongs to one person. Logging out and the end of a demo delete it, also without internet.
- When a login ends by itself, everything is removed apart from the changes that were not sent. What is removed is overwritten in the file, and not only marked as free. The log-in page says how many changes wait, and nothing else.
- The newest 50 messages of each chat are in this file too. They go when the person is not in the group any more, and with the login. Only messages that were not sent yet wait for the same person.
- The API answers with the plans of the token that asks. A change can only touch rows of this person, so a changed app cannot reach others. Tests try it with the ids of other people.
- The key of the session is not in this file but in the safe store of the phone. After a log-out without internet, the old key stays there only until the login is also ended on the server.

## Chats

- Somebody who was removed or has left gets nothing of the group any more, from the next request on. The live channel gets a new name at this moment.
- A photo has an address that works for 5 minutes. So an address from before stops to work 5 minutes later at the latest, and there is no new one.
- A locked account (see [HANDOVER.md](HANDOVER.md)) is logged out everywhere and gets no new session. Only the person with the password of the database can lock one. There is no page and no route for it.

## Sessions

- The database has only the hash of a token. A session ends after 30 quiet days, and each person has 20 at most.
- A guest of a demo has a second cookie of the same kind, and the two never mix. The header `X-Session` only says which one counts, and gives no right.
- The web app keeps the token in a cookie that JavaScript cannot read. The phone app keeps it in the secure store. One kind does not work the other way.
- Everything that changes something needs a header that another site cannot send, and the browser has to say that the request comes from this site.
- Every route is closed until it is marked as public. So a forgotten line closes a door and does not open one.
