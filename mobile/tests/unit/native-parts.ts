type Fake = Record<string, jest.Mock>;

/** The fakes from fake-phone.js, to see what the app asked the phone for. */
const { modules } = (globalThis as unknown as { expo: { modules: Record<string, Fake> } }).expo;

export const reminders = modules.ExpoNotificationScheduler as { scheduleNotificationAsync: jest.Mock };
export const channels = modules.ExpoNotificationChannelManager as { setNotificationChannelAsync: jest.Mock };
export const permissions = modules.ExpoNotificationPermissionsModule as { requestPermissionsAsync: jest.Mock };
export const pushTokens = modules.ExpoPushTokenManager as { addListener: jest.Mock; getDevicePushTokenAsync: jest.Mock };
