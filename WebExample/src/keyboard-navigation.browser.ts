import { chromium, expect, test, webkit } from "@playwright/test";

import { serveBuiltWebExample } from "../scripts/serve.mjs";

for (const engine of [chromium, webkit]) {
  for (const mode of ["standalone", "marketing"]) {
    test(`${engine.name()} ${mode}: Tab and Shift+Tab traverse the scene once and exit`, async () => {
      const browser = await engine.launch();
      const embed = mode === "marketing";
      const server = await serveBuiltWebExample({ includeScrollChainHarness: embed });
      try {
        const page = await browser.newPage();
        const path = embed ? "/__scroll-chain-harness" : "/";
        await page.goto(new URL(path, server.url).href);
        const scene = embed ? page.frameLocator("iframe") : page;
        const settings = scene.getByText("Accessibility settings", { exact: true });
        const terminal = scene.locator(".webhost-scene__terminal");
        const increment = scene.getByRole("button", { name: "Increment" });
        const count = terminal.locator('[role="generic"]');
        await expect(scene.locator(".terminal-shell")).toHaveAttribute("data-state", "ready", {
          timeout: 20_000,
        });
        await expect(embed ? page.locator("body") : increment).toBeFocused();

        // Put ordinary page controls outside the entire demo, including the iframe.
        await page.locator(embed ? "iframe" : "#root").evaluate((root) => {
          const before = document.createElement("input");
          before.id = "before";
          const after = document.createElement("input");
          after.id = "after";
          root.before(before);
          root.after(after);
        });
        const before = page.locator("#before");
        const after = page.locator("#after");
        await before.focus();
        await page.keyboard.press("Tab");
        await expect(settings).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(terminal).toBeFocused();
        await page.keyboard.press("Tab");
        // Activate immediately, without waiting for a frame or refocusing the button.
        await page.keyboard.press("Enter");
        await expect(increment).toBeFocused();
        await expect(count).toHaveText("1");

        const shortcuts = await increment.evaluate((button) =>
          [{ ctrlKey: true }, { metaKey: true }, { altKey: true }].map((modifier) =>
            button.dispatchEvent(new KeyboardEvent("keydown", {
              ...modifier,
              key: "Tab",
              shiftKey: true,
              bubbles: true,
              cancelable: true,
            })),
          ),
        );
        expect(shortcuts).toEqual([true, true, true]);
        await expect(increment).toBeFocused();

        await page.keyboard.press("Tab");
        await expect(after).toBeFocused();
        await page.keyboard.press("Shift+Tab");
        await page.keyboard.press("Enter");
        await expect(increment).toBeFocused();
        await expect(count).toHaveText("2");
        await page.keyboard.press("Shift+Tab");
        await expect(terminal).toBeFocused();
        await page.keyboard.press("Shift+Tab");
        await expect(settings).toBeFocused();
        await page.keyboard.press("Shift+Tab");
        await expect(before).toBeFocused();
      } finally {
        server.stop(true);
        await browser.close();
      }
    });
  }
}
