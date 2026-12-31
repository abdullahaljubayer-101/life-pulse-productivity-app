import type { TextInputProps } from "react-native";

/** Tells the phone what an input is for, so it can offer saved logins and the code from the email. */
export const inputs = {
  name: { autoComplete: "given-name", autoCapitalize: "words" },
  email: { autoComplete: "email", textContentType: "username", keyboardType: "email-address", autoCapitalize: "none", autoCorrect: false },
  code: { autoComplete: "one-time-code", textContentType: "oneTimeCode", keyboardType: "number-pad" },
  password: { autoComplete: "current-password", textContentType: "password", secureTextEntry: true, autoCapitalize: "none" },
  newPassword: { autoComplete: "new-password", textContentType: "newPassword", secureTextEntry: true, autoCapitalize: "none" },
} satisfies Record<string, TextInputProps>;
