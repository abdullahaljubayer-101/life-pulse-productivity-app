import { useFonts } from "expo-font";
import regular from "@expo-google-fonts/outfit/400Regular/Outfit_400Regular.ttf";
import medium from "@expo-google-fonts/outfit/500Medium/Outfit_500Medium.ttf";
import semiBold from "@expo-google-fonts/outfit/600SemiBold/Outfit_600SemiBold.ttf";
import bold from "@expo-google-fonts/outfit/700Bold/Outfit_700Bold.ttf";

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
