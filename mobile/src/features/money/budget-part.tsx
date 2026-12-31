import {
  amountInput, budgetSchema, currencies, monthNameText, moneyTexts, readAmount, setBudgetSchema, type Day, type MoneyMonth, type SetBudget,
} from "@life-pulse/shared";
import { useState } from "react";
import { sendToApi } from "../../api/client.ts";
import { Block } from "../../components/block.tsx";
import { Button } from "../../components/button.tsx";
import { FormEnd } from "../../components/form-end.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useSend } from "../../components/use-form.ts";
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
  const { errors, submit, message, isSending } = useSend({
    names: ["amount"],
    schema: setBudgetSchema,
    send: (input: SetBudget) => sendToApi("PUT", `/money/budgets/${month}`, budgetSchema, input),
    onDone: async () => {
      await refresh();
      onDone();
    },
  });
  // Somebody who empties the input does not want a budget any more.
  const save = () => submit({ amount: amount.trim() === "" ? null : (readAmount(amount) ?? NaN), currency });
  return (
    <Block color="quietSurface" className="gap-4">
      <TextField
        autoFocus
        label={`Budget for ${monthNameText(month, today)} (${currencies[currency].sign})`}
        keyboardType="decimal-pad"
        value={amount}
        hint={`${moneyTexts.budget} Leave it empty for no budget.`}
        error={errors.amount}
        onChangeText={setAmount}
      />
      <FormEnd button="Save the budget" form={{ submit: save, message, isSending }} />
      <Button title="Go back" look="outline" onPress={onDone} />
    </Block>
  );
}
