// frontend.ts
//
// The reference embedding path for a single SwiftTUI scene. The Swift app
// wraps the same CounterView used by the terminal host.
//
// The load-bearing part is small: `createController` below wires
// `createWebHostApp` (the mount) to `createWasmSceneRuntimeFactory` (the wasm
// runtime). The host handles keyboard navigation. A minimal embedding needs
// only the mount element and the `createController` call.

import {
  createWebHostApp,
  type HostWireFrameDiagnosticRecord,
  type WebHostAppController,
  type WebHostSurfacePaintedEvent,
} from "@swifttui/web";
import {
  createWasmSceneRuntimeFactory,
  type WasmSceneInputWrittenEvent,
} from "@swifttui/web/wasi";
import {
  defaultStyle,
  marketingStyle,
  terminalAppManifestPath,
  terminalAppWasmPath,
} from "./app-data.ts";
import "./index.css";

const terminalAppManifestUrl = new URL(terminalAppManifestPath, import.meta.url);
const terminalAppWasmUrl = new URL(terminalAppWasmPath, import.meta.url);
const isMarketingEmbed =
  new URLSearchParams(window.location.search).get("embed") === "marketing";
const activeStyle = isMarketingEmbed ? marketingStyle : defaultStyle;

document.documentElement.classList.toggle("is-marketing-embed", isMarketingEmbed);

try {
  await bootstrap();
} catch (error: unknown) {
  renderStartupError(error);
  console.error("Failed to start WebExample:", error);
}

function rootEl(): HTMLDivElement {
  const root = document.querySelector<HTMLDivElement>("#root");
  if (!root) throw new Error("missing root element");
  return root;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  init?: {
    class?: string;
    text?: string;
    attrs?: Record<string, string>;
    dataset?: Record<string, string>;
    children?: ReadonlyArray<Node>;
  },
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (init?.class) node.className = init.class;
  if (init?.text !== undefined) node.textContent = init.text;
  for (const [key, value] of Object.entries(init?.attrs ?? {})) {
    node.setAttribute(key, value);
  }
  for (const [key, value] of Object.entries(init?.dataset ?? {})) {
    node.dataset[key] = value;
  }
  for (const child of init?.children ?? []) node.append(child);
  return node;
}

function renderStartupError(error: unknown): void {
  const root = document.querySelector<HTMLDivElement>("#root");
  if (!root) return;
  root.replaceChildren();

  const message = error instanceof Error ? error.message : String(error);
  const retry = el("button", {
    class: "example-action",
    text: "Retry",
    attrs: { type: "button" },
  });
  retry.addEventListener("click", () => window.location.reload());

  root.append(
    el("main", {
      class: "example-error",
      attrs: { "aria-live": "assertive" },
      children: [
        el("p", { class: "example-kicker", text: "SwiftTUIWASI" }),
        el("h1", { text: "The counter could not start." }),
        el("p", {
          text: "Reload the runtime or inspect the browser embedding source.",
        }),
        el("pre", {
          class: "example-code-block",
          children: [el("code", { text: message })],
        }),
        el("div", {
          class: "example-error-actions",
          children: [
            retry,
            el("a", {
              class: "example-action example-action--quiet",
              text: "View source",
              attrs: {
                href:
                  "https://github.com/SwiftTUI/swift-tui-counter-demo/tree/main/WebExample",
                target: "_blank",
                rel: "noreferrer noopener",
              },
            }),
          ],
        }),
      ],
    }),
  );
}

async function bootstrap(): Promise<void> {
  const root = rootEl();
  root.replaceChildren();

  const terminalHost = el("div", {
    class: "terminal-host",
    dataset: { terminalHost: "true" },
  });
  const terminalLabel = el("span", {
    class: "terminal-label",
    text: "Counter",
  });
  const terminalStatus = el("span", {
    class: "terminal-status",
    text: "Starting SwiftTUIWASI",
    attrs: { "aria-live": "polite" },
  });
  const shell = el("main", {
    class: "terminal-shell",
    dataset: { state: "loading" },
    children: [
      el("div", {
        class: "terminal-topline",
        children: [
          el("div", {
            children: [
              terminalLabel,
              el("span", {
                class: "terminal-caption",
                text: "The same CounterView, hosted in the browser",
              }),
            ],
          }),
          terminalStatus,
        ],
      }),
      el("div", {
        class: "terminal-frame",
        dataset: { terminalFrame: "true" },
        children: [terminalHost],
      }),
    ],
  });
  root.append(shell);

  const controller = await createController(terminalHost);
  const activeScene = controller.scenes.find(
    (scene) => scene.id === controller.selectedSceneId,
  );
  terminalHost.dataset.sceneId = controller.selectedSceneId;
  terminalHost.dataset.sceneTitle = activeScene?.title ?? controller.selectedSceneId;

  await waitForCommittedFrame(terminalHost);
  shell.dataset.state = "ready";
  terminalStatus.textContent = "Ready";
  window.parent.postMessage(
    { type: "swifttui-demo-ready", sceneId: controller.selectedSceneId },
    window.location.origin,
  );
}

