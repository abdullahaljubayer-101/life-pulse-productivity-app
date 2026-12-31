import {
  dayIn, dayText, entriesByDay, firstEntries, isMonth, monthAfter, moneyLeft, moneyText, moneyTexts, monthNameText, monthOf, nextMonthOf, shareOf,
  type Day, type MoneyMonth, type Month,
} from "@life-pulse/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, ChevronRight, Plus, Wallet } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { Answer } from "../../../components/answer.tsx";
import { AppText } from "../../../components/app-text.tsx";
import { Button } from "../../../components/button.tsx";
import { CategoryBars } from "../../../components/category-bars.tsx";
import { HeaderSearch } from "../../../components/header-search.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { Part } from "../../../components/part.tsx";
import { ProgressBar } from "../../../components/progress-bar.tsx";
import { RoundButton } from "../../../components/round-button.tsx";
import { StateMessage } from "../../../components/state-message.tsx";
import { TextLink } from "../../../components/text-link.tsx";
import { BudgetPart } from "../../../features/money/budget-part.tsx";
import { EntryRow } from "../../../features/money/entry-row.tsx";
import { MonthChart } from "../../../features/money/month-chart.tsx";
import { moneyQuery } from "../../../features/plans/plans.ts";
import { usePlans } from "../../../features/plans/use-plans.ts";
import { useProfile } from "../../../features/session/use-session.ts";

/** The month is in the address, so it is still there after a look at an entry. */
export default function MoneyScreen() {
  const router = useRouter();
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  const { month: asked = "" } = useLocalSearchParams<{ month?: string }>();
  const month = isMonth(asked) && asked <= monthOf(today) ? asked : monthOf(today);
  const question = usePlans(moneyQuery(month));
  const { data } = question;
  const [isChanging, setIsChanging] = useState(false);

  const choose = (next: Month) => {
    setIsChanging(false);
    router.setParams({ month: next === monthOf(today) ? undefined : next });
  };
  const next = nextMonthOf(month, monthOf(today));
  // While somebody types a budget, the keyboard needs the room.
  const header = (
    <PageHeader title={monthNameText(month, today)} color="money" action={<HeaderSearch />}>
      {!isChanging && (
        <View className="gap-3">
          <View className="flex-row items-end justify-between gap-3">
            <View className="flex-1">{data && <BigNumber money={data} />}</View>
            <View className="flex-row gap-2">
              <RoundButton on="block" icon={ChevronLeft} label="Month before" onPress={() => choose(monthAfter(month, -1))} />
              <RoundButton on="block" icon={ChevronRight} label="Next month" disabled={next === null} onPress={() => next && choose(next)} />
            </View>
          </View>
          {data && <Sums money={data} />}
        </View>
      )}
    </PageHeader>
  );
  return (
    <Page header={header}>
      <Answer question={question}>
        {(money) => (
          <Content
            key={money.month + money.currency}
            money={money}
            today={today}
            isChanging={isChanging}
            setIsChanging={setIsChanging}
            onChoose={choose}
          />
        )}
      </Answer>
    </Page>
  );
}

function BigNumber({ money }: { money: MoneyMonth }) {
  const { label, text } = moneyLeft(money);
  return (
    <View accessible>
      <AppText maxFontSizeMultiplier={1.4} weight="medium" color="block">
        {label}
      </AppText>
      <AppText maxFontSizeMultiplier={1.4} weight="semibold" color="block" className={text.length > 10 ? "text-2xl" : "text-4xl"}>
        {text}
      </AppText>
    </View>
  );
}

function Sums({ money: { spent, income, budget, currency } }: { money: MoneyMonth }) {
  const texts = [
    budget !== null && `${moneyText(spent, currency)} spent`,
    budget !== null && `${moneyText(budget, currency)} budget`,
    income > 0 && `${moneyText(income, currency)} income`,
  ].filter((text) => text !== false);
  return (
    <>
      {budget !== null && <ProgressBar label="Spent of the budget" share={shareOf(spent, budget)} />}
      {texts.length > 0 && (
        <View className="flex-row flex-wrap justify-between gap-x-4">
          {texts.map((text) => (
            <AppText key={text} maxFontSizeMultiplier={1.4} color="block" className="text-sm">
              {text}
            </AppText>
          ))}
        </View>
      )}
    </>
  );
}

interface ContentProps {
  money: MoneyMonth;
  today: Day;
  isChanging: boolean;
  setIsChanging: (isChanging: boolean) => void;
  onChoose: (month: Month) => void;
}

function Content({ money, today, isChanging, setIsChanging, onChoose }: ContentProps) {
  const router = useRouter();
  const { entries, byCategory, budget, hasSamples, otherCurrencies, months, currency } = money;
  if (isChanging) return <BudgetPart money={money} today={today} onDone={() => setIsChanging(false)} />;
  return (
    <>
      <View className="flex-row flex-wrap gap-2.5 px-1">
        <Button title="Add spending or income" icon={Plus} role="link" onPress={() => router.push("/money/new")} />
        <Button title={budget === null ? "Set a budget" : "Change the budget"} look="quiet" onPress={() => setIsChanging(true)} />
      </View>
      {hasSamples && (
        <View className="px-1">
          <AppText color="quiet">{moneyTexts.hasSamples}</AppText>
          <TextLink href="/settings" title={moneyTexts.removeSamples} />
        </View>
      )}
      {otherCurrencies.length > 0 && (
        <AppText color="quiet" className="px-1 text-base">
          {moneyTexts.otherCurrencies(otherCurrencies)}
        </AppText>
      )}
      {entries.length === 0 && <StateMessage icon={Wallet} title="Nothing in this month" text={moneyTexts.noEntries} />}
      {byCategory.length > 0 && (
        <Part title="Where it went">
          <CategoryBars byCategory={byCategory} currency={currency} />
        </Part>
      )}
      {months.some(({ spent }) => spent > 0) && (
        <Part title="Spent in six months">
          <MonthChart money={money} today={today} onChoose={onChoose} />
        </Part>
      )}
      <Entries money={money} today={today} />
    </>
  );
}

/** A long month shows this many entries at first. */
const mostEntries = 50;

function Entries({ money: { entries, currency }, today }: { money: MoneyMonth; today: Day }) {
  const [isAll, setIsAll] = useState(false);
  return (
    <>
      {firstEntries(entriesByDay(entries), isAll ? entries.length : mostEntries).map(({ day, spent, entries: ofDay }) => (
        <View key={day} className="px-1 pt-2">
          <View className="flex-row flex-wrap items-baseline justify-between gap-x-4 pb-1">
            <AppText accessibilityRole="header" weight="semibold" className="text-xl">
              {dayText(day, today)}
            </AppText>
            {spent > 0 && <AppText color="quiet">{moneyText(spent, currency)}</AppText>}
          </View>
          {ofDay.map((entry) => (
            <EntryRow key={entry.id} entry={entry} />
          ))}
        </View>
      ))}
      {!isAll && entries.length > mostEntries && (
        <Button title={`Show all ${entries.length} entries`} look="quiet" onPress={() => setIsAll(true)} className="self-start" />
      )}
    </>
  );
}
