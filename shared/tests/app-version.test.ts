import { expect, test } from "vitest";
import { isOlderVersion } from "../src/index.ts";

test.each([
  ["0.1.0", "0.2.0", true],
  ["0.9.2", "0.10.0", true],
  ["1.2.3", "1.2.4", true],
  ["1.0.0", "1.0.0", false],
  ["2.0.0", "1.9.9", false],
  ["1.10.0", "1.9.0", false],
  ["", "1.0.0", false],
  ["1.0", "2.0.0", false],
  ["<script>", "1.0.0", false],
])("version %j is older than %j: %s", (a, b, answer) => {
  expect(isOlderVersion(a, b)).toBe(answer);
});
