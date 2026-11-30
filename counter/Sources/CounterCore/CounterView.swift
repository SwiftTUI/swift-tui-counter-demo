import SwiftTUIEffects
// Import SwiftTUIRuntime since this view is built for all platforms.
// (A regular terminal app can use the batteries-included `import SwiftTUI`)
public import SwiftTUIRuntime

public struct CounterView: View {

  public init() {}

  @State private var count = 0

  public var body: some View {
    VStack(spacing: 1) {
      // `TextFigure` is a specialized SwiftTUI view which renders FIGlet text.
      TextFigure("\(count)", font: .future)
      Button("Increment") {
        count += 1
      }
    }
    .padding(.horizontal, 6)
    .padding(.vertical, 3)
    .background(.background)
    .border(.tint, style: .heavy)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(TileStyle(.checkerShade, foreground: .black.lightened(by: 0.3), background: .black))
    .feedbackEffect(.ripple, trigger: count)
  }
}
