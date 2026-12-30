/** The colours and sizes of the Blocks design. The phone app and the web app both read them from here. */
export const colors = {
  light: {
    background: "#ffffff",
    text: "#15131a",
    quietText: "#5d5966",
    line: "#e6e4ea",
    quietSurface: "#f0eef3",
    todos: "#8fc7ff",
    habits: "#ffd042",
    money: "#8fdcb0",
    groups: "#ffb0cb",
    projects: "#cdbdff",
    leaveCall: "#ff6b5e",
    error: "#b3261e",
  },
  dark: {
    background: "#121016",
    text: "#f7f5fa",
    quietText: "#b3aebd",
    line: "#2d2934",
    quietSurface: "#211e28",
    todos: "#7db8f2",
    habits: "#f0c03a",
    money: "#7dcb9f",
    groups: "#f09dba",
    projects: "#b9a7f0",
    leaveCall: "#ff6b5e",
    error: "#ff9a91",
  },
} as const;

export type ColorName = keyof typeof colors.light;

/** Text on a coloured block has this colour in both themes. */
export const textOnBlock = "#15131a";

export const sizes = {
  blockRadius: 28,
  touchTarget: 44,
} as const;

/** The logo: five upright bars, short to tall to short. Each number is a share of the height. */
export const logoBars = [0.42, 0.72, 1, 0.72, 0.42] as const;
