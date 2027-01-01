# API

The live reference is made from the code, at `/api/docs`. This page is the plan for it.

## Who may do what

"Visitor" is somebody without a session. A demo person has the same rights as a user, but only inside the own visit.

| | Visitor | Demo | User | Group member | Group owner |
|---|---|---|---|---|---|
| Landing page, `/get`, start the demo, sign up, sign in | yes | yes | yes | | |
| Own to-dos, projects, habits, money, calendar, search, settings | no | yes | yes | | |
| Things of somebody else | no | no | no | no | no |
| Change the password, get emails, log out on all devices | no | explained, and the emails are shown | yes | | |
| Delete the account | no | leaves the demo | yes | | |
| Make a group, join with a code | no | own visit only | yes | | |
| See the group, its people, to-dos, chat and photos | no | | | yes | yes |
| Write, reply, react. Change or delete the own message | no | | | yes | yes |
| Delete a message of somebody else | no | | | no | yes |
| Add, change, assign and finish group to-dos | no | | | yes | yes |
| Delete a group to-do | no | | | the ones they added | yes |
| Share an own project, and delete it later | no | | | yes | yes |
| Stop sharing a project | no | | | the ones they shared | yes, it goes back to who has shared it |
| Start or join a call | no | | | yes | yes |
| Share the invite link | no | | | yes | yes |
| End the invite link, remove a member or let one come back, rename or delete the group | no | | | no | yes |
| Leave the group | no | | | yes | after giving it to somebody else |
| Buy Pro (test mode) | no | yes | yes | | |

A guest of a demo visit reads and writes in the chat of that one group, and adds, changes and ticks the to-dos of its shared projects. Every other route answers `demo_limited`: a route is closed for guests until it says otherwise, and a test goes through all of them. The web app sends `X-Session: guest` for a guest, see [ARCHITECTURE.md](ARCHITECTURE.md).

There are no admin pages. Nobody, not even I, can read the to-dos, money or messages of people in the app.

## Routes

All start with `/api`. Lists have pages, and everything that changes data has a rate limit.

| Part | Routes |
|---|---|
| Accounts | `POST /auth/sign-up`, `/auth/sign-up/confirm`, `/auth/sign-in`, `/auth/forgot`, `/auth/reset`, `/auth/sign-out`, `/auth/sign-out-everywhere` |
| Profile | `GET /session` (who is logged in, or nobody), `GET, PATCH /me`, `PUT, DELETE /me/photo`, `PUT /me/password`, `GET /me/export`, `POST /me/delete`, `GET, POST, DELETE /me/sample-data` |
| Demo | `POST /demo`, `GET /demo/emails`, `POST /demo/join` (with the code and a name, makes a guest). Leaving the demo is `POST /auth/sign-out`, for a guest too |
| To-dos | `GET, POST /todos`, `GET, PATCH, DELETE /todos/:id`, `PUT, DELETE /todos/:id/done`, `PATCH /todos/:id/steps/:stepId`. All steps are part of the to-do and are changed with it |
| Projects | `GET, POST /projects`, `GET, PATCH, DELETE /projects/:id`. `DELETE` takes `?todos=keep` or `?todos=delete`. `PUT /projects/:id/group` shares a project with a group, and `DELETE` of it gives the project back |
| Habits | `GET, POST /habits`, `GET, PATCH, DELETE /habits/:id`, `PUT /habits/:id/days/:day` (done or not), `POST /habits/:id/days/:day/taps` (one more or one less) |
| Money | `GET /money/months/:month` (everything about one month), `POST /money/entries`, `GET, PATCH, DELETE /money/entries/:id`, `PUT /money/budgets/:month` |
| Categories | `GET, POST /categories`, `PATCH, DELETE /categories/:id`, for to-dos, spending and income |
| Overview | `GET /calendar?from=&to=` (62 days at most), `GET /search?text=`, `GET /home` |
| Phone without internet | `POST /sync` (sends what has waited, and gets everything that is new) |
| Groups | `GET, POST /groups`, `GET, PATCH, DELETE /groups/:id`, `POST /groups/:id/leave`, `DELETE /groups/:id/members/:memberId` (remove somebody), `DELETE /groups/:id/removed/:memberId` (let them come back), `PUT, DELETE /groups/:id/invite` |
| Invite links | `GET /invites/:code` (without a login: only the name and the number of people), `POST /invites/join` |
| Chat | `GET /chats` (how many are new in each group, the last message, and whom the person has blocked), `GET, POST /groups/:id/messages`, `PATCH, DELETE /groups/:id/messages/:messageId`, `PUT, DELETE /groups/:id/messages/:messageId/reactions/:emoji`, `PUT /groups/:id/read`, `POST /groups/:id/channel`, `POST /groups/:id/typing`, `POST /groups/:id/seen`, `POST /groups/:id/sample-answer` (only in a sample group) |
| Block and report | `PUT, DELETE /blocks/:personId`, `POST /groups/:id/messages/:messageId/report` |
| Photos in a chat | `POST /groups/:id/photos`, `GET /groups/:id/photos/:photoId` (an address that works for 5 minutes) |
| Calls | `POST /groups/:id/calls`, `POST /calls/:id/join`, `POST /calls/:id/leave`, `POST /webhooks/livekit` |
| Notifications | `GET /notifications`, `PUT /notifications/read`, `GET, PATCH /notifications/choices`, `POST, DELETE /push-targets` |
| Payments | `POST /payments`, `GET /payments`, `GET /payments/:id`, `GET /payments/:id/receipt`, `POST /webhooks/sslcommerz`, `GET /pro`, `GET /reports/:month` |
| System | `GET /health`, `GET /tasks/nightly`, later `GET /version` |

