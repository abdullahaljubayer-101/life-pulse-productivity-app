import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const script = join(__dirname, "../../scripts/build-key.mjs");

// GitHub Actions takes a finished app from before when the key is the same. So a key that stays the same after a real
// change would test an old app and still be green.
describe("the key of a finished app", () => {
  let root: string;

  const files = [
    "mobile/src/app/index.tsx",
    "mobile/src/global.css",
    "mobile/assets/icon.png",
    "mobile/app.config.ts",
    "mobile/babel.config.js",
    "mobile/metro.config.js",
    "mobile/tailwind.config.js",
    "mobile/package.json",
    "mobile/scripts/build-key.mjs",
    "mobile/tests/welcome.yaml",
    "mobile/tests/unit/some.test.ts",
    "shared/src/tokens.ts",
    "shared/tests/tokens.test.ts",
    "shared/package.json",
    "package.json",
    "package-lock.json",
    "tsconfig.base.json",
    ".npmrc",
    ".nvmrc",
    ".github/workflows/android.yml",
    ".github/workflows/ios.yml",
    "backend/src/main.ts",
    "web/src/app.tsx",
    "docs/PLAN.md",
  ];
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
  const write = (file: string) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), `content of ${file}`);
  };
  const key = (...args: string[]) =>
    execFileSync(process.execPath, [join(root, "mobile/scripts/build-key.mjs"), ...args], { encoding: "utf8" }).trim();

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "build-key-"));
    git("init", "--quiet");
    files.forEach(write);
    execFileSync("cp", [script, join(root, "mobile/scripts/build-key.mjs")]);
    git("add", "--all");
  });
  afterEach(() => rmSync(root, { recursive: true }));

  it("is the same when nothing has changed", () => {
    expect(key("android")).toMatch(/^[0-9a-f]{12}$/);
    expect(key("android")).toBe(key("android"));
  });

  it.each(files.filter((file) => /^(mobile\/(?!tests)|shared\/(?!tests)|package|tsconfig|\.n|\.github.*android)/.test(file)))(
    "changes with %s",
    (file) => {
      const before = key("android");
      appendFileSync(join(root, file), "\n// changed");
      expect(key("android")).not.toBe(before);
    },
  );

  it("changes when a file is added, renamed or removed", () => {
    const keys = [key("android")];
    write("mobile/src/new.ts");
    git("add", "--all");
    keys.push(key("android"));
    git("mv", "--force", "mobile/src/new.ts", "mobile/src/newer.ts");
    keys.push(key("android"));
    git("rm", "--quiet", "--force", "mobile/src/newer.ts", "mobile/assets/icon.png");
    keys.push(key("android"));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("changes with the platform and the settings that are not in a file", () => {
    const keys = [key("android"), key("ios"), key("android", "x86_64"), key("android", "arm64"), key("android", "arm", "64")];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(["mobile/tests/welcome.yaml", "mobile/tests/unit/some.test.ts", "shared/tests/tokens.test.ts", "backend/src/main.ts", "web/src/app.tsx", "docs/PLAN.md", ".github/workflows/ios.yml"])(
    "stays the same when only %s changes, because it is not in the Android app",
    (file) => {
      const before = key("android");
      appendFileSync(join(root, file), "\nchanged");
      expect(key("android")).toBe(before);
    },
  );
});
