import ActivityKit
import Foundation

@available(iOS 16.2, *)
struct WalkAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        let start: Date
        let pausedSeconds: Int?
        let located: Bool
    }
    let english: Bool
}
