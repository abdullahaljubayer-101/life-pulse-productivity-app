import { canTryAgain, clockTime, dayIn, dayText, notSavedTitle, offlineTexts, type NotSaved } from "@life-pulse/shared";
import { CloudCheck } from "lucide-react-native";
import { View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { AskFirst } from "../../components/ask-first.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { Page } from "../../components/page.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { phone } from "../../features/offline/phone.ts";
import { usePlanState } from "../../features/plans/use-plans.ts";
import { useProfile } from "../../features/session/use-session.ts";

/** What the API did not want. Nothing in here is sent again by itself: the person decides. */
export default function NotSavedScreen() {
  const { notSaved } = usePlanState();
  const ready = notSaved.filter(canTryAgain);
  const about = notSaved.length > 0 ? offlineTexts.aboutNotSaved : undefined;
  return (
    <Page header={<PageHeader title="Not saved" color="quietSurface" withBack about={about} />}>
      {notSaved.length === 0 && <StateMessage icon={CloudCheck} title={offlineTexts.allSaved} text={offlineTexts.nothingLeft} />}
      {ready.length > 1 && <Button title="Try all of them again" look="outline" onPress={() => phone.tryAgain(ready)} className="self-start" />}
      {notSaved.map((one) => (
        <Refused key={one.id} one={one} />
      ))}
    </Page>
  );
}

function Refused({ one }: { one: NotSaved }) {
  const { data } = usePlanState();
  const { timeZone } = useProfile();
  const { changes, message } = one;
  const today = dayIn(timeZone, new Date());
  const madeAt = new Date(changes[0]!.at);
  const laterCount = changes.length - 1;
  return (
    <View className="gap-3 rounded-block border-2 border-line p-5">
      <View>
        <AppText accessibilityRole="header" weight="semibold" className="text-lg">
          {notSavedTitle(one, data, today)}
        </AppText>
        <AppText color="quiet" className="text-sm">
          {`${dayText(dayIn(timeZone, madeAt), today)} at ${clockTime(madeAt, timeZone)}`}
        </AppText>
      </View>
      <ErrorText>{message}</ErrorText>
      {laterCount > 0 && <AppText color="quiet">{offlineTexts.later(laterCount)}</AppText>}
      {canTryAgain(one) && <Button title="Try again" onPress={() => phone.tryAgain([one])} className="self-start" />}
      <AskFirst
        button="Delete"
        question={<AppText>{offlineTexts.deleteQuestion(changes.length)}</AppText>}
        confirm="Delete for ever"
        isSending={false}
        error={null}
        onConfirm={() => phone.forget(one)}
      />
    </View>
  );
}
