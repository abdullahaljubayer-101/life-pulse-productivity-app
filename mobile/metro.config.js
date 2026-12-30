const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

module.exports = withNativeWind(getDefaultConfig(__dirname), {
  input: "./src/global.css",
  // The same size of text as on the web. Without this, NativeWind counts with 14.
  inlineRem: 16,
});
