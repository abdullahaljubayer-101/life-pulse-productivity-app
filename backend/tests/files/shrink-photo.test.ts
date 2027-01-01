import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { shrinkPhoto } from "../../src/files/shrink-photo.ts";
import { aPhoto } from "../helpers/photos.ts";

const refused = { code: "invalid_input", fields: { photo: "This file cannot be used. Please choose a JPEG, PNG or WebP photo." } };
const text = (content: string) => new TextEncoder().encode(content);

describe("a photo", () => {
  it.each(["jpeg", "png", "webp"] as const)("from a %s file becomes small and square, and loses the place and the camera", async (format) => {
    const file = await aPhoto(format);
    const before = await sharp(file).metadata();
    expect(before.exif?.toString("latin1")).toContain("Secret camera");
    expect(before.orientation).toBe(6);

    const { bytes, type, width, height } = await shrinkPhoto(file);
    const after = await sharp(bytes).metadata();
    expect([type, after.format, width, height, after.width, after.height]).toEqual(["image/webp", "webp", 512, 512, 512, 512]);
    expect(after.exif).toBeUndefined();
    expect(after.xmp).toBeUndefined();
    expect(Buffer.from(bytes).toString("latin1")).not.toContain("Secret camera");
  });

  it("for a chat stays whole, and never gets bigger", async () => {
    // Held upright, so the long side is the height.
    expect(await shrinkPhoto(await aPhoto("jpeg", 3000, 2000), "whole")).toMatchObject({ width: 853, height: 1280, type: "image/webp" });
    const small = await shrinkPhoto(await aPhoto("png", 90, 60), "whole");
    expect(small).toMatchObject({ width: 60, height: 90 });
    expect((await sharp(small.bytes).metadata()).exif).toBeUndefined();
  });

  it("is turned like the phone was held", async () => {
    // The left half is red. After a quarter turn to the right, red is on top.
    const half = await sharp({ create: { width: 100, height: 200, channels: 3, background: "#ff0000" } }).png().toBuffer();
    const file = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#0000ff" } })
      .composite([{ input: half, left: 0, top: 0 }])
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const { bytes } = await shrinkPhoto(new Uint8Array(file));
    const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
    const red = (x: number, y: number) => data[(y * info.width + x) * info.channels]!;
    expect([red(400, 50) > 200, red(100, 460) < 60]).toEqual([true, true]);
  });

  it.each([
    ["an empty file", new Uint8Array()],
    ["a text", text("not a photo")],
    ["a drawing with code inside", text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
    ["the first bytes of a photo with something else behind", Uint8Array.of(0xff, 0xd8, 0xff, 1, 2, 3)],
    ["an animation", text("GIF89a")],
  ])("cannot be %s", async (_name, file) => {
    await expect(shrinkPhoto(file)).rejects.toMatchObject(refused);
  });

  it("that claims to be huge is refused before it fills the memory", async () => {
    const file = await sharp({ create: { width: 9_000, height: 9_000, channels: 3, background: "#ffffff" }, limitInputPixels: false })
      .png()
      .toBuffer();
    expect(file.length).toBeLessThan(500_000);
    await expect(shrinkPhoto(new Uint8Array(file))).rejects.toMatchObject(refused);
  });
});
