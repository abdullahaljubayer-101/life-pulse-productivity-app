import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";

const longestSide = 1024;

/** Opens the photos of the phone. The app only sees the chosen one, so it needs no permission. `null` when nobody chose. */
export async function choosePhoto(): Promise<File | null> {
  const { assets } = await launchImageLibraryAsync({ mediaTypes: ["images"], exif: false });
  const photo = assets?.[0];
  if (!photo) return null;

  // Small before it is sent, so a slow connection has less to do. The API then checks it and cuts it.
  const isBig = Math.max(photo.width, photo.height) > longestSide;
  const context = ImageManipulator.manipulate(photo.uri);
  if (isBig) context.resize(photo.width > photo.height ? { width: longestSide } : { height: longestSide });
  const picture = await context.renderAsync();
  const { uri } = await picture.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
  return new File(uri);
}
