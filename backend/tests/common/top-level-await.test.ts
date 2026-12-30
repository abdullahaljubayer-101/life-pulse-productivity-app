import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// Vercel first loads the whole program and then waits for the server. When a file waits at its top level for
// something that only comes later, the live API never starts, while everything still works on a computer.
describe("start of the API", () => {
  const folder = join(import.meta.dirname, "../../src");

  it.each(globSync("**/*.ts", { cwd: folder }))("%s does not wait at its top level", (file) => {
    expect(linesWithTopLevelAwait(readFileSync(join(folder, file), "utf8"))).toEqual([]);
  });

  it.each([
    ["await start();", [1]],
    ["const app = make();\nif (app) {\n  await app.listen();\n}", [3]],
    ["for await (const part of parts) use(part);", [1]],
    ["await using app = make();", [1]],
    ["async function start() {\n  await listen();\n}\nvoid start();", []],
    ["const start = async () => await listen();", []],
    ["class App {\n  async start() {\n    await listen();\n  }\n}", []],
  ])("the check itself is right about %j", (code, lines) => {
    expect(linesWithTopLevelAwait(code)).toEqual(lines);
  });
});

function linesWithTopLevelAwait(code: string): number[] {
  const file = ts.createSourceFile("file.ts", code, ts.ScriptTarget.Latest, true);
  const lines: number[] = [];

  function look(node: ts.Node): void {
    // Waiting inside a function is fine, because loading the file does not run it.
    if (ts.isFunctionLike(node)) return;
    const waits =
      ts.isAwaitExpression(node) ||
      (ts.isForOfStatement(node) && node.awaitModifier !== undefined) ||
      (ts.isVariableDeclarationList(node) && node.getText().startsWith("await"));
    if (waits) lines.push(file.getLineAndCharacterOfPosition(node.getStart()).line + 1);
    ts.forEachChild(node, look);
  }

  look(file);
  return lines;
}
