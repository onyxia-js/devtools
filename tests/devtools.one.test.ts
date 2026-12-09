import { expect, open, test } from "one/test";

test(
  "the app opens the DevTools panel",
  async () => {
    const app = await open("/");
    await expect(app.getByRole("tab", { name: "Tweaks" })).toExist();
    await expect(app.getByRole("heading", { name: "Framework" })).toExist();
  },
  { targets: ["headless", "web"] },
);

test(
  "the macOS DevTools window opens with its pin control",
  async () => {
    const app = await open("/");
    await expect(
      app.getByRole("window", { name: "DevTools — One Sandbox" }),
    ).toExist();
    await expect(app.getByRole("button", { name: "Keep on top" })).toExist();
  },
  { targets: ["macos"] },
);
