// The native parts of a phone, as far as the tests need them. Everything above them is the real code of the packages.
const modules = (globalThis.expo.modules ??= {});

modules.ExpoNotificationChannelManager = { setNotificationChannelAsync: jest.fn(async () => null) };
modules.ExpoNotificationPermissionsModule = {
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, status: "granted", canAskAgain: true, expires: "never" })),
};
modules.ExpoNotificationScheduler = { scheduleNotificationAsync: jest.fn(async (id) => id) };
modules.ExpoPushTokenManager = {
  addListener: jest.fn(() => ({ remove: jest.fn() })),
  getDevicePushTokenAsync: jest.fn(async () => "token-of-this-phone"),
};
for (const name of [
  "ExpoNotificationChannelGroupManager",
  "ExpoNotificationPresenter",
  "ExpoNotificationsEmitter",
  "ExpoNotificationsHandlerModule",
  "ExpoNotificationCategoriesModule",
  "ExpoBackgroundNotificationTasksModule",
  "ExpoBadgeModule",
]) {
  modules[name] ??= {};
}
modules.NotificationsServerRegistrationModule = {
  getRegistrationInfoAsync: jest.fn(async () => null),
  setRegistrationInfoAsync: jest.fn(async () => undefined),
};

// The Keychain of an iPhone, and the Keystore of Android. A test finds its values in `safePlace`.
const safePlace = (globalThis.safePlace = new Map());
modules.ExpoSecureStore = {
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getValueWithKeySync: (key) => safePlace.get(key) ?? null,
  setValueWithKeyAsync: async (value, key) => void safePlace.set(key, value),
  deleteValueWithKeyAsync: async (key) => void safePlace.delete(key),
};
