import { logoBars } from "@life-pulse/shared";

interface LogoProps {
  height: number;
  /** `text` follows the theme, `block` is for a coloured block, where the logo is always dark. */
  on?: "text" | "block";
}

export function Logo({ height, on = "text" }: LogoProps) {
  return (
    <span role="img" aria-label="Life Pulse logo" className="flex items-center gap-[0.1em]" style={{ fontSize: height }}>
      {logoBars.map((share, place) => (
        <span
          key={place}
          className={`w-[0.2em] rounded-full ${on === "block" ? "bg-on-block" : "bg-text"}`}
          style={{ height: `${share}em` }}
        />
      ))}
    </span>
  );
}
