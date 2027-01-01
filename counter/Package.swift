// swift-tools-version: 6.4

import PackageDescription

let targets: [Target] = [
  // Shared, host-neutral core. Depends on the runtime/authoring layer only —
  // NOT the `SwiftTUI` convenience umbrella, whose default runner serves over
  // HTTP via the built-in `SwiftTUIWebHost` server (→ POSIX sockets and
  // Dispatch) and therefore cannot build for WASI.
  // Keeping the core at `SwiftTUIRuntime` lets every host consume it, including
  // the browser/WASI host below.
  .target(
    name: "CounterCore",
    dependencies: [
      .product(name: "SwiftTUIRuntime", package: "swift-tui-core"),
      .product(name: "SwiftTUIEffects", package: "swift-tui-effects"),
    ]
  ),
  // Terminal host: the batteries-included `SwiftTUI` runner (terminal +
  // WebHost). Sockets and Dispatch are available on native platforms, so this
  // host imports the umbrella directly. It can no longer reach `SwiftTUI`
  // transitively through the core, so the dependency is declared here.
  .executableTarget(
    name: "counter",
    dependencies: [
      "CounterCore",
      .product(name: "SwiftTUI", package: "swift-tui"),
    ],
    linkerSettings: [
      // Windows reserves 1 MiB of main-thread stack from the PE header;
      // SwiftTUI's resolve descent is budgeted against the 8 MiB POSIX
      // floor, so a default-link Windows debug build degrades to the
      // stack-lean engine profile (and, before the runtime floor check,
      // died at launch with STATUS_STACK_OVERFLOW). A root package may
      // carry unsafeFlags — and the WebExample/TerminalApp path dependency
      // tolerates it — so the demo links the full-engine reserve out of
      // the box. (swift-tui-org Windows plan, Stage 6 item 9.)
      .unsafeFlags(
        ["-Xlinker", "/STACK:16777216"],
        .when(platforms: [.windows])
      )
    ]
  ),
  // Browser host: runs inside the browser via `WASIRunner.run`. Its dependency
  // closure stops at `SwiftTUIWASI`, which never reaches the web-host server
  // stack.
  .executableTarget(
    name: "CounterWASI",
    dependencies: [
      "CounterCore",
      .product(name: "SwiftTUIWASI", package: "swift-tui-core"),
    ]
  ),
  // Host-neutral core tests. The test bundle lives under
  // Tests/CounterCoreTests; declaring the target here lets
  // `swift test` discover it (the examples gate runs it explicitly).
  .testTarget(
    name: "CounterCoreTests",
    dependencies: ["CounterCore"]
  ),
]
let products: [Product] = [
  .library(
    name: "CounterCore",
    targets: ["CounterCore"]
  ),
  .executable(
    name: "counter",
    targets: ["counter"]
  ),
  .executable(
    name: "CounterWASI",
    targets: ["CounterWASI"]
  ),
]

let package = Package(
  name: "counter",
  platforms: [.macOS(.v15)],
  products: products,
  dependencies: [
    .package(url: "https://github.com/SwiftTUI/swift-tui.git", exact: "1.0.0-alpha.12"),
    .package(url: "https://github.com/SwiftTUI/swift-tui-core.git", exact: "1.0.0-alpha.13"),
    .package(
      url: "https://github.com/SwiftTUI/swift-tui-effects.git", exact: "1.0.0-alpha.12"),
  ],
  targets: targets,
  swiftLanguageModes: [.v6]
)
