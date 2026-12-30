const { default: blocksTheme } = require("@life-pulse/shared/tailwind");

/** NativeWind 4 needs Tailwind 3, while the web app uses Tailwind 4. The colours and sizes come from the same file. */
module.exports = {
  content: ["./src/**/*.tsx"],
  presets: [require("nativewind/preset")],
  plugins: [blocksTheme],
  theme: { extend: { fontFamily: { sans: ["Outfit"] } } },
};