Today the routes for accounts, the profile, the demo, to-dos, projects, habits, money, categories, the overview, the phone without internet, groups, invite links, messages and the system exist, and `/api/docs` shows them. The rest comes with its phase.

- `PUT /todos/:id/done` and `DELETE` of it set a state and do not switch it. So the same request twice does no harm. The same holds for `PUT /habits/:id/days/:day`.
- `POST` of a new to-do, project, habit, money entry or category takes an `id`, which the app chooses once for each form. When the same person sends the same id again, for example because the answer got lost, nothing is added a second time. The thing gets what stands in the form now, and this does not count as a new thing of the day. For an id of somebody else, the answer is the same as for something that is not there. Without an `id`, the API chooses one, for phone apps from before.
- A tap on a counted habit comes with a random number. The API remembers the last ones of each day, so a tap that is sent twice counts once, and five fast taps are five.
- `GET /money/months/:month` and `GET /home` count only the currency that the person uses now. The answer about a month names the other currencies that have entries, and two of them are never added together.
- Amounts are whole numbers of the smallest unit, like poisha.
- `POST /sync` takes at most 100 changes, and answers with one result for each: `saved`, `refused` with the reason in words, or `failed` when the API has a problem. One that is refused does not stop the others. Later changes of a thing that was refused get no result, because they have to wait with it. Each change has a random number, so one that is sent twice counts once. It counts for the moment when it was made, up to 60 days back, and the API corrects a clock that is wrong.
- A group is a list of its own in this answer, next to the one of the person. The phone says for each group how far it is, and the answer has what is new there, the members, and all groups that the person is in now. What the phone has of any other group goes. An app from before groups does not ask for them and gets only what is private. A change that comes late counts for the group that the to-do is in now. If the person cannot see that group any more, a change does nothing, and a new to-do becomes a private one.
- The same answer has every row that is new since the `cursor` of the last one, and the keys of what is gone. `isWhole` means that the phone starts from the beginning. `hasMore` means that it should ask again.
- A group is not there for anybody who is not a member, whatever the request is. What changes the members of a group comes one after the other, so ten people can join at the same moment and the group never gets an eleventh.
- A shared project and its to-dos belong to the group and not to a person. Nobody loses a project that they have brought: only this person can delete it. The owner of the group can stop the sharing, and then it goes back with all its to-dos, also to somebody who has left the group. The same happens with all shared projects when the group is deleted. Only when this person has deleted the account, the owner of the group can delete the project.
- `GET /groups/:id/messages` gives the newest 50, with `?before=` the 50 before a number, and with `?since=` everything that is new or was changed after a change. Every message has a `number`, its place in the group, and a `change`, which goes up with everything that happens in the chat. So after a lost connection, one question brings exactly what was missed. A deleted message keeps its place and loses everything else. A group keeps its newest 2,000 messages and 200 photos. The older ones go at night: `firstNumber` says where the chat starts now, and words stay without their photo. When somebody leaves or deletes the account, every message that looks different after that counts as changed too. A new name of a person does not, because one could stand in thousands of messages: the apps take the names from the members of the group.
- A message that is sent twice with the same id is there once. What the app itself says, like "Rafi has joined", is a message of the kind `notice`. A to-do in the chat is a card, and always shows how the to-do is now.
- `POST /groups/:id/channel` gives the address, the name and a pass for the live channel, or `null` when there are no live messages now. The app hears `message`, `news` (ask what is new), `read`, `typing` and `moved` (ask for the channel again). `POST /groups/:id/seen` is sent once a minute while a chat is on the screen. Its answer has the newest `change`, so the app notices if something did not arrive. An open chat without live messages asks every 15 seconds.
- A block hides messages, photos, reactions, "is typing" and quoted words of a person. The apps do this, and not the API: then it also works without internet, and a live message is the same for everybody. One function in `shared/` does it for both apps. Only the number of new messages and the last one in `GET /chats` leave blocked people out already. What has happened in the group, like "Rafi has left", stays. Nobody learns that they are blocked. Only somebody from an own group can be blocked, also after they have left it.
- A report sends one email with a copy of the message. The same message twice by one person is still one email. In the demo, and for a message of a sample person, the answer has the email and nothing is sent.
- `GET /search` also finds groups by their name. Messages are not searched. `GET /me/export` has for each group what the person has written, the projects that they have shared, and the to-dos that they have added or have to do. What others have written is not in it.
- `GET /projects`, `GET /search` and the deadlines in `GET /calendar` also have the projects of all own groups. `GET /todos`, `GET /home` and the to-dos in `GET /calendar` have only those to-dos of a group that this person should do. All others are on the page of their project.
- A to-do of a group has no category, because each person has other ones. It can go to another project of the same group, but never out of the group.
- An owner who leaves names the next owner. Guests of a demo and sample people can never be it. When nobody else is left, the group is deleted.
- Webhooks and tasks have no session. They are checked by their signature or secret, and a payment is always checked again at the gateway.
- `POST /groups/:id/photos` and `PUT /me/photo` take the photo itself. A Vercel function accepts 4.5 MB, so the apps make photos smaller first, and the API takes at most 3 MB.
