import { logoBars } from "@life-pulse/shared";

/** The bars of the logo move like a pulse. They stand still for people who asked their device for less motion. */
export function Loading({ text }: { text: string }) {
  return (
    <div role="status" className="flex items-center gap-4">
      <span aria-hidden className="flex h-8 shrink-0 items-center gap-1">
        {logoBars.map((share, place) => (
          <span
            key={place}
            className="w-1.5 rounded-full bg-current motion-safe:animate-pulse"
            style={{ height: `${share * 100}%`, animationDelay: `${place * 120}ms` }}
          />
        ))}
      </span>
      <span>{text}</span>
    </div>
  );
}
