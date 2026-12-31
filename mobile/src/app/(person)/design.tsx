import { sections } from "@life-pulse/shared";
import { CloudOff, Inbox, Pencil } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { textOn } from "../../components/block-colors.ts";
import { Block } from "../../components/block.tsx";
import { Button } from "../../components/button.tsx";
import { Loading } from "../../components/loading.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { Page } from "../../components/page.tsx";
import { ProgressBar } from "../../components/progress-bar.tsx";
import { RoundCheck } from "../../components/round-check.tsx";
import { SideBySide } from "../../components/side-by-side.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { Tag } from "../../components/tag.tsx";
import { TextField } from "../../components/text-field.tsx";

const all = Object.values(sections);
const pairsOfSections = [all.slice(0, 2), all.slice(2, 4), all.slice(4)];

/** All building blocks on one page, to look at them in both themes. */
export default function DesignScreen() {
  const [taps, setTaps] = useState(0);
  const [isDone, setIsDone] = useState(false);
  const [name, setName] = useState("");
  const count = () => setTaps((before) => before + 1);

  const header = (
    <PageHeader title="Building blocks" color="projects" withBack>
      <AppText color="block">The pieces that every page is made of. Everything here is an example and not your data.</AppText>
    </PageHeader>
  );
  return (
    <Page header={header}>
      <Part title="Blocks">
        {pairsOfSections.map((pair) => (
          <SideBySide key={pair[0]?.name}>
            {pair.map(({ name, color }) => (
              <Block key={name} color={color} className="min-h-28 justify-between">
                <AppText weight="medium" color={textOn(color)}>
                  {name}
                </AppText>
                <AppText weight="semibold" color={textOn(color)} className="text-4xl">
                  {color === "money" ? "৳199" : "3/5"}
                </AppText>
              </Block>
            ))}
          </SideBySide>
        ))}
      </Part>

      <Part title="Buttons">
        <View className="flex-row flex-wrap gap-2.5">
          <Button title="Primary" onPress={count} />
          <Button title="Outline" look="outline" onPress={count} />
          <Button title="Quiet" look="quiet" onPress={count} />
          <Button title="Switched off" disabled onPress={count} />
        </View>
        <Block color="habits" className="flex-row flex-wrap gap-2.5">
          <Button title="On a block" look="block-primary" onPress={count} />
          <Button title="On a block" look="block-outline" onPress={count} />
        </Block>
        <AppText accessibilityLiveRegion="polite" color="quiet">
          {taps === 1 ? "Tapped once" : `Tapped ${taps} times`}
        </AppText>
      </Part>

      <Part title="To-do">
        <RoundCheck label="Buy groceries" detail="4:00 pm, Home" checked={isDone} onChange={setIsDone} />
        <View className="flex-row flex-wrap gap-2">
          <Tag color="habits" title="High" />
          <Tag color="quietSurface" title="Low" />
        </View>
      </Part>

      <Part title="Progress">
        <Block color="money" className="gap-3">
          <ProgressBar label="Example: spent of the budget" share={0.72} />
          <AppText color="block">৳14,350 of ৳20,000 spent</AppText>
        </Block>
      </Part>

      <Part title="Inputs">
        <TextField label="Name" placeholder="Nadia" hint="Your friends see this name." value={name} onChangeText={setName} />
        <TextField
          label="Email"
          defaultValue="nadia@example"
          error="Please enter a whole email address."
          keyboardType="email-address"
          autoCapitalize="none"
        />
      </Part>

      <Part title="When there is nothing to show">
        <Block color="quietSurface">
          <Loading text="Loading" />
        </Block>
        <StateMessage icon={Inbox} title="Nothing here" text="An empty list says what will be here.">
          <Button title="Add the first one" look="quiet" icon={Pencil} onPress={count} />
        </StateMessage>
        <StateMessage icon={CloudOff} title="No internet" text="Without internet, the page says so." />
      </Part>
    </Page>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-3 pt-2">
      <AppText accessibilityRole="header" weight="semibold" className="text-xl">
        {title}
      </AppText>
      {children}
    </View>
  );
}
