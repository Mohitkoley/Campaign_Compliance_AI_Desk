import { ApplicationMenu, BrowserWindow } from "electrobun/bun";

const appUrl = process.env.ELECTROBUN_APP_URL || "http://localhost:3000";

ApplicationMenu.setApplicationMenu([
  {
    label: "Application",
    submenu: [{ role: "quit" }],
  },
  {
    label: "Edit",
    submenu: [
      { role: "undo" },
      { role: "redo" },
      { type: "separator" },
      { role: "cut" },
      { role: "copy" },
      { role: "paste" },
      { role: "pasteAndMatchStyle" },
      { role: "delete" },
      { role: "selectAll" },
    ],
  },
]);

new BrowserWindow({
  title: "Campaign Compliance AI Desk",
  url: appUrl,
  frame: {
    width: 1280,
    height: 900,
    x: 0,
    y: 0,
  },
});
