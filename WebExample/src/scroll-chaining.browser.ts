import { chromium, expect, test, webkit } from "@playwright/test";

import { serveBuiltWebExample } from "../scripts/serve.mjs";

declare global {
  interface Window {
    __swiftTUIScrollFixtureFrames?: number;
    __swiftTUIScrollFixturePaints?: number;
  }
}

type ScrollFixtureMode = "none" | "headroom" | "edge";

const browserLanes = [
  { name: "Chromium", launch: () => chromium.launch() },
  { name: "WebKit", launch: () => webkit.launch() },
];

const scenarios: Array<{
  mode: ScrollFixtureMode;
  parentShouldScroll: boolean;
}> = [
  { mode: "none", parentShouldScroll: true },
  { mode: "headroom", parentShouldScroll: false },
  { mode: "edge", parentShouldScroll: true },
];

test("embedded WebHost wheels chain to the outer page only without inner headroom", async () => {
  test.setTimeout(480_000);
  const server = await serveBuiltWebExample({ includeScrollChainHarness: true });

  try {
    for (const browserLane of browserLanes) {
      const browser = await browserLane.launch();
      try {
        for (const scenario of scenarios) {
          const context = await browser.newContext({
            viewport: { width: 1000, height: 800 },
          });
          try {
            await context.addInitScript(() => {
              const originalParse = JSON.parse;
              window.__swiftTUIScrollFixtureFrames = 0;
              window.__swiftTUIScrollFixturePaints = 0;
              // Pointer input is routed only once a frame at the requested
              // geometry is presented (web README geometry-revision contract),
              // so readiness is a painted frame carrying the fixture's scroll
              // region, not merely a decoded one (STUI-1207).
              try {
                // frontend.ts installs onSurfacePainted (console.debug
                // "SwiftTUI paint") when frame diagnostics are enabled.
                localStorage.swiftTUIFrameDiagnostics = "1";
              } catch {
                // Storage can be unavailable; the paint wait then times out loudly.
              }
              const originalDebug = console.debug;
              console.debug = function patchedDebug(...args: unknown[]) {
                const fixtureMode = new URLSearchParams(window.location.search)
                  .get("scrollChainFixture");
                const event = args[1] as { frame?: { scrollRegions?: Array<{ id?: unknown }> } };
                if (args[0] === "SwiftTUI paint" && fixtureMode) {
                  const regions = event?.frame?.scrollRegions ?? [];
                  if (
                    fixtureMode === "none"
                    || regions.some((region) => region.id === "browser-scroll-chain-fixture")
                  ) {
                    window.__swiftTUIScrollFixturePaints =
                      (window.__swiftTUIScrollFixturePaints ?? 0) + 1;
                  }
                }
                return originalDebug.apply(this, args);
              };

              JSON.parse = function patchedJSONParse(
                text: string,
                reviver?: Parameters<typeof JSON.parse>[1],
              ) {
                const value = originalParse.call(this, text, reviver);
                const frame = value as {
                  width?: unknown;
                  height?: unknown;
                  rows?: unknown;
                  deltaRows?: unknown;
                  scrollRegions?: unknown;
                };
                const mode = new URLSearchParams(window.location.search)
                  .get("scrollChainFixture");
                if (
                  !frame
                  || typeof frame !== "object"
                  || typeof frame.width !== "number"
                  || typeof frame.height !== "number"
                  || (!Array.isArray(frame.rows) && !Array.isArray(frame.deltaRows))
                  || !mode
                ) {
                  return value;
                }

                if (mode === "none") {
                  delete frame.scrollRegions;
                } else {
                  const overflow = 20;
                  const width = frame.width;
                  const height = frame.height;
                  frame.scrollRegions = [{
                    id: "browser-scroll-chain-fixture",
                    rect: [0, 0, width, height],
                    offset: [0, mode === "edge" ? overflow : 0],
                    content: [width, height + overflow],
                  }];
                }
                window.__swiftTUIScrollFixtureFrames =
                  (window.__swiftTUIScrollFixtureFrames ?? 0) + 1;
                return value;
              };
            });

            const page = await context.newPage();
            const harnessURL = new URL("/__scroll-chain-harness", server.url);
            harnessURL.searchParams.set("mode", scenario.mode);
            await page.goto(harnessURL.href, { waitUntil: "domcontentloaded" });

            const iframe = page.locator("iframe");
            await iframe.waitFor({ state: "visible", timeout: 30_000 });
            const childFrame = page.frames().find((frame) => frame.parentFrame() !== null);
            if (!childFrame) {
              throw new Error(`${browserLane.name}: scroll-chain iframe did not attach`);
            }
            await childFrame.waitForSelector(".webhost-scene__surface", {
              state: "attached",
              timeout: 60_000,
            });
            await childFrame.waitForFunction(
              () => (window.__swiftTUIScrollFixturePaints ?? 0) > 0,
              undefined,
              { timeout: 60_000 },
            );

            const iframeBounds = await iframe.boundingBox();
            if (!iframeBounds) {
              throw new Error(`${browserLane.name}: scroll-chain iframe has no bounds`);
            }
            await page.mouse.move(
              iframeBounds.x + iframeBounds.width / 2,
              iframeBounds.y + iframeBounds.height / 2,
            );
            await page.mouse.wheel(0, 400);

            if (scenario.parentShouldScroll) {
              await page.waitForFunction(() => window.scrollY > 0, undefined, {
                timeout: 5_000,
              });
              expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
            } else {
              await page.waitForTimeout(250);
              expect(await page.evaluate(() => window.scrollY)).toBe(0);
            }
          } finally {
            await context.close();
          }
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.stop(true);
  }
});

for (const origin of ["background", "Increment"] as const) {
  test(`a touch pan on the marketing counter ${origin} scrolls the parent page`, async () => {
    const server = await serveBuiltWebExample({ includeScrollChainHarness: true });
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({
        viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true,
      });
      const page = await context.newPage();
      await page.goto(new URL("/__scroll-chain-harness", server.url).href);
      const counter = page.frameLocator("iframe");
      await expect(counter.locator('.terminal-shell[data-state="ready"]')).toBeVisible();
      const button = await counter.getByRole("button", { name: "Increment" }).boundingBox();
      const canvas = await counter.locator("canvas.webhost-scene__surface").boundingBox();
      if (!button || !canvas) throw new Error("counter button or canvas has no bounds");
      // The companion exposes the painted button's bounds. Touch the canvas
      // at that coordinate so the real Swift pointer route handles the tap.
      const buttonX = button.x + button.width / 2;
      const y = button.y + button.height / 2;
      await page.touchscreen.tap(buttonX, y);
      const count = counter.getByText("1", { exact: true }).first();
      await expect(count).toBeAttached();

      const x = origin === "Increment" ? buttonX : canvas.x + 20;
      const touch = await context.newCDPSession(page);
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (const travel of [12, 36, 65, 100]) {
        await touch.send("Input.dispatchTouchEvent", {
          type: "touchMove", touchPoints: [{ x, y: y - travel }],
        });
      }
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      await expect(count).toBeAttached();
    } finally {
      await browser.close();
      server.stop(true);
    }
  });
}
