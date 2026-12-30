import sharp from "sharp";

/** A photo like from a phone: held upright, with the place and the camera written into the file. */
export async function aPhoto(format: "jpeg" | "png" | "webp" = "jpeg", width = 900, height = 600): Promise<Uint8Array> {
  const picture = sharp({ create: { width, height, channels: 3, background: "#8fc7ff" } }).withExif({
    IFD0: { Make: "Secret camera" },
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "23/1 46/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "90/1 23/1 0/1" },
  }).withMetadata({ orientation: 6 });
  return new Uint8Array(await picture.toFormat(format).toBuffer());
}
