import { ApiError, checkInputs, type FieldErrors } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import type { z } from "zod";

interface FormOptions<Input, Answer> {
  schema: z.ZodType<Input>;
  send: (input: Input) => Promise<Answer>;
  onDone: (answer: Answer, input: Input) => unknown;
}

/** Checks the inputs, sends them, and shows every problem at its input. The focus goes to the first one. */
export function useForm<Input, Answer>({ schema, send, onDone }: FormOptions<Input, Answer>) {
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const request = useMutation({
    mutationFn: send,
    onSuccess: onDone,
    onError: (error) => {
      // A problem without an input on this page is shown below the form instead.
      const fields = error instanceof ApiError ? Object.entries(error.fields) : [];
      setErrors(Object.fromEntries(fields.filter(([name]) => form.current?.elements.namedItem(name))));
    },
  });

  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [errors]);

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (request.isPending) return;
    request.reset();
    const checked = checkInputs(schema, Object.fromEntries(new FormData(event.currentTarget)));
    setErrors("errors" in checked ? checked.errors : {});
    if ("data" in checked) request.mutate(checked.data);
  };

  return {
    /** Belongs on the form. The browser shows no messages of its own, because ours are clearer. */
    form: { ref: form, onSubmit, noValidate: true },
    errors,
    message: request.error && Object.keys(errors).length === 0 ? request.error.message : null,
    isSending: request.isPending,
    isDone: request.isSuccess,
  };
}
