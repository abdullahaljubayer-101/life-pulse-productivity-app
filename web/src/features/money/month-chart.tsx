import { monthSumText, shareOf, shortAmount, shortMonthName, type Day, type MoneyMonth } from "@life-pulse/shared";
import { Link } from "react-router";

/** What was spent in this month and the five before it. Each bar opens its month. */
export function MonthChart({ money, today }: { money: MoneyMonth; today: Day }) {
  const most = Math.max(...money.months.map(({ spent }) => spent));
  return (
    <ul className="flex max-w-xl gap-1.5 sm:gap-3">
      {money.months.map((one) => {
        const isShown = one.month === money.month;
        return (
          <li key={one.month} className="min-w-0 grow basis-0">
            <Link
              to={`/money?month=${one.month}`}
              aria-current={isShown ? "true" : undefined}
              className="group flex flex-col items-center gap-1.5 text-xs sm:text-sm"
            >
              <span className="sr-only">{monthSumText(one, money, today)}</span>
              <span aria-hidden className="text-quiet-text">
                {shortAmount(one.spent)}
              </span>
              <span aria-hidden className="flex h-28 w-full items-end">
                <span
                  className="block min-h-1 w-full rounded-xl bg-money/45 group-hover:opacity-80 group-aria-[current=true]:bg-money"
                  style={{ height: `${shareOf(one.spent, most) * 100}%` }}
                />
              </span>
              <span aria-hidden className="font-medium group-aria-[current=true]:font-bold">
                {shortMonthName(one.month)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
