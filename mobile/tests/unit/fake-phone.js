// The native parts of a phone, as far as the tests need them. Everything above them is the real code of the packages.
const modules = (globalThis.expo.modules ??= {});

modules.ExpoNotificationChannelManager = { setNotificationChannelAsync: jest.fn(async () => null) };
const allowed = async () => ({ granted: true, status: "granted", canAskAgain: true, expires: "never" });
modules.ExpoNotificationPermissionsModule = {
  getPermissionsAsync: jest.fn(allowed),
  requestPermissionsAsync: jest.fn(allowed),
};
/** What the phone has planned. A test can look into it. */
const planned = new Map();
modules.ExpoNotificationScheduler = {
  planned,
  scheduleNotificationAsync: jest.fn(async (identifier, content, trigger) => {
    planned.set(identifier, { identifier, content, trigger });
    return identifier;
  }),
  getAllScheduledNotificationsAsync: async () =>
    [...planned.values()].map((one) => ({ ...one, content: { ...one.content, dataString: JSON.stringify(one.content.data ?? {}) } })),
  cancelScheduledNotificationAsync: jest.fn(async (identifier) => void planned.delete(identifier)),
};
/** The tap that has opened the app, and somebody who listens for the next one. */
const listeners = {};
modules.ExpoNotificationsEmitter = {
  last: null,
  getLastNotificationResponse: () => modules.ExpoNotificationsEmitter.last,
  clearLastNotificationResponse: () => void (modules.ExpoNotificationsEmitter.last = null),
  addListener: (name, listener) => {
    (listeners[name] ??= new Set()).add(listener);
    return { remove: () => listeners[name].delete(listener) };
  },
  emit: (name, event) => listeners[name]?.forEach((listener) => listener(event)),
};
modules.ExpoPushTokenManager = {
  addListener: jest.fn(() => ({ remove: jest.fn() })),
  getDevicePushTokenAsync: jest.fn(async () => "token-of-this-phone"),
};
for (const name of [
  "ExpoNotificationChannelGroupManager",
  "ExpoNotificationPresenter",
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

// The database of the phone is SQLite, and Node has one too. The files are real, so they are still there after a restart.
const { mkdtempSync, readdirSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const databases = mkdtempSync(join(tmpdir(), "life-pulse-"));
process.on("exit", () => rmSync(databases, { recursive: true, force: true }));
class NativeDatabase {
  constructor(path) {
    this.path = path;
  }
  initSync() {
    this.database = new DatabaseSync(this.path);
  }
  execSync(text) {
    this.database.exec(text);
  }
  prepareSync(statement, text) {
    statement.prepared = this.database.prepare(text);
    statement.prepared.setReturnArrays(true);
  }
  closeSync() {
    this.database.close();
  }
}
class NativeStatement {
  runSync(_database, values) {
    this.rows = this.prepared.all(...Object.values(values));
    return { lastInsertRowId: 0, changes: 0, firstRowValues: this.rows[0] ?? [] };
  }
  getAllSync() {
    return this.rows.slice(1);
  }
  getColumnNamesSync() {
    return this.prepared.columns().map(({ name }) => name);
  }
  finalizeSync() {}
}
const { initSync } = NativeDatabase.prototype;
NativeDatabase.prototype.initSync = jest.fn(initSync);
modules.ExpoSQLite = {
  destroyFile: () => writeFileSync(join(databases, "plans.db"), "This is a text, and not a database. ".repeat(200)),
  forgetFiles: () => {
    for (const file of readdirSync(databases)) rmSync(join(databases, file));
    modules.ExpoNetwork.state = { isConnected: true, isInternetReachable: true, type: "WIFI" };
  },
  defaultDatabaseDirectory: databases,
  NativeDatabase,
  NativeStatement,
  ensureDatabasePathExistsSync: () => undefined,
  deleteDatabaseSync: (path) => {
    for (const file of [path, `${path}-wal`, `${path}-shm`]) rmSync(file, { force: true });
  },
};

/** If the phone has internet. A test can take it away. */
modules.ExpoNetwork = {
  state: { isConnected: true, isInternetReachable: true, type: "WIFI" },
  getNetworkStateAsync: async () => modules.ExpoNetwork.state,
  addListener: (name, listener) => {
    (listeners[name] ??= new Set()).add(listener);
    return { remove: () => listeners[name].delete(listener) };
  },
  change: (isConnected) => {
    modules.ExpoNetwork.state = { isConnected, isInternetReachable: isConnected, type: isConnected ? "WIFI" : "NONE" };
    listeners.onNetworkStateChanged?.forEach((listener) => listener(modules.ExpoNetwork.state));
  },
};
