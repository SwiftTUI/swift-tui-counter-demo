import { expect, type JSHandle, test } from "@playwright/test";

import { serveBuiltWebExample } from "../scripts/serve.mjs";

for (const optIn of ["default", "frameDiagnostics", "diagnostics", "storage"]) {
  test(`counter diagnostics on activation (${optIn})`, async ({ page }) => {
    const server = await serveBuiltWebExample();
    try {
      const url = new URL(server.url);
      if (optIn === "storage") {
        await page.addInitScript(() => {
          localStorage.swiftTUIFrameDiagnostics = "1";
        });
      } else if (optIn !== "default") {
        url.searchParams.set(optIn, "1");
      }

      const rows = new Map<string, JSHandle>();
      page.on("console", (message) => {
        const label = /^SwiftTUI (frame|paint|input)\b/.exec(message.text())?.[1];
        const payload = message.args()[1];
        if (message.type() === "debug" && label && payload) rows.set(label, payload);
      });
      await page.goto(url.href);
      await expect(page.locator(".terminal-shell")).toHaveAttribute("data-state", "ready", {
        timeout: 20_000,
      });
      await page.getByRole("button", { name: "Increment" }).press("Enter");
      await expect(page.locator('.webhost-scene__terminal [role="generic"]')).toHaveText("1");

      if (optIn === "default") {
        expect([...rows.keys()]).toEqual([]);
        return;
      }
      // These fields feed the counter burst diagnostic. An initial resize may
      // paint an empty canvas, so wait for an applied frame.
      await expect.poll(() => rows.get("frame")?.jsonValue()).toMatchObject({
        frame: expect.any(String),
        total_ms: expect.any(String),
      });
      await expect.poll(() => rows.get("paint")?.jsonValue()).toMatchObject({
        frame: { rows: expect.any(Array) },
        paintedAt: expect.any(Number),
        coalescedFrameCount: expect.any(Number),
      });
      await expect.poll(() => rows.get("input")?.jsonValue()).toMatchObject({
        bytes: expect.any(Number),
        bytesWritten: expect.any(Number),
        status: "written",
        writtenAt: expect.any(Number),
      });
    } finally {
      server.stop(true);
    }
  });
}
