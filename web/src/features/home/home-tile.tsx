import { sections, type SectionKey } from "@life-pulse/shared";
import { useId, type ReactNode } from "react";
import { Link } from "react-router";
import { blockColors } from "../../components/block-colors.ts";

interface HomeTileProps {
  section: SectionKey;
  name: string;
  /** Without it, the tile opens its part of the app. */
  to?: string;
  /** Next to the name. */
  detail?: string | null;
  className?: string;
  children: ReactNode;
}

/** One block on Home. The whole block is the link, and only a round check in it does something else. */
export function HomeTile({ section, name, to = `/${section}`, detail, className = "", children }: HomeTileProps) {
  const id = useId();
  return (
    <section className={`relative flex min-w-0 flex-col gap-2 rounded-block p-5 transition-opacity has-[a:hover]:opacity-90 ${blockColors[sections[section].color]} ${className}`}>
      <Link to={to} aria-labelledby={id} className="absolute inset-0 rounded-block" />
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={id} className="min-w-0 font-medium wrap-anywhere">
          {name}
        </h2>
        {detail && <span className="text-sm">{detail}</span>}
      </div>
      {children}
    </section>
  );
}

/** The number that counts. A long one, like a big amount, is smaller. */
export function BigText({ children }: { children: string }) {
  const size = children.length > 12 ? "text-2xl" : children.length > 6 ? "text-2xl min-[360px]:text-3xl lg:text-4xl" : "text-4xl lg:text-5xl";
  return <p className={`font-semibold wrap-anywhere ${size}`}>{children}</p>;
}

export const TileText = ({ children }: { children: ReactNode }) => <p className="text-sm">{children}</p>;
