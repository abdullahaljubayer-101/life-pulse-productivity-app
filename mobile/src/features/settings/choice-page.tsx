import type { ChangeProfile } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Check } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Icon } from "../../components/icon.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { Page } from "../../components/page.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useChangeProfile } from "./use-change-profile.ts";

interface ChoicePageProps<Value extends string> {
  title: string;
  /** What somebody has to know before the change. */
  about?: string;
  /** The name of the search. Without it, there is none. */
  search?: string;
  choices: { value: Value; name: string }[];
  value: Value;
  changeFor: (value: Value) => ChangeProfile;
}

/** One long list to choose from. A tap saves the choice and goes back. */
export function ChoicePage<Value extends string>({ title, about, search, choices, value, changeFor }: ChoicePageProps<Value>) {
  const router = useRouter();
  const save = useChangeProfile();
  const [wanted, setWanted] = useState("");
  const shown = choices.filter(({ name }) => name.toLowerCase().includes(wanted.trim().toLowerCase()));

  const choose = (choice: Value) =>
    save.mutate(changeFor(choice), { onSuccess: () => router.dismissTo("/settings") });

  return (
    <Page header={<PageHeader title={title} color="quietSurface" withBack backTo="/settings" />}>
      {about && <AppText color="quiet">{about}</AppText>}
      {search && <TextField label={search} autoCorrect={false} value={wanted} onChangeText={setWanted} />}
      <View accessibilityRole="radiogroup">
        {shown.map((choice) => {
          const isOn = choice.value === value;
          return (
            <Pressable
              key={choice.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: isOn }}
              disabled={save.isPending}
              onPress={() => choose(choice.value)}
              className="min-h-14 flex-row items-center justify-between gap-3 border-b border-line px-1 py-3 active:opacity-70"
            >
              <AppText weight={isOn ? "semibold" : "regular"} className="flex-1 text-base">
                {choice.name}
              </AppText>
              {isOn && <Icon icon={Check} />}
            </Pressable>
          );
        })}
      </View>
      {shown.length === 0 && <AppText color="quiet">Nothing with this name is in the list.</AppText>}
    </Page>
  );
}
