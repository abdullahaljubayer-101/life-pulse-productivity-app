import { chatTexts, maxMessageLength, newId, shortMessage, type ChatRoom, type Message, type NameOf } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import type { File } from "expo-file-system";
import { Image as ImageIcon, ListChecks, SendHorizontal, X, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Image, Pressable, TextInput, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { Icon } from "../../components/icon.tsx";
import { useColors } from "../../components/use-colors.ts";
import { choosePhoto } from "../settings/choose-photo.ts";
import { TodoPicker } from "./todo-picker.tsx";

/** What the field is for right now. */
export type Writing = { kind: "new" } | { kind: "answer" | "edit"; message: Message };

interface ComposerProps {
  room: ChatRoom;
  groupId: string;
  writing: Writing;
  nameOf: NameOf;
  onEnd: () => void;
}

/** What somebody has written and not sent, for each chat, until the app is closed. The next person has other chats. */
const drafts = new WeakMap<ChatRoom, string>();

export function Composer({ room, groupId, writing, nameOf, onEnd }: ComposerProps) {
  const colors = useColors();
  const first = writing.kind === "edit" ? writing.message.text : writing.kind === "new" ? (drafts.get(room) ?? "") : "";
  const [text, setText] = useState(first);
  /** The id belongs to this photo, so a second try never makes a second message. */
  const [photo, setPhoto] = useState<{ file: File; id: string } | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const isEdit = writing.kind === "edit";
  const replyTo = writing.kind === "answer" ? quoteOf(writing.message) : null;

  const write = (next: string) => {
    setText(next);
    if (writing.kind === "new") drafts.set(room, next);
  };
  const end = () => {
    write("");
    setPhoto(null);
    onEnd();
  };
  const choose = useMutation({
    mutationFn: choosePhoto,
    onSuccess: (file) => {
      if (!file) return;
      send.reset();
      setPhoto({ file, id: newId() });
    },
  });
  const send = useMutation({
    mutationFn: async () => {
      if (writing.kind === "edit") return room.edit(writing.message.id, text.trim());
      if (!photo) return room.send({ text, replyTo });
      const form = new FormData();
      // The words come first, so the API has them when it reads the photo.
      form.append("id", photo.id);
      form.append("text", text.trim());
      if (replyTo) form.append("replyToId", replyTo.id);
      form.append("photo", photo.file);
      await room.sendPhoto(form);
    },
    onSuccess: end,
  });
  const error = send.error ?? choose.error;
  const isEmpty = text.trim() === "" && !photo;

  return (
    <View className="gap-2">
      {writing.kind !== "new" && (
        <View className="flex-row items-center gap-2 rounded-2xl bg-quiet-surface py-1 pl-4 pr-1">
          <View className="flex-1">
            <AppText maxFontSizeMultiplier={1.4} numberOfLines={1} weight="semibold" className="text-sm">
              {isEdit ? "Change your message" : `Answer to ${nameOf(writing.message.author)}`}
            </AppText>
            <AppText maxFontSizeMultiplier={1.4} numberOfLines={1} color="quiet" className="text-sm">
              {isEdit ? chatTexts.editHint : shortMessage({ ...writing.message, hasPhoto: writing.message.photo !== null })}
            </AppText>
          </View>
          <SmallButton icon={X} label={isEdit ? "Do not change it" : "Do not answer"} onPress={onEnd} />
        </View>
      )}
      {photo && (
        <View className="flex-row items-center gap-3 rounded-2xl bg-quiet-surface p-2">
          <Image accessibilityLabel="The photo that you have chosen" source={{ uri: photo.file.uri }} className="size-16 rounded-xl" />
          <AppText maxFontSizeMultiplier={1.4} accessibilityLiveRegion="polite" color="quiet" className="flex-1 text-sm">
            {send.isPending ? "Sending the photo" : "You can write something about it."}
          </AppText>
          <SmallButton icon={X} label="Remove the photo" disabled={send.isPending} onPress={() => setPhoto(null)} />
        </View>
      )}
      {isPicking && (
        <TodoPicker
          groupId={groupId}
          onPick={(todoId) => {
            room.send({ text, replyTo, todoId });
            setIsPicking(false);
            end();
          }}
          onClose={() => setIsPicking(false)}
        />
      )}
      {error && <ErrorText>{error.message}</ErrorText>}
      <View className="flex-row items-end gap-1">
        {!isEdit && (
          <>
            <SmallButton icon={ImageIcon} label="Send a photo" disabled={send.isPending || choose.isPending} onPress={() => choose.mutate()} />
            <SmallButton icon={ListChecks} label="Send a to-do" disabled={send.isPending} onPress={() => setIsPicking(!isPicking)} />
          </>
        )}
        {/* The size stands in brackets, because "text-base" also sets a line height, and an iPhone then writes too low. */}
        <TextInput
          // Somebody has pressed "Answer" or "Change" and wants to write.
          autoFocus={writing.kind !== "new"}
          multiline
          value={text}
          accessibilityLabel="Message"
          testID="message-field"
          placeholder="Message"
          placeholderTextColor={colors.quietText}
          maxLength={maxMessageLength}
          maxFontSizeMultiplier={1.6}
          onChangeText={(next) => {
            write(next);
            if (!isEdit && next.trim() !== "") room.typing();
          }}
          className="max-h-32 min-h-12 flex-1 rounded-3xl border-2 border-line px-4 py-2.5 font-sans text-[16px] text-text"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isEdit ? "Save" : "Send"}
          accessibilityState={{ disabled: isEmpty || send.isPending }}
          testID="send"
          disabled={isEmpty || send.isPending}
          onPress={() => send.mutate()}
          className={`ml-1 size-12 items-center justify-center rounded-full bg-text active:opacity-80 ${isEmpty || send.isPending ? "opacity-50" : ""}`}
        >
          <Icon icon={SendHorizontal} size={22} color="background" />
        </Pressable>
      </View>
    </View>
  );
}

function SmallButton({ icon, label, disabled = false, onPress }: { icon: LucideIcon; label: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`size-12 items-center justify-center rounded-full active:opacity-70 ${disabled ? "opacity-50" : ""}`}
    >
      <Icon icon={icon} size={24} />
    </Pressable>
  );
}

const quoteOf = ({ id, author, text, photo }: Message): NonNullable<Message["replyTo"]> => ({
  id,
  author: author && { id: author.id, name: author.name },
  text: text.slice(0, 120),
  hasPhoto: photo !== null,
  isDeleted: false,
});
