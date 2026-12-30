import { useFonts } from "expo-font";
import bold from "@life-pulse/shared/fonts/Outfit-Bold.ttf";
import medium from "@life-pulse/shared/fonts/Outfit-Medium.ttf";
import regular from "@life-pulse/shared/fonts/Outfit-Regular.ttf";
import semiBold from "@life-pulse/shared/fonts/Outfit-SemiBold.ttf";

/**
 * The files are part of the app. They are loaded here and not by a config plugin, because Expo Go ignores plugins and
 * would show the text in another font.
 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    "Outfit-Regular": regular,
    "Outfit-Medium": medium,
    "Outfit-SemiBold": semiBold,
    "Outfit-Bold": bold,
  });
  // With an error the app goes on in the font of the phone, which is better than no app at all.
  return loaded || error !== null;
}
