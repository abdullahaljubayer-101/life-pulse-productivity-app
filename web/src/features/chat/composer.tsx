import { chatTexts, maxMessageLength, newId, shortMessage, type ChatRoom, type Message, type NameOf } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { Image, ListChecks, SendHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ErrorText } from "../../components/error-text.tsx";
import { shrinkPhoto } from "../settings/shrink-photo.ts";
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

/** In pixels, so the field for the words keeps its room when somebody reads with very big letters. */
const roundButton = "flex size-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full disabled:opacity-50";

/** What somebody has written and not sent, for each group, until the page is loaded again. */
const drafts = new Map<string, string>();

export function Composer({ room, groupId, writing, nameOf, onEnd }: ComposerProps) {
  const first = writing.kind === "edit" ? writing.message.text : writing.kind === "new" ? (drafts.get(groupId) ?? "") : "";
  const [text, setText] = useState(first);
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const files = useRef<HTMLInputElement>(null);
  /** Belongs to this photo, so a second try never makes a second message. */
  const photoId = useRef("");
  const isEdit = writing.kind === "edit";
  const replyTo = writing.kind === "answer" ? quoteOf(writing.message) : null;

  // Somebody has pressed "Answer" or "Change" and wants to write.
  useEffect(() => {
    if (writing.kind !== "new") field.current?.focus();
  }, [writing]);
  useEffect(() => () => (photo ? URL.revokeObjectURL(photo.url) : undefined), [photo]);

  const write = (next: string) => {
    setText(next);
    if (writing.kind === "new") drafts.set(groupId, next);
  };
  const end = () => {
    write("");
    setPhoto(null);
    onEnd();
  };
  const send = useMutation({
    mutationFn: async () => {
      if (writing.kind === "edit") return room.edit(writing.message.id, text.trim());
      if (!photo) return room.send({ text, replyTo });
      const form = new FormData();
      // The words come first, so the API has them when it reads the photo.
      form.set("id", photoId.current);
      form.set("text", text.trim());
      if (replyTo) form.set("replyToId", replyTo.id);
      form.set("photo", await shrinkPhoto(photo.file), "photo.jpg");
      await room.sendPhoto(form);
    },
    onSuccess: end,
  });
  const isEmpty = text.trim() === "" && !photo;
  const submit = () => {
    if (!isEmpty && !send.isPending) send.mutate();
  };

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {writing.kind !== "new" && (
        <div className="flex items-center gap-2 rounded-2xl bg-quiet-surface py-1 pr-1 pl-4">
          <p className="flex min-w-0 grow flex-col text-sm">
            <span className="font-semibold">{isEdit ? "Change your message" : `Answer to ${nameOf(writing.message.author)}`}</span>
            <span className="truncate text-quiet-text">{isEdit ? chatTexts.editHint : shortMessage({ ...writing.message, hasPhoto: writing.message.photo !== null })}</span>
          </p>
          <button type="button" aria-label={isEdit ? "Do not change it" : "Do not answer"} onClick={onEnd} className={roundButton}>
            <X aria-hidden size={20} />
          </button>
        </div>
      )}
      {photo && (
        <div className="flex items-center gap-3 rounded-2xl bg-quiet-surface p-2">
          <img src={photo.url} alt="The photo that you have chosen" className="size-16 rounded-xl object-cover" />
          <p role="status" className="grow text-sm text-quiet-text">
            {send.isPending ? "Sending the photo" : "You can write something about it."}
          </p>
          <button type="button" aria-label="Remove the photo" disabled={send.isPending} onClick={() => setPhoto(null)} className={roundButton}>
            <X aria-hidden size={20} />
          </button>
        </div>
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
      {send.error && <ErrorText>{send.error.message}</ErrorText>}
      <div className="flex items-end gap-1">
        {!isEdit && (
          <>
            <button type="button" aria-label="Send a photo" disabled={send.isPending} onClick={() => files.current?.click()} className={`${roundButton} mb-0.5`}>
              <Image aria-hidden size={24} />
            </button>
            <button type="button" aria-label="Send a to-do" aria-expanded={isPicking} disabled={send.isPending} onClick={() => setIsPicking(!isPicking)} className={`${roundButton} mr-1 mb-0.5`}>
              <ListChecks aria-hidden size={24} />
            </button>
            <input
              ref={files}
              type="file"
              accept="image/*"
              aria-label="Photo"
              tabIndex={-1}
              className="hidden"
              onChange={(event) => {
                const [file] = event.target.files ?? [];
                if (file) {
                  photoId.current = newId();
                  setPhoto({ file, url: URL.createObjectURL(file) });
                  send.reset();
                  field.current?.focus();
                }
                // So the same file can be chosen again after a problem.
                event.target.value = "";
              }}
            />
          </>
        )}
        <textarea
          ref={field}
          rows={1}
          value={text}
          aria-label="Message"
          placeholder="Message"
          maxLength={maxMessageLength}
          enterKeyHint="send"
          onChange={(event) => {
            write(event.target.value);
            if (!isEdit && event.target.value.trim() !== "") room.typing();
          }}
          onKeyDown={(event) => {
            // With a keyboard, Enter sends. On a phone it makes a new line, and the round button sends.
            const isSending = event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && !matchMedia("(pointer: coarse)").matches;
            if (event.key === "Escape" && writing.kind !== "new") onEnd();
            if (!isSending) return;
            event.preventDefault();
            submit();
          }}
          className="field-sizing-content max-h-40 min-h-12 min-w-0 grow resize-none rounded-3xl border-2 border-line bg-background px-4 py-2.5 placeholder:text-quiet-text"
        />
        <button type="submit" aria-label={isEdit ? "Save" : "Send"} disabled={isEmpty || send.isPending} className="ml-1 flex size-[48px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-text text-background disabled:opacity-50">
          <SendHorizontal aria-hidden size={22} />
        </button>
      </div>
    </form>
  );
}

const quoteOf = ({ id, author, text, photo }: Message): NonNullable<Message["replyTo"]> => ({
  id,
  author: author && { id: author.id, name: author.name },
  text: text.slice(0, 120),
  hasPhoto: photo !== null,
  isDeleted: false,
});
