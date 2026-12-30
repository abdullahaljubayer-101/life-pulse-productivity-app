import { useQuery } from "@tanstack/react-query";
import { Link } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchHello } from "../api.ts";
import { Logo } from "../components/logo.tsx";

export default function WelcomeScreen() {
  const hello = useQuery({ queryKey: ["hello"], queryFn: fetchHello, enabled: false, retry: false });

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView contentContainerClassName="grow gap-8 p-4">
        <View className="min-h-72 grow items-center justify-center rounded-block bg-todos">
          <Logo height={140} />
        </View>
        <View className="gap-4 px-2 pb-4">
          <Text accessibilityRole="header" className="font-bold text-5xl text-text">
            Life Pulse
          </Text>
          <Text className="font-sans text-lg text-quiet-text">To-dos, money, habits and group plans in one app.</Text>
          <Pressable
            accessibilityRole="button"
            disabled={hello.isFetching}
            onPress={() => void hello.refetch()}
            className="min-h-touch items-center justify-center rounded-full bg-text px-6 py-4 active:opacity-80"
          >
            <Text className="font-semibold text-lg text-background">
              {hello.isFetching ? "Asking the API..." : "Say hello to the API"}
            </Text>
          </Pressable>
          <Text accessibilityLiveRegion="polite" className="min-h-7 text-center font-sans text-base text-text">
            {hello.isError ? "The API did not answer. Please try again." : hello.data?.message}
          </Text>
          <Link href="/phone" className="py-3 text-center font-semibold text-base text-text underline">
            What works on this phone
          </Link>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
