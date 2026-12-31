import { moneyLeft, moneyText, monthName, shareOf, type MoneyOverview } from "@life-pulse/shared";
import { View } from "react-native";
import { ProgressBar } from "../../components/progress-bar.tsx";
import { BigText, HomeTile, TileText } from "./home-tile.tsx";

/** This month. */
export function MoneyTile({ money }: { money: MoneyOverview }) {
  const { spent, budget, currency, month } = money;
  const { label, text } = moneyLeft(money);
  const detail = budget === null ? `in ${monthName(month)}` : `${moneyText(spent, currency)} spent`;
  return (
    <HomeTile section="money" name={label} label={`${text}, ${detail}`} className="min-h-40 grow">
      <BigText>{text}</BigText>
      <View className="mt-auto gap-2 pt-2">
        {budget !== null && <ProgressBar label="Spent of the budget" share={shareOf(spent, budget)} />}
        <TileText>{detail}</TileText>
      </View>
    </HomeTile>
  );
}
