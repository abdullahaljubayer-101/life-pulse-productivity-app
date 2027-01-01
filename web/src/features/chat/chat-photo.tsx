import { photoLinkSchema, type Message } from "@life-pulse/shared";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getFromApi } from "../../api/client.ts";

/** The address works for five minutes, and a little less here, so it does not end between the answer and the picture. */
const fresh = 4 * 60_000;
const photoQuery = (groupId: string, id: string) =>
  queryOptions({
    queryKey: ["chat-photo", groupId, id],
    queryFn: () => getFromApi(`/groups/${groupId}/photos/${id}`, photoLinkSchema),
    staleTime: fresh,
    gcTime: fresh,
    // A picture that is there already needs no new address.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

/** The place is as big as the photo from the start, so nothing moves when it comes. */
export function ChatPhoto({ groupId, photo: { id, width, height }, name }: { groupId: string; photo: NonNullable<Message["photo"]>; name: string }) {
  const box = useRef<HTMLButtonElement>(null);
  const isNear = useIsNear(box);
  const queryClient = useQueryClient();
  const { data, error } = useQuery({ ...photoQuery(groupId, id), enabled: isNear });
  const [isBroken, setIsBroken] = useState(false);
  const label = `Photo of ${name === "You" ? "you" : name}`;

  const open = async () => {
    // The tab has to open at once, or the browser takes it for advertising. Its address comes a moment later.
    const tab = window.open("", "_blank");
    if (!tab) return;
    tab.opener = null;
    await queryClient.fetchQuery(photoQuery(groupId, id)).then(
      ({ url }) => (tab.location.href = url),
      () => tab.close(),
    );
  };
  return (
    <button
      ref={box}
      type="button"
      aria-label={`Open the ${label.toLowerCase().replace(name.toLowerCase(), name)}`}
      onClick={() => void open()}
      className="flex max-h-96 w-72 max-w-full cursor-pointer items-center justify-center overflow-hidden rounded-[1.15rem] bg-line text-quiet-text"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {error || isBroken ? (
        <ImageOff aria-hidden size={28} />
      ) : (
        data && <img src={data.url} alt={label} width={width} height={height} className="size-full object-cover" onError={() => setIsBroken(true)} />
      )}
    </button>
  );
}

/** `true` as soon as it is nearly on the screen. Fifty photos far above ask for nothing. */
function useIsNear(box: React.RefObject<HTMLElement | null>): boolean {
  const [isNear, setIsNear] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (isNear || !box.current) return;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setIsNear(true), { rootMargin: "400px" });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [isNear, box]);
  return isNear;
}
