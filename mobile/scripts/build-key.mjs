// Prints a short key for the finished app: node mobile/scripts/build-key.mjs <platform> [more text]...
// Two builds with the same key would be the same app, so GitHub Actions can take the finished one from before.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** Everything here counts, also a file that is added later. */
const parts = ["mobile", "shared", "package.json", "package-lock.json", "tsconfig.base.json", ".npmrc", ".nvmrc"];

/** Only these do not end up in the app. Forgetting one costs a build, and one too many could test an old app. */
const notInTheApp = [/^mobile\/tests\//, /^mobile\/jest\.config\.js$/, /^shared\/tests\//];

/** `more` is for what is not in a file, like the processors or the version of Xcode. */
export function buildKey(root, platform, more = []) {
  // The workflow has the commands and settings of the build.
  const paths = [...parts, `.github/workflows/${platform}.yml`];
  const files = execFileSync("git", ["ls-files", "-z", "--", ...paths], { cwd: root, encoding: "utf8" })
    .split("\0")
    .filter((file) => file !== "" && !notInTheApp.some((pattern) => pattern.test(file)));

  const hash = createHash("sha256").update(JSON.stringify([platform, more]));
  for (const file of files.sort()) {
    // The length keeps the end of one file and the start of the next one apart.
    const content = readFileSync(join(root, file));
    hash.update(`\n${file}\n${content.length}\n`).update(content);
  }
  return hash.digest("hex").slice(0, 12);
}

// Node resolves links in `import.meta.url` but not in `argv`, and the folder for temporary files on a Mac is a link.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [platform, ...more] = process.argv.slice(2);
  if (platform !== "android" && platform !== "ios") throw new Error('The platform has to be "android" or "ios".');
  console.log(buildKey(join(import.meta.dirname, "../.."), platform, more));
}
