import { ApiError } from "@life-pulse/shared";

const longestSide = 1024;

/** Makes a photo small before it is sent, so a slow connection has less to do. The API then checks it and cuts it. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const photo = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new ApiError("invalid_input", "This file cannot be used. Please choose a JPEG, PNG or WebP photo.");
  });
  const scale = Math.min(1, longestSide / Math.max(photo.width, photo.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(photo.width * scale));
  canvas.height = Math.max(1, Math.round(photo.height * scale));
  const pen = canvas.getContext("2d")!;
  // JPEG has no transparent places. Without this, they would become black.
  pen.fillStyle = "white";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  return new Promise((resolve, reject) => {
    const useBlob = (blob: Blob | null) => (blob ? resolve(blob) : reject(new Error("This browser cannot write the photo.")));
    canvas.toBlob(useBlob, "image/jpeg", 0.9);
  });
}
