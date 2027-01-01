import { photoLinkSchema, type Message } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { ImageOff, X } from "lucide-react-native";
import { useState } from "react";
import { Image, Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getFromApi } from "../../api/client.ts";
import { AppText } from "../../components/app-text.tsx";
import { Icon } from "../../components/icon.tsx";

/** The address works for five minutes, and a little less here, so it does not end between the answer and the picture. */
const fresh = 4 * 60_000;

/** The place is as big as the photo from the start, so nothing moves when it comes. A photo needs the internet. */
export function ChatPhoto({ groupId, photo: { id, width, height }, name }: { groupId: string; photo: NonNullable<Message["photo"]>; name: string }) {
  const [isBig, setIsBig] = useState(false);
  const { data, error, refetch } = useQuery({
    queryKey: ["chat-photo", groupId, id],
    queryFn: () => getFromApi(`/groups/${groupId}/photos/${id}`, photoLinkSchema),
    staleTime: fresh,
    gcTime: fresh,
  });
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const url = data && data.url !== brokenUrl ? data.url : null;
  const label = `Photo of ${name === "You" ? "you" : name}`;
  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={label}
        onPress={() => (url ? setIsBig(true) : void refetch())}
        className="w-64 max-w-full items-center justify-center overflow-hidden rounded-[18px] bg-line"
        style={{ aspectRatio: Math.max(width / height, 0.7) }}
      >
        {url ? (
          <Image accessible={false} source={{ uri: url }} resizeMode="cover" onError={() => setBrokenUrl(url)} className="size-full" />
        ) : (
          (error ?? brokenUrl) !== null && (
            <View className="items-center gap-2 p-4">
              <Icon icon={ImageOff} size={28} color="quietText" />
              <AppText color="quiet" className="text-center text-sm">
                The photo could not be loaded. Tap to try again.
              </AppText>
            </View>
          )
        )}
      </Pressable>
      {isBig && url && <BigPhoto url={url} label={label} onClose={() => setIsBig(false)} />}
    </>
  );
}

function BigPhoto({ url, label, onClose }: { url: string; label: string; onClose: () => void }) {
  const { top } = useSafeAreaInsets();
  return (
    <Modal animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View className="flex-1 bg-black">
        <Image accessibilityLabel={label} source={{ uri: url }} resizeMode="contain" className="size-full" />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close the photo"
          onPress={onClose}
          className="absolute right-4 size-12 items-center justify-center rounded-full bg-on-block active:opacity-70"
          style={{ top: top + 12 }}
        >
          <Icon icon={X} size={24} color="white" />
        </Pressable>
      </View>
    </Modal>
  );
}
