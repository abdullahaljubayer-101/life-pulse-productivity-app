import { initialOf } from "@life-pulse/shared";
import { useState } from "react";
import { Image, View } from "react-native";
import { AppText } from "./app-text.tsx";

interface AvatarProps {
  name: string;
  photoUrl: string | null;
  size: number;
}

/** The photo of a person, or the first letter of the name. The name itself always stands next to it. */
export function Avatar({ name, photoUrl, size }: AvatarProps) {
  // The address of a photo only works for some minutes, so an old one can fail.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center overflow-hidden rounded-full bg-groups"
      style={{ width: size, height: size }}
    >
      {photoUrl && photoUrl !== brokenUrl ? (
        <Image source={{ uri: photoUrl }} style={{ width: size, height: size }} onError={() => setBrokenUrl(photoUrl)} />
      ) : (
        <AppText maxFontSizeMultiplier={1} weight="semibold" color="block" className="" style={{ fontSize: size * 0.42 }}>
          {initialOf(name)}
        </AppText>
      )}
    </View>
  );
}
