import { moneyText, noCategory, shareOf, type MoneyOverview } from "@life-pulse/shared";

interface CategoryBarsProps {
  overview: Pick<MoneyOverview, "byCategory" | "currency">;
  /** On the green block of Home, or on the page itself. */
  on: "block" | "page";
  /** Shows only the biggest ones. */
  most?: number;
}

/** Where the money went. The longest bar is the biggest category, and the others are measured by it. */
export function CategoryBars({ overview: { byCategory, currency }, on, most = byCategory.length }: CategoryBarsProps) {
  const biggest = byCategory[0]?.spent ?? 0;
  const [track, bar] = on === "block" ? ["bg-white/55", "bg-on-block"] : ["bg-quiet-surface", "bg-money"];
  return (
    <ul className="flex flex-col gap-3">
      {byCategory.slice(0, most).map(({ category, spent }) => (
        <li key={category?.id ?? ""} className="flex flex-col gap-1">
          <span className="flex flex-wrap justify-between gap-x-4">
            <span className="min-w-0 wrap-anywhere">{category?.name ?? noCategory}</span>
            <span className="min-w-0 font-semibold wrap-anywhere">{moneyText(spent, currency)}</span>
          </span>
          <span aria-hidden className={`h-2.5 overflow-hidden rounded-full ${track}`}>
            {/* Always a little bit, so a small sum does not look like nothing. */}
            <span className={`block h-full min-w-2.5 rounded-full ${bar}`} style={{ width: `${shareOf(spent, biggest) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
