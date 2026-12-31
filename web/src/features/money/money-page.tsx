import {
  dayIn, dayText, entriesByDay, firstEntries, isMonth, monthAfter, moneyLeft, moneyText, moneyTexts, monthNameText, monthOf, nextMonthOf, sections,
  shareOf, type Day, type MoneyMonth,
} from "@life-pulse/shared";
import { ChevronLeft, ChevronRight, Plus, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { Button, ButtonLink } from "../../components/button.tsx";
import { CategoryBars } from "../../components/category-bars.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { Part } from "../../components/part.tsx";
import { ProgressBar } from "../../components/progress-bar.tsx";
import { SearchLink } from "../../components/search-link.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { moneyQuery } from "../plans/plans.ts";
import { usePlans } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";
import { BudgetPart } from "./budget-part.tsx";
import { EntryRow } from "./entry-row.tsx";
import { MonthChart } from "./month-chart.tsx";

/** The month is in the address, so it is still there after a look at an entry. */
export function MoneyPage() {
  usePageTitle(sections.money.name);
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  const [params, setParams] = useSearchParams();
  const asked = params.get("month") ?? "";
  const month = isMonth(asked) && asked <= monthOf(today) ? asked : monthOf(today);
  const question = usePlans(moneyQuery(month));
  const { data } = question;
  const choose = (next: string) => setParams(next === monthOf(today) ? {} : { month: next }, { replace: true });
  const next = nextMonthOf(month, monthOf(today));

  return (
    <>
      <PageHeader title={monthNameText(month, today)} color="money" action={<SearchLink />}>
        {data && <Numbers money={data} />}
        <div className="flex flex-wrap gap-2">
          <Button look="block-outline" className="px-3" aria-label="Month before" onClick={() => choose(monthAfter(month, -1))}>
            <ChevronLeft aria-hidden size={20} />
          </Button>
          <Button look="block-outline" className="px-3" aria-label="Next month" disabled={next === null} onClick={() => next && choose(next)}>
            <ChevronRight aria-hidden size={20} />
          </Button>
        </div>
      </PageHeader>
      <Answer question={question}>{(money) => <Content key={money.month + money.currency} money={money} today={today} />}</Answer>
    </>
  );
}

function Numbers({ money }: { money: MoneyMonth }) {
  const { spent, income, budget, currency } = money;
  const { label, text } = moneyLeft(money);
  return (
    <div className="flex flex-col gap-2">
      <p className="flex flex-col">
        <span className="font-medium">{label}</span>
        <span className="text-4xl font-semibold wrap-anywhere md:text-5xl">{text}</span>
      </p>
      {budget !== null && (
        <>
          <ProgressBar label="Spent of the budget" share={shareOf(spent, budget)} />
          <p className="flex flex-wrap justify-between gap-x-4">
            <span className="min-w-0 wrap-anywhere">{moneyText(spent, currency)} spent</span>
            <span className="min-w-0 wrap-anywhere">{moneyText(budget, currency)} budget</span>
          </p>
        </>
      )}
      {income > 0 && <p className="wrap-anywhere">{moneyText(income, currency)} income</p>}
    </div>
  );
}

/** A long month shows this many entries at first. */
const mostEntries = 50;

function Content({ money, today }: { money: MoneyMonth; today: Day }) {
  const [isChanging, setIsChanging] = useState(false);
  const { entries, byCategory, budget, hasSamples, otherCurrencies, months, currency } = money;
  return (
    <>
      <div className="flex flex-wrap gap-2.5 px-1">
        <ButtonLink to="/money/new">
          <Plus aria-hidden size={20} />
          Add spending or income
        </ButtonLink>
        {!isChanging && (
          <Button look="quiet" onClick={() => setIsChanging(true)}>
            {budget === null ? "Set a budget" : "Change the budget"}
          </Button>
        )}
      </div>
      {isChanging && <BudgetPart money={money} today={today} onDone={() => setIsChanging(false)} />}
      {hasSamples && (
        <p className="px-1">
          {moneyTexts.hasSamples}{" "}
          <Link to="/settings" className="font-medium underline">
            {moneyTexts.removeSamples}
          </Link>
        </p>
      )}
      {otherCurrencies.length > 0 && <p className="max-w-2xl px-1 text-quiet-text">{moneyTexts.otherCurrencies(otherCurrencies)}</p>}
      {entries.length === 0 && <StateMessage icon={Wallet} title="Nothing in this month" text={moneyTexts.noEntries} />}
      <div className="grid items-start gap-8 px-1 pt-2 lg:grid-cols-2 lg:gap-x-12">
        <div className="flex min-w-0 flex-col gap-8 empty:hidden">
          {byCategory.length > 0 && (
            <Part title="Where it went">
              <CategoryBars overview={money} on="page" />
            </Part>
          )}
          {months.some(({ spent }) => spent > 0) && (
            <Part title="Spent in six months">
              <MonthChart money={money} today={today} />
            </Part>
          )}
        </div>
        {entries.length > 0 && <Entries entries={entries} currency={currency} today={today} />}
      </div>
    </>
  );
}

function Entries({ entries, currency, today }: Pick<MoneyMonth, "entries" | "currency"> & { today: Day }) {
  const [isAll, setIsAll] = useState(false);
  const days = entriesByDay(entries);
  return (
    <div className="flex min-w-0 flex-col gap-6">
      {firstEntries(days, isAll ? entries.length : mostEntries).map(({ day, spent, entries: ofDay }) => (
        <section key={day}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 pb-1">
            <h2 className="text-xl font-semibold">{dayText(day, today)}</h2>
            {spent > 0 && <span className="text-quiet-text">{moneyText(spent, currency)}</span>}
          </div>
          <ul>
            {ofDay.map((entry) => (
              <EntryRow key={entry.id} entry={entry} />
            ))}
          </ul>
        </section>
      ))}
      {!isAll && entries.length > mostEntries && (
        <Button look="quiet" className="self-start" onClick={() => setIsAll(true)}>
          Show all {entries.length} entries
        </Button>
      )}
    </div>
  );
}
