import { monthSumText, shareOf, shortAmount, shortMonthName, type Day, type MoneyMonth, type Month } from "@life-pulse/shared";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";

interface MonthChartProps {
  money: MoneyMonth;
  today: Day;
  onChoose: (month: Month) => void;
}

/** What was spent in this month and the five before it. Each bar opens its month. */
export function MonthChart({ money, today, onChoose }: MonthChartProps) {
  const most = Math.max(...money.months.map(({ spent }) => spent));
  return (
    <View className="flex-row gap-1.5">
      {money.months.map((one) => {
        const isShown = one.month === money.month;
        return (
          <Pressable
            key={one.month}
            accessibilityRole="button"
            accessibilityLabel={monthSumText(one, money, today)}
            accessibilityState={{ selected: isShown }}
            onPress={() => onChoose(one.month)}
            className="flex-1 items-center gap-1.5 active:opacity-70"
          >
            <AppText maxFontSizeMultiplier={1.2} color="quiet" className="text-xs">
              {shortAmount(one.spent)}
            </AppText>
            <View className="h-28 w-full justify-end">
              <View
                className={`min-h-1 w-full rounded-xl bg-money ${isShown ? "" : "opacity-45"}`}
                style={{ height: `${shareOf(one.spent, most) * 100}%` }}
              />
            </View>
            <AppText maxFontSizeMultiplier={1.2} weight={isShown ? "bold" : "medium"} className="text-xs">
              {shortMonthName(one.month)}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
