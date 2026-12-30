import { version } from "../package.json";

/** One number for the whole app: app.config.ts gives the same one to Android and iOS. */
export const appVersion = version;

/** GitHub Actions gives each build a key, and its tests compare it. So they notice when they got an old app. */
export const buildKey = process.env.EXPO_PUBLIC_BUILD_KEY;
