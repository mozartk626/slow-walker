import WidgetKit
import SwiftUI
import ActivityKit

private typealias Context = ActivityViewContext<WalkAttributes>

private struct ClockLabel: View {
    let context: Context
    var body: some View {
        Group {
            if let s = context.state.pausedSeconds {
                Text(String(format: "%d:%02d", s / 60, s % 60))
            } else if context.isStale {
                Text("—")
            } else {
                Text(context.state.start, style: .timer)
            }
        }.monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
    }
}

@main
struct LiveWidget: Widget {
    private func status(_ c: Context) -> String {
        let en = c.attributes.english
        if c.state.pausedSeconds != nil { return en ? "Paused" : "已暂停" }
        if c.isStale { return en ? "Check recording in Slow Walk" : "请打开 App 检查记录" }
        if !c.state.located { return en ? "Waiting for GPS" : "等待定位" }
        return en ? "Recording" : "正在记录"
    }
    private func symbol(_ c: Context) -> some View {
        Image(systemName: c.state.pausedSeconds != nil ? "pause.fill" :
            (c.isStale ? "exclamationmark.triangle.fill" : "pawprint.fill"))
            .foregroundStyle(.mint)
    }
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: WalkAttributes.self) { c in
            HStack(spacing: 14) {
                symbol(c).font(.title)
                VStack(alignment: .leading, spacing: 4) {
                    Text("Slow Walk").font(.headline)
                    Text(status(c)).font(.subheadline).foregroundStyle(.mint)
                }
                Spacer()
                ClockLabel(context: c).font(.title.bold()).multilineTextAlignment(.trailing).frame(width: 112)
            }.padding(20).foregroundStyle(.white)
             .activityBackgroundTint(Color(red: 0.06, green: 0.21, blue: 0.19))
             .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { c in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Label("Slow Walk", systemImage: "pawprint.fill").foregroundStyle(.mint) }
                DynamicIslandExpandedRegion(.trailing) { ClockLabel(context:c).frame(width: 90) }
                DynamicIslandExpandedRegion(.bottom) { Text(status(c)).font(.subheadline) }
            } compactLeading: { symbol(c) }
              compactTrailing: { ClockLabel(context:c).font(.caption2).frame(width: 52) }
              minimal: { symbol(c) }
        }
    }
}
