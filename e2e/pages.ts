/** Every page of the web app. A new page only needs a line here to get all checks and pictures. */
export const pages = {
  welcome: "/",
  home: "/home",
  todos: "/todos",
  calendar: "/calendar",
  projects: "/projects",
  habits: "/habits",
  groups: "/groups",
  money: "/money",
  add: "/add",
  design: "/design",
  "not-found": "/not/a/page",
};

/** A small phone, an iPhone, a bigger iPhone, a tablet and a computer. */
export const widths = [320, 375, 390, 768, 1280];
export const pictureWidths = [375, 768, 1280];
export const themes = ["light", "dark"] as const;

export const heightFor = (width: number) => (width < 768 ? 812 : 800);
