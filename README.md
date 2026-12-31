# SwiftTUI Counter Demo

This release runs the same `CounterView` in a terminal and the browser.
SwiftPM pins SwiftTUI and Effects to `1.0.0-alpha.10` and Core to `1.0.0-alpha.11`.
Keep the exact pins when adapting this example. APIs may change between alphas.

## What this demo shows

[`counter/Sources/CounterCore/CounterView.swift`](counter/Sources/CounterCore/CounterView.swift)
contains the shared view. Both hosts compile this one file.

Each host declares its own `App`. The terminal executable uses `@main`.
The browser executable passes the app definition to `WASIRunner.run`.

| Host | Entry point | Platform |
| --- | --- | --- |
| Terminal | [`counter/Sources/counter/`](counter/Sources/counter) | macOS, Linux |
| Browser (WebAssembly) | [`WebExample/`](WebExample) | Any modern browser |

## Requirements

- Swift 6.4 or later, for every host. This is best installed with
  [swiftly](https://www.swift.org/install). This repository pins its
  toolchain in `.swift-version`, and swiftly reads that file.
- The browser host requires Node.js 18 or later, a JavaScript package
  manager like npm, and `swift-6.4.3-RELEASE_wasm` installed via [swiftly](https://www.swift.org/install).

## Quick start

```bash
git clone -b 1.0.0-alpha.10 https://github.com/SwiftTUI/swift-tui-counter-demo.git
cd swift-tui-counter-demo
swiftly run swift run --package-path counter counter
```

## Build and run each host

### 1. Run in the terminal

```bash
swiftly run swift run --package-path counter counter
```

Click, or press `Space` or `Return`, to increment the counter. Press `Ctrl-C`
to quit. Each increment starts an independent ripple. Rapid increments can
overlap; each ripple owns its animation state and removes itself on completion.

### 2. Run in the browser

The browser host compiles the app to WebAssembly and mounts it on a canvas.
[`WebExample/package.json`](WebExample/package.json) pins `@swifttui/web` and `@swifttui/build`
from [the matching web revision](https://github.com/SwiftTUI/swift-tui-web/tree/5499f676f47774607e2bca0a81478d208e984f46/dev-packages).
Run `npm install` from the repository root so npm applies both overrides.
With Bun, keep the checked-in `bun.lock` and run `bun install --frozen-lockfile`
at the root. The build package requires the same runtime version as a peer.
Update both archive URLs and the workspace overrides together.

The build also uses the following tools.

1. The `swift-6.4.3-RELEASE_wasm` Swift SDK. If the SDK is missing, the build
   stops and prints the exact install command.
2. [Binaryen](https://github.com/WebAssembly/binaryen) (`wasm-opt`), optional
   but recommended for wasm binary optimization. (The <https://SwiftTUI.sh> website also
   compresses its example with brotli).

```bash
npm install
cd WebExample
npm run dev
```

Then open <http://localhost:3000>. The first build is slow: the WebAssembly
compile can take several minutes.

See [`WebExample/README.md`](WebExample/README.md) for the embedding pattern
and the production build.

### Choose debug or release

SwiftPM compiles SwiftTUI together with the app. The build configuration
applies to both.

- A **release** build optimizes the framework, so it is slow to compile.
- A **debug** build compiles fast, but the unoptimized framework is slow at
  run time.

Use debug builds (the `swift run` and `swift build` default) to iterate.
Add `-c release` when judging performance. The browser scripts follow the same rule:
`npm run dev` makes a debug wasm build, `npm run build` makes the release
bundle.

## Layout

| Path | Role |
| --- | --- |
| [`counter/`](counter) | `CounterCore` (the shared view), `counter` (terminal executable) and `CounterWASI` (browser/WASI executable) |
| [`WebExample/`](WebExample) | The browser deployment shell: build scripts that compile the app for WASI and a static server with a Canvas page via `@swifttui/web`. The public website builds its live demo from this directory |

## Checks

```bash
npm run check          # full gate: counter + TerminalApp tests, strict web types, unit tests and bundle
npm run check:linux    # counter package only (what Linux CI runs)
npm run check:web      # strict web types, unit tests + browser bundle (Bun and wasm SDK required)
```

The web gate requires Bun for unit tests; build scripts support Node 18+ and
Playwright browser tests require Node 20+. Web CI selects Node 24, installs
Chromium, and runs the built application's
startup, increment, canvas, resize, and runtime-error journey. Run
`bun run --cwd WebExample test:browser` for the complete Chromium/WebKit suite,
or `test:browser:built` against an existing build. Both invoke Playwright Test
under Node with one worker and no retries.

## See also

- [SwiftTUI](https://github.com/SwiftTUI/swift-tui): the framework
- [swift-tui-examples](https://github.com/SwiftTUI/swift-tui-examples): the full example roster
- [swift-tui-web](https://github.com/SwiftTUI/swift-tui-web): the browser/WASI integration
- [SwiftTUI DocC reference](https://swifttui.sh/docs/documentation/) for `SwiftTUIRuntime` and `SwiftTUIWASI`

## License

MIT; see [LICENSE](LICENSE).

## Version compatibility

See the [compatibility policy](docs/COMPATIBILITY.md) for supported major lines,
independent dependency adoption, and experimental interfaces.
