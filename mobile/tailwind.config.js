const { default: blocksTheme } = require("@life-pulse/shared/tailwind");

/** NativeWind 4 needs Tailwind 3, while the web app uses Tailwind 4. The colours and sizes come from the same file. */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  plugins: [blocksTheme],
  // React Native needs an own font family for each weight. So "font-bold" picks the family here, and not a weight.
  corePlugins: { fontWeight: false },
  theme: {
    extend: {
      fontFamily: {
        sans: ["Outfit-Regular"],
        medium: ["Outfit-Medium"],
        semibold: ["Outfit-SemiBold"],
        bold: ["Outfit-Bold"],
      },
    },
  },
};