// The integration point. The runtime factory loads `app.wasm` (in a worker
// when the browser allows it); `createWebHostApp` reads the scene manifest,
// mounts the canvas, and connects input and resize events.
function createController(mount: HTMLElement): Promise<WebHostAppController> {
  const diagnostics = frameDiagnosticsEnabled();
  const wasmRuntimeFactory = createWasmSceneRuntimeFactory(terminalAppWasmUrl, {
    workerModuleURL: new URL("./wasm-scene-worker.js", import.meta.url),
    executionMode: executionModeFromQuery(),
    onInputWritten: diagnostics ? collectInputWrite : undefined,
  });

  return createWebHostApp({
    mount,
    manifestUrl: terminalAppManifestUrl,
    style: activeStyle,
    initialSceneId: "counter",
    environment: {
      SWIFTTUI_APP_NAME: "SwiftTUI Counter",
      ...(diagnostics ? { SWIFTTUI_TRACE: "frame-diagnostics" } : {}),
      ...resolveProfileOverridesFromQuery(),
    },
    sceneRuntimeFactory: (options) =>
      wasmRuntimeFactory({
        ...options,
        synchronizeAccessibilityFocus: !isMarketingEmbed,
        wheelMode: isMarketingEmbed ? "chain" : "capture",
        onFrameDiagnostic: diagnostics ? collectFrameDiagnostic : undefined,
        onSurfacePainted: diagnostics ? collectSurfacePaint : undefined,
      }),
  });
}

function waitForCommittedFrame(
  terminalHost: HTMLElement,
  timeoutMilliseconds = 20_000,
): Promise<void> {
  const startedAt = performance.now();

  return new Promise((resolve, reject) => {
    const inspect = () => {
      const canvas = terminalHost.querySelector<HTMLCanvasElement>(
        "canvas.webhost-scene__surface",
      );
      if (canvas && canvas.width > 0 && canvas.height > 0 && canvasHasContent(canvas)) {
        resolve();
        return;
      }
      if (performance.now() - startedAt >= timeoutMilliseconds) {
        reject(new Error("The runtime started, but no committed frame arrived."));
        return;
      }
      window.setTimeout(inspect, 100);
    };
    inspect();
  });
}

function canvasHasContent(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return false;
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const step = Math.max(4, Math.floor(pixels.length / 24_000 / 4) * 4);
  let baseline: string | undefined;
  let differences = 0;

  for (let index = 0; index < pixels.length; index += step) {
    const alpha = pixels[index + 3] ?? 0;
    if (alpha === 0) continue;
    const sample = `${pixels[index]}:${pixels[index + 1]}:${pixels[index + 2]}:${alpha}`;
    if (baseline === undefined) baseline = sample;
    else if (sample !== baseline && ++differences >= 4) return true;
  }
  return false;
}

function frameDiagnosticsEnabled(): boolean {
  const searchParams = new URLSearchParams(window.location.search);
  if (
    searchParams.get("frameDiagnostics") === "1" ||
    searchParams.get("diagnostics") === "1"
  ) {
    return true;
  }
  try {
    return localStorage.swiftTUIFrameDiagnostics === "1";
  } catch {
    return false;
  }
}

function executionModeFromQuery(): "worker" | "main-thread" | "auto" {
  const mode = new URLSearchParams(window.location.search).get("executionMode");
  return mode === "worker" || mode === "main-thread" ? mode : "auto";
}

function resolveProfileOverridesFromQuery(): Record<string, string> {
  const searchParams = new URLSearchParams(window.location.search);
  const overrides: Record<string, string> = {};
  const leanProfile = searchParams.get("leanProfile");
  if (leanProfile === "0" || leanProfile === "1") {
    overrides.SWIFTTUI_STACK_LEAN_PROFILE = leanProfile;
  }
  const depthLimit = searchParams.get("depthLimit");
  if (depthLimit !== null && /^\d+$/.test(depthLimit)) {
    overrides.SWIFTTUI_RESOLVE_DEPTH_LIMIT = depthLimit;
  }
  const leanReuse = searchParams.get("leanReuse");
  if (leanReuse === "0" || leanReuse === "1") {
    overrides.SWIFTTUI_LEAN_RETAINED_REUSE = leanReuse;
  }
  const renderMode = searchParams.get("renderMode");
  if (renderMode === "async" || renderMode === "async-no-cancel") {
    overrides.SWIFTTUI_RENDER_MODE = renderMode;
  }
  const presentedProgressGuard = searchParams.get("presentedProgressGuard");
  if (presentedProgressGuard === "0" || presentedProgressGuard === "1") {
    overrides.SWIFTTUI_PRESENTED_PROGRESS_GUARD = presentedProgressGuard;
  }
  return overrides;
}

function collectFrameDiagnostic(diagnostic: HostWireFrameDiagnosticRecord): void {
  const row = Object.fromEntries(
    diagnostic.header.map((key, index) => [key, diagnostic.fields[index] ?? ""]),
  );
  console.debug("SwiftTUI frame", row);
}

// The three rows a diagnostics-enabled page emits, one per boundary: the
// runtime's committed frame ("SwiftTUI frame"), the presenter's completed
// paint ("SwiftTUI paint", with the applied frame for decoding), and the
// host's settled input write ("SwiftTUI input"). The coordination root's
// counter-burst harness joins them; nothing else reads them.
function collectSurfacePaint(event: WebHostSurfacePaintedEvent): void {
  console.debug("SwiftTUI paint", event);
}

function collectInputWrite(event: WasmSceneInputWrittenEvent): void {
  console.debug("SwiftTUI input", event);
}
