import { TextInput, View, type TextInputProps } from "react-native";
import { AppText } from "./app-text.tsx";
import { useColors } from "./use-colors.ts";

interface TextFieldProps extends TextInputProps {
  label: string;
  hint?: string;
  error?: string;
}

/** An input with its name always visible. A screen reader reads the hint or the error together with the name. */
export function TextField({ label, hint, error, ...props }: TextFieldProps) {
  const colors = useColors();
  const about = error ?? hint;
  return (
    <View className="gap-1.5">
      {/* The input has the same name, so a screen reader does not need this one too. */}
      <AppText accessibilityElementsHidden importantForAccessibility="no" weight="medium">
        {label}
      </AppText>
      {/* The size stands in brackets, because "text-base" also sets a line height, and an iPhone then writes too low. */}
      <TextInput
        {...props}
        accessibilityLabel={label}
        accessibilityHint={about}
        placeholderTextColor={colors.quietText}
        textAlignVertical={props.multiline ? "top" : "center"}
        className={`border-2 px-5 font-sans text-[16px] text-text ${props.multiline ? "min-h-24 rounded-block py-3" : "min-h-12 rounded-full"} ${error ? "border-error" : "border-quiet-text"}`}
      />
      {about && (
        <AppText color={error ? "error" : "quiet"} className="px-5 text-sm">
          {about}
        </AppText>
      )}
    </View>
  );
}
