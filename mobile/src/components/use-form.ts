import { ApiError, checkInputs, type FieldErrors } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { AccessibilityInfo } from "react-native";
import type { z } from "zod";

interface FormOptions<Input, Answer, Name extends string> {
  /** The inputs of the form and what stands in them first. */
  first: Record<Name, string>;
  schema: z.ZodType<Input>;
  send: (input: Input) => Promise<Answer>;
  onDone: (answer: Answer, input: Input) => unknown;
}

/** Checks the inputs, sends them, and shows every problem at its input. A screen reader reads the first one. */
export function useForm<Input, Answer, Name extends string>({ first, schema, send, onDone }: FormOptions<Input, Answer, Name>) {
  const [values, setValues] = useState(first);
  const [errors, setErrors] = useState<FieldErrors>({});

  const showErrors = (all: FieldErrors) => {
    // A problem without an input on this page is shown below the form instead.
    const shown = Object.fromEntries(Object.entries(all).filter(([name]) => name in first));
    setErrors(shown);
    const [message] = Object.values(shown);
    if (message) AccessibilityInfo.announceForAccessibility(message);
  };

  const request = useMutation({
    mutationFn: send,
    onSuccess: onDone,
    onError: (error) => showErrors(error instanceof ApiError ? error.fields : {}),
  });

  return {
    /** Everything that a `TextField` needs. */
    field: (name: Name) => ({
      value: values[name],
      error: errors[name],
      onChangeText: (value: string) => setValues((before) => ({ ...before, [name]: value })),
    }),
    submit: () => {
      if (request.isPending) return;
      request.reset();
      const checked = checkInputs(schema, values);
      showErrors("errors" in checked ? checked.errors : {});
      if ("data" in checked) request.mutate(checked.data);
    },
    message: request.error && Object.keys(errors).length === 0 ? request.error.message : null,
    isSending: request.isPending,
    isDone: request.isSuccess,
  };
}
