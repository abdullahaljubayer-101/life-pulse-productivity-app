import sharp from "sharp";
import { fieldError } from "../common/errors/app-error.ts";

export interface SmallPhoto {
  bytes: Uint8Array;
  type: "image/webp";
  width: number;
  height: number;
}

/** A phone makes photos with about 12 to 50 million points. A file can claim more, only to fill the memory. */
const maxPoints = 60_000_000;

/** A square for a round picture of a person, or all of the photo for a chat. */
const shapes = {
  square: { width: 512, height: 512, fit: "cover", quality: 80 },
  whole: { width: 1280, height: 1280, fit: "inside", quality: 75 },
} as const;
export type PhotoShape = keyof typeof shapes;

/**
 * Makes a small photo out of a JPEG, PNG or WebP file.
 *
 * The photo is painted again, point by point. So everything else in the file is gone: the place where it was taken, the
 * name of the camera, and anything that somebody has hidden in it.
 */
export async function shrinkPhoto(file: Uint8Array, shape: PhotoShape = "square"): Promise<SmallPhoto> {
  const { width, height, fit, quality } = shapes[shape];
  // The name and the type that come with a file can be wrong on purpose, so only its first bytes count.
  if (!isPhoto(file)) throw notAPhoto();
  try {
    const { data, info } = await sharp(file, { limitInputPixels: maxPoints })
      // The camera only writes down how the phone was held. This turns the photo itself.
      .autoOrient()
      .resize(width, height, { fit, withoutEnlargement: fit === "inside" })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true });
    return { bytes: new Uint8Array(data), type: "image/webp", width: info.width, height: info.height };
  } catch (error) {
    throw notAPhoto(error);
  }
}

const firstBytes = (file: Uint8Array, start: number, end: number) => Buffer.from(file.subarray(start, end)).toString("latin1");

function isPhoto(file: Uint8Array): boolean {
  const isJpeg = firstBytes(file, 0, 3) === "\xff\xd8\xff";
  const isPng = firstBytes(file, 0, 8) === "\x89PNG\r\n\x1a\n";
  const isWebp = firstBytes(file, 0, 4) === "RIFF" && firstBytes(file, 8, 12) === "WEBP";
  return isJpeg || isPng || isWebp;
}

const notAPhoto = (cause?: unknown) =>
  Object.assign(fieldError("photo", "This file cannot be used. Please choose a JPEG, PNG or WebP photo."), { cause });
