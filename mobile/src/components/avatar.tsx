import { initialOf } from "@life-pulse/shared";
import { useState } from "react";
import { Image, View } from "react-native";
import { AppText } from "./app-text.tsx";

interface AvatarProps {
  name: string;
  photoUrl: string | null;
  size: number;
  /** The photo could not be shown. The letter is there already. */
  onBroken?: () => void;
}

/** The photo of a person, or the first letter of the name. The name itself always stands next to it. */
export function Avatar({ name, photoUrl, size, onBroken }: AvatarProps) {
  // The address of a photo only works for a minute, so an old one can fail.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const showLetter = () => {
    setBrokenUrl(photoUrl);
    onBroken?.();
  };
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center overflow-hidden rounded-full bg-groups"
      style={{ width: size, height: size }}
    >
      {photoUrl && photoUrl !== brokenUrl ? (
        <Image testID="photo" source={{ uri: photoUrl }} style={{ width: size, height: size }} onError={showLetter} />
      ) : (
        <AppText maxFontSizeMultiplier={1} weight="semibold" color="block" className="" style={{ fontSize: size * 0.42 }}>
          {initialOf(name)}
        </AppText>
      )}
    </View>
  );
}
