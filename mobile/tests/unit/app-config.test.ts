import { execFileSync } from "node:child_process";
import { join } from "node:path";

interface Introspection {
  _internal: { modResults: { ios: { entitlements: object; infoPlist: Record<string, unknown> } } };
}

/** What Expo would write into the iPhone project, after all plugins had their turn. */
function readIosProject() {
  const answer = execFileSync("npx", ["expo", "config", "--type", "introspect", "--json"], {
    cwd: join(__dirname, "../.."),
    encoding: "utf8",
    env: { ...process.env, EXPO_OFFLINE: "1" },
  });
  return (JSON.parse(answer) as Introspection)._internal.modResults.ios;
}

describe("the iPhone app", () => {
  const { entitlements, infoPlist } = readIosProject();

  // A free Apple ID cannot sign push messages and most other special rights, so the app must not ask for any.
  it("can be signed with a free Apple ID", () => {
    expect(entitlements).toEqual({});
    expect(infoPlist.UIBackgroundModes).toBeUndefined();
  });

  it("says why it needs the camera and the microphone", () => {
    expect(infoPlist.NSCameraUsageDescription).toMatch(/video calls/);
    expect(infoPlist.NSMicrophoneUsageDescription).toMatch(/calls/);
  });
});
