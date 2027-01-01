# The app on real phones

There are three ways to open the phone app. Only the installed app can do everything.

| | Expo Go | APK on Android | From a Mac with Xcode on an iPhone |
|---|---|---|---|
| For | trying changes at once, on both systems | the version that people install | the real app on my own iPhone |
| Cost | free | free | free Apple ID |
| Reminders made on the phone | yes | yes | yes |
| Calls | no | from phase 8 | from phase 8 |
| Push messages | no | from phase 9 | no, they need a paid Apple account |
| Lasts | while the computer runs | until it is removed | 7 days, then install it again |

The page **What works on this phone** in the app shows the same for the phone in your hand, says if the server is ready, and sends a test reminder. The link to it is on the first page and in the settings. For somebody who is logged in, it also says how much is kept on the phone and how fast the app reads it.

Without internet, all three open with everything that was there, and keep what you change until the internet is back. Expo Go needs the computer to open the app, so there the flight mode only works after the app is open. To test a restart without internet, use the APK.

Groups and the chat work in all three, also live. Accounts, the demo, photos and the export do, too. The key of the session is in the safe place of the phone. Expo Go keeps it apart from the installed app, so each of them asks for its own log-in.

An iPhone can offer **Use Strong Password?** in place of its keyboard when you choose a new password, and **Save Password?** afterwards. Both come from iOS. To type your own password, close the first one with the X.

## Expo Go, on iPhone and Android

The Expo Go in the stores supports only the newest Expo SDK ([Expo](https://docs.expo.dev/troubleshooting/expo-go-version-mismatch/)). This app uses that one, SDK 58. When Expo brings out SDK 59, the stores change to it, and the app has to be updated before it opens in Expo Go again.

An iPhone opens the app only when the computer and Expo Go are signed in to the same Expo account ([Expo](https://docs.expo.dev/get-started/start-developing/)). The account is free and needs no card. Android does not ask for it.

**Once:**

1. Make a free account at [expo.dev/signup](https://expo.dev/signup).
2. On both phones, install **Expo Go** from the App Store and the Play Store.
3. On the iPhone, open Expo Go and sign in with this account.
4. On the computer, in the folder of the project:

   ```bash
   npm install
   npx expo login
   ```

**Each time:**

1. Connect the computer and the phones to the same Wi-Fi.
2. On the computer:

   ```bash
   npm start --workspace mobile
   ```

3. iPhone: open the camera and point it at the QR code in the terminal. Android: open Expo Go and tap **Scan QR code**.

The first start takes a while. If the phone gives up before, wait until the terminal says "Bundled", and reload the app.

If the phone cannot find the computer, the Wi-Fi blocks it. Then use `npm start --workspace mobile -- --tunnel`.

The app asks the live site. To use an API on the computer instead, start `npm run dev` in another terminal and give the address of the computer in the Wi-Fi:

```bash
EXPO_PUBLIC_API_URL=http://192.168.0.10:3001 npm start --workspace mobile
```

The live site has to be as new as the app. An app with accounts gets errors from a site that has none yet.

## On an iPhone, with a free Apple ID

A free Apple ID can install up to 3 own apps on a phone, and each install works for 7 days ([Apple](https://developer.apple.com/help/account/basics/about-your-developer-account)). It cannot sign an app that may get push messages. So `app.config.ts` leaves that permission out, and a test checks it.

You need a Mac with Xcode 26.4 or newer, and a cable. An iPhone with a newer iOS can need a newer Xcode.

**Once:**

1. Install Xcode from the App Store and open it once, so it can install its parts for iOS.
2. In Xcode, open **Settings > Apple Accounts** and add your Apple ID. It shows up as a "Personal Team".
3. Install CocoaPods with `brew install cocoapods`.
4. Connect the iPhone with the cable, and tap **Trust** on it.
5. On the iPhone, switch on **Settings > Privacy & Security > Developer Mode**. The phone restarts. This line shows up only after the phone was connected to Xcode.

**Each time, so at least every 7 days:**

1. In the folder of the project:

   ```bash
   npm install
   cd mobile
   npx expo prebuild --platform ios --clean
   open ios/LifePulse.xcworkspace
   ```

2. In Xcode, click **LifePulse** at the top left, then the target **LifePulse**, then **Signing & Capabilities**. Switch on **Automatically manage signing** and choose your Personal Team.
3. If Xcode says that the name `com.abdullahaljubayer.lifepulse` is not available, add something to it, for example `.test`. This changes only your copy.
4. Back in the terminal, build it as a real app that needs no computer afterwards:

   ```bash
   npx expo run:ios --configuration Release --device
   ```

5. Only the first time: the iPhone does not trust the app yet. Open **Settings > General > VPN & Device Management**, tap your Apple ID and then **Trust**.

After 7 days the icon is still there, but the app does not open any more. Install it again with the same steps. The data on the phone stays if you do not delete the app.

I could not try these steps myself, because they need a Mac and an iPhone. GitHub builds the same app for the iPhone simulator and uses it there.

## The APK, on Android

1. On GitHub, open **Actions > Android**, then the newest green run, and download `life-pulse-test-phones.apk` under "Artifacts". This needs a GitHub login.
2. Open the file on the phone, and allow the browser to install apps when Android asks.
