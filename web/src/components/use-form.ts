import { ApiError, checkInputs, type FieldErrors } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import type { z } from "zod";

interface FormOptions<Input, Answer> {
  schema: z.ZodType<Input>;
  send: (input: Input) => Promise<Answer>;
  onDone: (answer: Answer, input: Input) => unknown;
  /** For a form that keeps its inputs itself. Without it, they are read from the page. */
  read?: () => unknown;
}

/** Checks the inputs, sends them, and shows every problem at its input. The focus goes to the first one. */
export function useForm<Input, Answer>({ schema, send, onDone, read }: FormOptions<Input, Answer>) {
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const request = useMutation({
    mutationFn: send,
    onSuccess: onDone,
    onError: (error) => {
      // A problem without an input on this page is shown below the form instead.
      // The API names the inner parts of an input too, like "repeat.until". They belong to the input "repeat".
      const fields = error instanceof ApiError ? Object.entries(error.fields).map(([name, text]) => [name.split(".")[0]!, text] as const) : [];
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
    const checked = checkInputs(schema, read ? read() : Object.fromEntries(new FormData(event.currentTarget)));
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
