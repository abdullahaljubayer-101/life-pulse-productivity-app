import { ApiError, checkInputs, type FieldErrors } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { AccessibilityInfo } from "react-native";
import type { z } from "zod";

interface SendOptions<Input, Answer> {
  /** The names of the inputs on this page. */
  names: string[];
  schema: z.ZodType<Input>;
  send: (input: Input) => Promise<Answer>;
  onDone?: (answer: Answer, input: Input) => unknown;
}

/**
 * Checks inputs, sends them, and says what is wrong with which one. A screen reader reads the first problem.
 * For a form that keeps its inputs itself.
 */
export function useSend<Input, Answer>({ names, schema, send, onDone }: SendOptions<Input, Answer>) {
  const [errors, setErrors] = useState<FieldErrors>({});

  const showErrors = (all: FieldErrors) => {
    // The API names the inner parts of an input too, like "repeat.until". They belong to the input "repeat".
    const byInput = Object.entries(all).map(([name, text]) => [name.split(".")[0]!, text] as const);
    // A problem without an input on this page is shown below the form instead.
    const shown = Object.fromEntries(byInput.filter(([name]) => names.includes(name)));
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
    errors,
    submit: (inputs: unknown) => {
      if (request.isPending) return;
      request.reset();
      const checked = checkInputs(schema, inputs);
      showErrors("errors" in checked ? checked.errors : {});
      if ("data" in checked) request.mutate(checked.data);
    },
    message: request.error && Object.keys(errors).length === 0 ? request.error.message : null,
    isSending: request.isPending,
    isDone: request.isSuccess,
  };
}

interface FormOptions<Input, Answer, Name extends string> extends Omit<SendOptions<Input, Answer>, "names"> {
  /** The inputs of the form and what stands in them first. */
  first: Record<Name, string>;
}

/** The same for a form that has only text fields. */
export function useForm<Input, Answer, Name extends string>({ first, ...options }: FormOptions<Input, Answer, Name>) {
  const [values, setValues] = useState(first);
  const { errors, submit, ...state } = useSend({ names: Object.keys(first), ...options });
  return {
    /** Everything that a `TextField` needs. */
    field: (name: Name) => ({
      value: values[name],
      error: errors[name],
      onChangeText: (value: string) => setValues((before) => ({ ...before, [name]: value })),
    }),
    submit: () => submit(values),
    ...state,
  };
}
