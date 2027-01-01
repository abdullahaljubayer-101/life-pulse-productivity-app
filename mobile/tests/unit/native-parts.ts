type Fake = Record<string, unknown>;

export interface Planned {
  identifier: string;
  content: { title: string; body: string; data: { todoId?: string; habitId?: string } };
  trigger: { type: string; timestamp: number; channelId?: string };
}

/** The fakes from fake-phone.js, to see what the app asked the phone for. */
const { modules } = (globalThis as unknown as { expo: { modules: Record<string, Fake> } }).expo;

export const reminders = modules.ExpoNotificationScheduler as {
  planned: Map<string, Planned>;
  scheduleNotificationAsync: jest.Mock;
  cancelScheduledNotificationAsync: jest.Mock;
};
export const taps = modules.ExpoNotificationsEmitter as { last: object | null; emit: (name: string, event: object) => void };
export const channels = modules.ExpoNotificationChannelManager as { setNotificationChannelAsync: jest.Mock };
export const permissions = modules.ExpoNotificationPermissionsModule as {
  getPermissionsAsync: jest.Mock;
  requestPermissionsAsync: jest.Mock;
};
export const pushTokens = modules.ExpoPushTokenManager as { addListener: jest.Mock; getDevicePushTokenAsync: jest.Mock };
export const network = modules.ExpoNetwork as { change: (isConnected: boolean) => void };
/** A phone on which nobody has used the app before. */
export const forgetFiles = () => database.forgetFiles();
export const database = modules.ExpoSQLite as {
  forgetFiles: () => void;
  /** Nothing in the file can be read any more. */
  destroyFile: () => void;
  NativeDatabase: { prototype: { initSync: jest.Mock } };
};
