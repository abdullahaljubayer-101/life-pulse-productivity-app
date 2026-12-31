import { moneyLeft, moneyText, monthName, shareOf, spentText, type MoneyOverview } from "@life-pulse/shared";
import { CategoryBars } from "../../components/category-bars.tsx";
import { ProgressBar } from "../../components/progress-bar.tsx";
import { BigText, HomeTile, TileText } from "./home-tile.tsx";

/** This month. A computer has room for the categories too. */
export function MoneyTile({ money, className }: { money: MoneyOverview; className?: string }) {
  const { spent, budget, currency, byCategory, month } = money;
  const { label, text } = moneyLeft(money);
  return (
    <HomeTile section="money" name={label} className={className}>
      <BigText>{text}</BigText>
      <div className="mt-auto flex flex-col gap-2 pt-2 lg:hidden">
        {budget !== null && <ProgressBar label="Spent of the budget" share={shareOf(spent, budget)} />}
        <TileText>{budget === null ? `in ${monthName(month)}` : `${moneyText(spent, currency)} spent`}</TileText>
      </div>
      <div className="mt-2 hidden grow flex-col justify-between gap-4 lg:flex">
        <CategoryBars overview={money} on="block" most={5} />
        <TileText>{budget === null ? `in ${monthName(month)}` : `${spentText(money)} in ${monthName(month)}`}</TileText>
      </div>
      {byCategory.length === 0 && budget === null && <TileText>Nothing written down yet</TileText>}
    </HomeTile>
  );
}
