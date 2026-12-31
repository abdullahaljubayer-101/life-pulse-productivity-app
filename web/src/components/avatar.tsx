import { initialOf } from "@life-pulse/shared";
import { useState } from "react";

interface AvatarProps {
  name: string;
  photoUrl: string | null;
  size: number;
  /** The photo could not be shown. The letter is there already. */
  onBroken?: () => void;
}

/** The photo of a person, or the first letter of the name. The name itself always stands next to it. */
export function Avatar({ name, photoUrl, size, onBroken }: AvatarProps) {
  // The address of a photo only works for a minute, so an old one can fail.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const showLetter = () => {
    setBrokenUrl(photoUrl);
    onBroken?.();
  };
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-groups font-semibold text-on-block"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {photoUrl && photoUrl !== brokenUrl ? (
        <img src={photoUrl} alt="" className="size-full object-cover" onError={showLetter} />
      ) : (
        initialOf(name)
      )}
    </span>
  );
}
