import { amountInput, budgetSchema, currencies, monthNameText, moneyTexts, readAmount, setBudgetSchema, type Day, type MoneyMonth, type SetBudget } from "@life-pulse/shared";
import { useState } from "react";
import { sendToApi } from "../../api/client.ts";
import { Button } from "../../components/button.tsx";
import { FormEnd } from "../../components/form-end.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { useRefreshPlans } from "../plans/plans.ts";

interface BudgetPartProps {
  money: MoneyMonth;
  today: Day;
  onDone: () => void;
}

/** Sets the budget of the month that is shown, and of the ones after it. */
export function BudgetPart({ money: { month, currency, budget }, today, onDone }: BudgetPartProps) {
  const refresh = useRefreshPlans();
  const [amount, setAmount] = useState(budget === null ? "" : amountInput(budget));
  const { form, errors, message, isSending } = useForm({
    schema: setBudgetSchema,
    // Somebody who empties the input does not want a budget any more.
    read: () => ({ amount: amount.trim() === "" ? null : (readAmount(amount) ?? NaN), currency }),
    send: (input: SetBudget) => sendToApi("PUT", `/money/budgets/${month}`, budgetSchema, input),
    onDone: async () => {
      await refresh();
      onDone();
    },
  });
  return (
    <form {...form} aria-label="Budget" className="flex max-w-md flex-col gap-4 rounded-block bg-quiet-surface p-5">
      <TextField
        autoFocus
        label={`Budget for ${monthNameText(month, today)} (${currencies[currency].sign})`}
        name="amount"
        inputMode="decimal"
        autoComplete="off"
        value={amount}
        hint={`${moneyTexts.budget} Leave it empty for no budget.`}
        error={errors.amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <FormEnd button="Save the budget" message={message} isSending={isSending} />
      <Button look="outline" onClick={onDone}>
        Go back
      </Button>
    </form>
  );
}
