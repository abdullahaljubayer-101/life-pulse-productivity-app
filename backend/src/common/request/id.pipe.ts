import { Injectable, type PipeTransform } from "@nestjs/common";
import { z } from "zod";
import { AppError } from "../errors/app-error.ts";

/** One answer for what never existed, was deleted, or belongs to somebody else, so nobody learns which one it is. */
export const notHere = (what: string) => new AppError("not_found", `This ${what} is not here any more.`);

/** For the id in an address: `@Param("id", IdPipe) id: string`. The database would stop with an error at any other text. */
@Injectable()
export class IdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!z.uuid().safeParse(value).success) throw new AppError("not_found", "There is nothing at this address.");
    return value;
  }
}
