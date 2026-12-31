import { currencies, moneyTexts, type Currency } from "@life-pulse/shared";
import { useProfile } from "../../../features/session/use-session.ts";
import { ChoicePage } from "../../../features/settings/choice-page.tsx";

const choices = Object.entries(currencies).map(([value, { name, sign }]) => ({ value: value as Currency, name: `${name} (${sign})` }));

export default function CurrencyScreen() {
  const { currency } = useProfile();
  return <ChoicePage title="Currency" about={moneyTexts.currency} choices={choices} value={currency} changeFor={(value) => ({ currency: value })} />;
}
