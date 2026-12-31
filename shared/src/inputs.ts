import { z } from "zod";
import { isDay, isTime } from "./days.ts";

// Parts of many inputs. The messages stand under them.

export const textSchema = (max: number, empty: string) =>
  z.string(empty).trim().min(1, empty).max(max, `Please use ${max} letters or less.`);
/** For a text that somebody can leave out. */
export const optionalTextSchema = (max: number) => z.string().trim().max(max, `Please use ${max} letters or less.`);

export const daySchema = z.string("Please choose a date.").refine(isDay, "Please choose a date from the calendar.");
export const timeSchema = z.string("Please choose a time.").refine(isTime, "Please choose a time, like 5:30 pm.");
