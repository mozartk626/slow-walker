import ActivityKit
import Foundation

// The logger owns the session. A disabled widget or a rejected request never blocks GPS.
@available(iOS 16.2, *)
final class WalkLiveSession {
    private var current: Activity<WalkAttributes>?
    private var start = Date()
    private var nextUpdate = Date.distantPast
    private var lastUpdate: Task<Void, Never>?

    func begin(elapsed: Double, english: Bool) {
        start = Date().addingTimeInterval(-elapsed)
        nextUpdate = .distantPast
        let state = WalkAttributes.ContentState(start: start, pausedSeconds: nil, located: false)
        let content = ActivityContent(state: state, staleDate: Date().addingTimeInterval(90))
        if current != nil { publish(content); return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        current = try? Activity.request(attributes: WalkAttributes(english: english), content: content)
    }

    func fix() {
        guard current != nil, Date() >= nextUpdate else { return }
        nextUpdate = Date().addingTimeInterval(60)
        publish(ActivityContent(state: .init(start: start, pausedSeconds: nil, located: true),
                                staleDate: Date().addingTimeInterval(150)))
    }

    func pause() {
        let seconds = max(0, Int(Date().timeIntervalSince(start)))
        publish(ActivityContent(state: .init(start: start, pausedSeconds: seconds, located: false), staleDate: nil))
    }

    private func publish(_ content: ActivityContent<WalkAttributes.ContentState>) {
        guard let activity = current else { return }
        let previous = lastUpdate
        lastUpdate = Task {
            await previous?.value
            await activity.update(content)
        }
    }

    func finish() {
        let previous = lastUpdate
        let old = Activity<WalkAttributes>.activities
        current = nil
        lastUpdate = nil
        Task {
            await previous?.value
            for activity in old { await activity.end(nil, dismissalPolicy: .immediate) }
        }
    }
}
