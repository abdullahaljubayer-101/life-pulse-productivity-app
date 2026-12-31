import { useQueryClient } from "@tanstack/react-query";
import { Avatar } from "../../components/avatar.tsx";
import { sessionQuery } from "./session.ts";
import { useProfile } from "./use-session.ts";

const shortestPause = 30_000;
let askedAt = 0;

/** The photo of the person who is logged in. */
export function MyAvatar({ size }: { size: number }) {
  const { name, photoUrl } = useProfile();
  const queryClient = useQueryClient();
  return (
    <Avatar
      name={name}
      photoUrl={photoUrl}
      size={size}
      onBroken={() => {
        // A link to a photo is over after a minute, and the next answer has a new one.
        // The pause is for a storage that does not answer at all. Without it, this would never stop asking.
        if (Date.now() - askedAt < shortestPause) return;
        askedAt = Date.now();
        void queryClient.invalidateQueries(sessionQuery);
      }}
    />
  );
}
