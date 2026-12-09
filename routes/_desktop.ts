import { defineDesktop } from "one/desktop";

export default defineDesktop({
  lastWindowClosed: "quit",
  windows: {
    main: {
      route: "/",
      title: "DevTools — One Sandbox",
      size: [420, 720],
      minSize: [380, 360],
      titleBar: "standard",
      tabbing: "disallowed",
      restore: false,
    },
  },
  commands: {
    close: { role: "close" },
    undo: { role: "undo" },
    redo: { role: "redo" },
    cut: { role: "cut" },
    copy: { role: "copy" },
    paste: { role: "paste" },
    selectAll: { role: "selectAll" },
    fullScreen: { role: "toggleFullScreen", shortcut: "Ctrl+Mod+F" },
    minimize: { role: "minimize" },
  },
  menu: [
    { label: "File", items: ["close"] },
    {
      label: "Edit",
      items: ["undo", "redo", "cut", "copy", "paste", "selectAll"],
    },
    { label: "View", items: ["fullScreen"] },
    { label: "Window", items: ["minimize"] },
  ],
});
