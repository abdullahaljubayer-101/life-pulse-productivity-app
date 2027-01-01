import { blockTexts } from "@life-pulse/shared";
import { View } from "react-native";
import { AppText } from "../../../components/app-text.tsx";
import { Button } from "../../../components/button.tsx";
import { Loading } from "../../../components/loading.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { useChats, useOpenPlans } from "../../../features/plans/use-plans.ts";

/** Works without internet too. */
export default function BlockedScreen() {
  const { chats } = useOpenPlans();
  const { blocked } = useChats();
  return (
    <Page header={<PageHeader title="Blocked people" color="quietSurface" withBack backTo="/settings" about={blockTexts.about} />}>
      {!blocked && <Loading text="Loading" />}
      {blocked?.length === 0 && <AppText color="quiet">{blockTexts.none}</AppText>}
      {blocked?.map((person) => (
        <View key={person.id} className="flex-row items-center justify-between gap-3 border-b border-line py-2">
          <AppText className="shrink">{person.name}</AppText>
          <Button title="Unblock" look="outline" label={`Unblock ${person.name}`} onPress={() => chats.setBlocked(person, false)} />
        </View>
      ))}
    </Page>
  );
}
