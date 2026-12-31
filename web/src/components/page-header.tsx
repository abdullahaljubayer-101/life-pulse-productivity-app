import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { blockColors, type BlockColor } from "./block-colors.ts";

interface PageHeaderProps {
  title: string;
  color: BlockColor;
  /** A page that is not in the menu shows the way back. */
  back?: { to: string; name: string };
  children?: ReactNode;
}

/** The coloured top of a page. On a phone it reaches the edges of the screen, on a computer it is a block of its own. */
export function PageHeader({ title, color, back, children }: PageHeaderProps) {
  return (
    <header
      className={`-mx-4 -mt-4 flex flex-col gap-4 rounded-b-block px-5 pt-10 pb-5 md:mx-0 md:mt-0 md:rounded-block md:p-6 ${blockColors[color]}`}
    >
      {back && (
        <Link to={back.to} className="-mb-2 flex min-h-touch items-center gap-2 self-start font-medium">
          <ArrowLeft aria-hidden size={20} />
          {back.name}
        </Link>
      )}
      <h1 className="text-3xl font-semibold">{title}</h1>
      {children}
    </header>
  );
}
