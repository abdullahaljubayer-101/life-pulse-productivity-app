import { useRouter, type Href } from "expo-router";
import { Pressable } from "react-native";
import { AppText } from "./app-text.tsx";

/** A link on a line of its own. The one of Expo Router does not know our class names, so its text had no colour. */
export function TextLink({ href, title }: { href: Href; title: string }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(href)}
      className="min-h-touch justify-center self-start active:opacity-70"
    >
      <AppText weight="medium" className="text-base underline">
        {title}
      </AppText>
    </Pressable>
  );
}
