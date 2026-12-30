import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const project = join(__dirname, "../..");
const { dependencies } = JSON.parse(readFileSync(join(project, "package.json"), "utf8")) as {
  dependencies: Record<string, string>;
};
/** The versions that this Expo SDK, and so its Expo Go, is made for. */
const madeForThisSdk = JSON.parse(
  readFileSync(require.resolve("expo/bundledNativeModules.json"), "utf8"),
) as Record<string, string>;

const folderOf = (name: string) =>
  [join(project, "node_modules", name), join(project, "../node_modules", name)].find((folder) => existsSync(folder))!;
const hasNativeCode = (name: string) =>
  readdirSync(folderOf(name)).some((entry) => ["ios", "android", "expo-module.config.json"].includes(entry));

const nativePackages = Object.keys(dependencies).filter((name) => name !== "expo" && hasNativeCode(name));

describe("packages with native code", () => {
  // A new one in this list needs the same care as LiveKit: load it only when the app does not run in Expo Go.
  it("are in Expo Go, except the ones for calls", () => {
    expect(nativePackages.filter((name) => !(name in madeForThisSdk)).sort()).toEqual([
      "@livekit/react-native",
      // Only changes the settings of a build, and Expo Go ignores it.
      "@livekit/react-native-expo-plugin",
      "@livekit/react-native-webrtc",
    ]);
  });

  // Expo Go has one fixed version of each. JavaScript of another version can stop the app.
  it.each(nativePackages.filter((name) => name in madeForThisSdk))("%s has the version of this SDK", (name) => {
    expect(dependencies[name]).toBe(madeForThisSdk[name]);
  });
});
