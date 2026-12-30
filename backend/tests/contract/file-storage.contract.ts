import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { FileStorage } from "../../src/ports/file-storage.ts";

export function describeFileStorage(name: string, open: () => Promise<FileStorage>) {
  describe(`${name} keeps the file contract`, () => {
    let files: FileStorage;
    let key: string;
    beforeEach(async () => {
      files = await open();
      key = `test/${randomUUID()}.webp`;
    });
    const read = async (link: string | null) => {
      const answer = await fetch(link!);
      return { type: answer.headers.get("content-type"), bytes: [...new Uint8Array(await answer.arrayBuffer())] };
    };

    it("gives a link that opens exactly this file", async () => {
      await files.put(key, Uint8Array.of(1, 2, 255), "image/webp");
      expect(await read(await files.temporaryLink(key, 60))).toEqual({ type: "image/webp", bytes: [1, 2, 255] });
    });

    it("gives back the same bytes", async () => {
      await files.put(key, Uint8Array.of(1, 2, 255), "image/webp");
      expect([...(await files.read(key))!]).toEqual([1, 2, 255]);
      expect(await files.read(`${key}-unknown`)).toBeNull();
    });

    it("replaces a file with the same key", async () => {
      await files.put(key, Uint8Array.of(1), "image/webp");
      await files.put(key, Uint8Array.of(2, 3), "image/png");
      expect(await read(await files.temporaryLink(key, 60))).toEqual({ type: "image/png", bytes: [2, 3] });
    });

    it("gives no link for a file that is not there, and removing twice does no harm", async () => {
      expect(await files.temporaryLink(key, 60)).toBeNull();
      await files.put(key, Uint8Array.of(1), "image/webp");
      await files.remove([key, `${key}-unknown`]);
      await files.remove([key]);
      await files.remove([]);
      expect(await files.temporaryLink(key, 60)).toBeNull();
    });
  });
}
