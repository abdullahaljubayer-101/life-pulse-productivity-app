import { moneyText, noCategory, shareOf, type MoneyOverview } from "@life-pulse/shared";
import { View } from "react-native";
import { AppText } from "./app-text.tsx";

/** Where the money went. The longest bar is the biggest category, and the others are measured by it. */
export function CategoryBars({ byCategory, currency }: Pick<MoneyOverview, "byCategory" | "currency">) {
  const biggest = byCategory[0]?.spent ?? 0;
  return (
    <View className="gap-3">
      {byCategory.map(({ category, spent }) => (
        <View key={category?.id ?? ""} accessible className="gap-1">
          <View className="flex-row flex-wrap justify-between gap-x-4">
            <AppText className="shrink text-base">{category?.name ?? noCategory}</AppText>
            <AppText weight="semibold">{moneyText(spent, currency)}</AppText>
          </View>
          <View className="h-2.5 overflow-hidden rounded-full bg-quiet-surface">
            {/* Always a little bit, so a small sum does not look like nothing. */}
            <View className="h-full min-w-2.5 rounded-full bg-money" style={{ width: `${shareOf(spent, biggest) * 100}%` }} />
          </View>
        </View>
      ))}
    </View>
  );
}
