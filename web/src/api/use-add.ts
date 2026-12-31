import { newId } from "@life-pulse/shared";
import { useState } from "react";
import type { z } from "zod";
import { sendToApi } from "./client.ts";

/**
 * Adds something new. When the answer gets lost, the person sends the form again with the same id, so the API saves it once.
 * After it worked, the next thing gets an id of its own.
 */
export function useAdd<Answer>(path: string, schema: z.ZodType<Answer>): (input: object) => Promise<Answer> {
  const [id, setId] = useState(newId);
  return async (input) => {
    const answer = await sendToApi("POST", path, schema, { ...input, id });
    setId(newId());
    return answer;
  };
}
