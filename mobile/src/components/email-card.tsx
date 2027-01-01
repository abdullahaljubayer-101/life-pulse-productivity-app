import type { EmailPreview } from "@life-pulse/shared";
import { View } from "react-native";
import { AppText } from "./app-text.tsx";

/** An email that was not sent, for the demo. */
export function EmailCard({ email: { subject, title, lines, code, note } }: { email: EmailPreview }) {
  return (
    <View className="gap-3 rounded-block border-2 border-line bg-background p-5">
      <AppText color="quiet" className="text-sm">{`Subject: ${subject}`}</AppText>
      <AppText weight="semibold" className="text-xl">
        {title}
      </AppText>
      {lines.map((line) => (
        <AppText key={line}>{line}</AppText>
      ))}
      {code && (
        <View className="self-start rounded-block bg-todos px-5 py-3">
          <AppText weight="semibold" color="block" className="text-2xl">
            {code}
          </AppText>
        </View>
      )}
      <AppText color="quiet" className="text-sm">
        {note}
      </AppText>
    </View>
  );
}
