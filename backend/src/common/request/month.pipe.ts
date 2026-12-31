import { Injectable, type PipeTransform } from "@nestjs/common";
import { isMonth } from "@life-pulse/shared";
import { AppError } from "../errors/app-error.ts";

/** For the month in an address, like "2026-12". */
@Injectable()
export class MonthPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isMonth(value)) throw new AppError("not_found", "There is nothing at this address.");
    return value;
  }
}
