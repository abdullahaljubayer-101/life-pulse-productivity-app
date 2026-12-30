import { logoBars } from "@life-pulse/shared";

export function Logo({ height }: { height: number }) {
  return (
    <div role="img" aria-label="Life Pulse logo" className="flex items-center gap-[0.1em]" style={{ fontSize: height }}>
      {logoBars.map((share, place) => (
        <span key={place} className="w-[0.23em] rounded-full bg-on-block" style={{ height: `${share}em` }} />
      ))}
    </div>
  );
}
