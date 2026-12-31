import { entryAmount, entryDetail, entryTitle, pictureOf, type Day, type Entry } from "@life-pulse/shared";
import { Link } from "react-router";
import { useHere } from "../plans/use-back.ts";
import { useProfile } from "../session/use-session.ts";
import { entryIcons } from "./entry-icons.ts";

/** One line of a list. With `today`, it says its day too. */
export function EntryRow({ entry, today }: { entry: Entry; today?: Day }) {
  const { demo } = useProfile();
  const here = useHere();
  const Icon = entryIcons[pictureOf(entry)];
  const detail = [entryDetail(entry, today), entry.isSample && !demo && "Sample"].filter(Boolean).join(", ");
  return (
    <li>
      <Link to={`/money/${entry.id}`} state={here} className="flex min-h-14 items-center gap-3 py-1.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-money text-on-block">
          <Icon aria-hidden size={20} />
        </span>
        {/* With big letters or a big amount, the amount goes below the title. */}
        <span className="flex min-w-0 grow flex-wrap items-center justify-between gap-x-4">
          <span className="flex min-w-0 grow basis-28 flex-col">
            <span className="font-medium wrap-anywhere">{entryTitle(entry)}</span>
            {detail && <span className="text-sm wrap-anywhere text-quiet-text">{detail}</span>}
          </span>
          <span className="min-w-0 font-semibold wrap-anywhere">{entryAmount(entry)}</span>
        </span>
      </Link>
    </li>
  );
}
