import { Injectable, type PipeTransform } from "@nestjs/common";
import { isDay } from "@life-pulse/shared";
import { AppError } from "../errors/app-error.ts";

/** For the day in an address, like "2026-12-31". */
@Injectable()
export class DayPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isDay(value)) throw new AppError("not_found", "There is nothing at this address.");
    return value;
  }
}
