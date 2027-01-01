import { execFileSync } from "node:child_process";
import { join } from "node:path";

interface Permission {
  $: { "android:name": string; "tools:node"?: string };
}
interface Introspection {
  _internal: {
    modResults: {
      ios: { entitlements: object; infoPlist: Record<string, unknown> };
      android: { manifest: { manifest: { "uses-permission": Permission[]; application: { $: Record<string, string> }[] } } };
    };
  };
}

/** What Expo would write into the two projects, after all plugins had their turn. */
function readProjects() {
  const answer = execFileSync("npx", ["expo", "config", "--type", "introspect", "--json"], {
    cwd: join(__dirname, "../.."),
    encoding: "utf8",
    env: { ...process.env, EXPO_OFFLINE: "1" },
  });
  return (JSON.parse(answer) as Introspection)._internal.modResults;
}

const { ios, android } = readProjects();

describe("the iPhone app", () => {
  const { entitlements, infoPlist } = ios;

  // A free Apple ID cannot sign push messages and most other special rights, so the app must not ask for any.
  it("can be signed with a free Apple ID", () => {
    expect(entitlements).toEqual({});
    expect(infoPlist.UIBackgroundModes).toBeUndefined();
  });

  it("says why it needs the camera, the microphone and a photo", () => {
    expect(infoPlist.NSPhotoLibraryUsageDescription).toMatch(/your profile/);
    expect(infoPlist.NSCameraUsageDescription).toMatch(/video calls/);
    expect(infoPlist.NSMicrophoneUsageDescription).toMatch(/calls/);
  });
});

describe("the Android app", () => {
  const asked = android.manifest.manifest["uses-permission"];
  const names = (isBlocked: boolean) =>
    asked.filter(({ $ }) => ($["tools:node"] === "remove") === isBlocked).map(({ $ }) => $["android:name"].split(".").at(-1));

  // The package for photos can also block the two for calls.
  it("may use the camera and the microphone, and never all photos of the phone", () => {
    expect(names(false)).toEqual(expect.arrayContaining(["CAMERA", "RECORD_AUDIO"]));
    expect(names(false).filter((name) => /STORAGE|MEDIA/.test(name!))).toEqual([]);
    expect(names(true)).toEqual(expect.arrayContaining(["READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE"]));
  });

  it("does not put the plans into a backup", () => {
    expect(android.manifest.manifest.application[0]!.$["android:allowBackup"]).toBe("false");
  });

  it("may remind at the exact minute", () => {
    expect(names(false)).toEqual(expect.arrayContaining(["USE_EXACT_ALARM", "SCHEDULE_EXACT_ALARM"]));
  });
});
