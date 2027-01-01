import type { Member } from "../ports/group-repository.ts";
import type { StoredMessage } from "../ports/message-repository.ts";

const always = ["Sounds good to me.", "I like that.", "Let me think about it until tomorrow.", "Yes, let us do it like this.", "I am on my way home now. I write more later.", "Good to know!"];
const greetings = ["Hi! Nice to hear from you.", "Hello! How is your day?"];
const answers = ["Good question. I would say yes.", "I am not sure. What do the others think?", "Yes, that works for me."];

/** What one of the sample people says to the last message. All of it is ready-made, and the page says so. */
export function sampleReply({ kind, text, photo, number }: Pick<StoredMessage, "kind" | "text" | "photo" | "number">, people: Member[]): { by: Member; text: string } {
  // Somebody else each time, and the same again for the same message.
  const pick = <One>(list: One[]): One => list[number % list.length]!;
  const words = text.toLowerCase();
  const line = () => {
    if (kind === "todo") return "I have seen it. Thank you for the list!";
    if (photo) return "What a nice photo!";
    if (/^(hi|hey|hello|salam|assalamu)\b|^(হ্যালো|সালাম)/u.test(words)) return pick(greetings);
    if (/\b(thanks|thank you|dhonnobad)\b|ধন্যবাদ/u.test(words)) return "You are welcome!";
    if (/[?？]\s*$/u.test(words)) return pick(answers);
    return pick(always);
  };
  return { by: pick(people), text: line() };
}
