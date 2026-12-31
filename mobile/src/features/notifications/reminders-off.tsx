import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Button } from "../../components/button.tsx";
import { areRemindersOff } from "./plan-reminders.ts";
import { useTimesOpened } from "./use-reminders.ts";

/** Says so when the phone does not let this app remind anybody. In every other case, it shows nothing. */
export function RemindersOff() {
  const [isOff, setIsOff] = useState(false);
  // Somebody can have changed it in the phone settings.
  const opened = useTimesOpened();
  useEffect(() => {
    let isOpen = true;
    areRemindersOff().then(
      (off) => isOpen && setIsOff(off),
      () => undefined,
    );
    return () => {
      isOpen = false;
    };
  }, [opened]);

  if (!isOff) return null;
  return (
    <View className="gap-3">
      <AppText color="error">Notifications are off for this app, so no reminder can come.</AppText>
      <Button title="Open the phone settings" look="outline" onPress={() => void Linking.openSettings()} className="self-start" />
    </View>
  );
}
