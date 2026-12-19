import Foundation

enum WalkLog {
    // A process can die between writes. Keep any partial tail separate from the next fix.
    static func open(_ path: URL) throws -> FileHandle {
        let file = try FileHandle(forUpdating: path)
        let end = try file.seekToEnd()
        if end > 0 {
            try file.seek(toOffset: end - 1)
            if try file.read(upToCount: 1)?.first != 10 {
                try file.seekToEnd()
                try file.write(contentsOf: Data([10]))
            }
        }
        return file
    }

    static func append(_ row: [String: Any], to file: FileHandle) throws {
        var data = try JSONSerialization.data(withJSONObject: row)
        data.append(10)
        try file.write(contentsOf: data)
    }

    static func read(_ path: URL, from start: Int) throws -> ([[String: Any]], Int) {
        guard FileManager.default.fileExists(atPath: path.path) else { return ([], 0) }
        var offset = max(0, start)
        var rows = [[String: Any]]()
        let input = try FileHandle(forReadingFrom: path)
        defer { try? input.close() }
        try input.seek(toOffset: UInt64(offset))
        let bytes = try input.readToEnd() ?? Data()
        for line in bytes.split(separator: 10, omittingEmptySubsequences: false).dropLast() {
            offset += line.count + 1
            if let row = try? JSONSerialization.jsonObject(with: Data(line)) as? [String: Any] {
                rows.append(row)
            }
        }
        return (rows, offset)
    }
}

// Keep a short, in-memory window per recording leg. GPS callbacks and motion
// updates can arrive in different orders, especially after screen lock.
struct WalkMotion {
    private struct Reading {
        let time: Double
        let steps: Int
        let metres: Double?
        let speed: Double?
    }
    private var readings = [Reading]()
    private var stationarySince: Double?
    private var lastActivity = -Double.infinity
    private var lastStep = -Double.infinity

    mutating func activity(at time: Double, stationary: Bool) {
        guard time >= lastActivity else { return }
        lastActivity = time
        stationarySince = stationary ? stationarySince ?? time : nil
    }

    mutating func sample(at time: Double, steps: Int, metres: Double?, pace: Double?, cadence: Double?) {
        guard time > (readings.last?.time ?? -Double.infinity) else { return }
        let advanced = steps > (readings.last?.steps ?? 0)
        if advanced {
            lastStep = time
            if let since = stationarySince, time > since { stationarySince = nil }
        }
        readings.removeAll { time - $0.time > 12 }
        var speed: Double?
        if advanced, let pace, pace.isFinite, pace > 0, (cadence ?? 1) > 0 {
            speed = 1 / pace
        } else if advanced, let metres, let base = readings.first, let start = base.metres,
                  time - base.time >= 4, steps - base.steps >= 3 {
            speed = (metres - start) / (time - base.time)
        }
        readings.append(Reading(time: time, steps: steps, metres: metres, speed: speed))
    }

    // Zero means a confirmed stop. Missing, stale or contradictory evidence
    // must fall back to GPS, never masquerade as a stopped walker.
    func speed(at time: Double) -> Double? {
        if let since = stationarySince, time - since >= 2, time - lastStep >= 3 {
            return 0
        }
        guard let r = readings.last(where: { $0.time <= time }), time - r.time <= 4,
              let speed = r.speed, (0.2...5.5).contains(speed) else { return nil }
        return speed
    }
}

#if os(iOS)
import CoreMotion
import UIKit
import WebKit
import CoreLocation
import Capacitor
import CryptoKit

final class WalkViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        webView?.scrollView.showsVerticalScrollIndicator = false
        bridge?.registerPluginInstance(WalkLocation())
        bridge?.registerPluginInstance(WalkMap())
        bridge?.registerPluginInstance(WalkAuth())
    }
}

// Core Location owns collection. The WebView is allowed to sleep while the phone is locked.
@objc(WalkLocation)
final class WalkLocation: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    let identifier = "WalkLocation"
    let jsName = "WalkLocation"
    let pluginMethods: [CAPPluginMethod] = ["nearbyFix", "begin", "read", "pause", "clear", "recordingState"].map {
        CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)
    }
    private var liveStorage: AnyObject?
    @available(iOS 16.2, *)
    private var live: WalkLiveSession {
        if let existing = liveStorage as? WalkLiveSession { return existing }
        let session = WalkLiveSession()
        liveStorage = session
        return session
    }

    private lazy var manager: CLLocationManager = {
        let m = CLLocationManager()
        m.delegate = self
        m.activityType = .fitness
        m.desiredAccuracy = kCLLocationAccuracyBest
        m.distanceFilter = kCLDistanceFilterNone
        m.pausesLocationUpdatesAutomatically = false
        m.showsBackgroundLocationIndicator = true
        return m
    }()
    private var active: URL?
    private var permissionCall: CAPPluginCall?
    private var file: FileHandle?
    private var lastTime: Double = 0
    private var warning = ""
    private var first = true
    private let pedometer = CMPedometer()
    private let activities = CMMotionActivityManager()
    private var motion = WalkMotion()
    private var leg = UUID()
    private var beganAt = Date.distantPast

    private func startMotion() {
        let current = leg
        if CMPedometer.isStepCountingAvailable() && CMPedometer.authorizationStatus() != .denied {
            pedometer.startUpdates(from: beganAt) { [weak self] sample, error in
                guard let sample, error == nil else { return }
                DispatchQueue.main.async {
                    guard let self, self.leg == current, self.file != nil else { return }
                    self.motion.sample(at: sample.endDate.timeIntervalSince1970,
                        steps: sample.numberOfSteps.intValue, metres: sample.distance?.doubleValue,
                        pace: sample.currentPace?.doubleValue, cadence: sample.currentCadence?.doubleValue)
                }
            }
        }
        if CMMotionActivityManager.isActivityAvailable() && CMMotionActivityManager.authorizationStatus() != .denied {
            activities.startActivityUpdates(to: .main) { [weak self] event in
                guard let self, self.leg == current, self.file != nil, let event else { return }
                self.motion.activity(at: max(self.beganAt, event.startDate).timeIntervalSince1970,
                    stationary: event.confidence != .low && event.stationary && !event.walking &&
                        !event.running && !event.automotive && !event.cycling && !event.unknown)
            }
        }
    }

    private func url(_ call: CAPPluginCall) throws -> URL {
        guard let key = call.getString("owner"), !key.isEmpty else { throw CocoaError(.fileReadInvalidFileName) }
        let hash = SHA256.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined()
        var dir = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                              appropriateFor: nil, create: true).appendingPathComponent("WalkDrafts")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true,
            attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try dir.setResourceValues(values)
        return dir.appendingPathComponent(hash + ".jsonl")
    }

    // Separate from the recorder: no background updates, draft or motion access.
    private var lookup: CLLocationManager?
    private var lookupCall: CAPPluginCall?
    private var lookupStarted = false

    @objc func nearbyFix(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.finishLookup(["state":"unavailable"])
            guard UIApplication.shared.applicationState == .active else {
                call.resolve(["state":"unavailable"]); return
            }
            let locator = CLLocationManager()
            self.lookup = locator
            self.lookupCall = call
            locator.desiredAccuracy = kCLLocationAccuracyHundredMeters
            locator.delegate = self
            if locator.authorizationStatus == .notDetermined {
                if call.getBool("prompt") == true { locator.requestWhenInUseAuthorization() }
                else { self.finishLookup(["state":"idle"]); return }
            } else { self.lookupAuthorized(locator) }
            DispatchQueue.main.asyncAfter(deadline:.now() + 12) { [weak plugin = self, weak locator] in
                guard let plugin, let locator, plugin.lookup === locator else { return }
                plugin.finishLookup(["state":"unavailable"])
            }
        }
    }
    private func lookupAuthorized(_ locator: CLLocationManager) {
        switch locator.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse:
            if !lookupStarted { lookupStarted = true; locator.requestLocation() }
        case .notDetermined: break
        default: finishLookup(["state":"denied"])
        }
    }
    private func finishLookup(_ result: JSObject) {
        lookup?.delegate = nil
        lookup?.stopUpdatingLocation()
        lookup = nil
        lookupStarted = false
        lookupCall?.resolve(result)
        lookupCall = nil
    }

    @objc func begin(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.active == nil, UIApplication.shared.applicationState == .active else {
                call.reject("请在前台开始散步，或先结束正在记录的散步。"); return
            }
            do {
                self.active = try self.url(call)
                self.permissionCall = call
                if self.manager.authorizationStatus == .notDetermined {
                    self.manager.requestWhenInUseAuthorization()
                } else { self.authorize() }
            } catch { self.stop(); call.reject("无法打开本机轨迹文件。") }
        }
    }

    private func authorize() {
        guard let path = active, let call = permissionCall else { return }
        if manager.authorizationStatus == .notDetermined { return }
        permissionCall = nil
        guard manager.authorizationStatus == .authorizedWhenInUse || manager.authorizationStatus == .authorizedAlways else {
            stop(); call.reject("请在 iPhone 设置中允许 Slow Walk 使用期间定位，并开启精确位置。"); return
        }
        do {
            if !FileManager.default.fileExists(atPath: path.path) {
                try Data().write(to: path, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            }
            file = try WalkLog.open(path)
            beganAt = Date()
            lastTime = floor(beganAt.timeIntervalSince1970 * 1000)
            first = true
            warning = ""
            manager.allowsBackgroundLocationUpdates = true
            manager.startUpdatingLocation()
            startMotion()
            if #available(iOS 16.2, *) {
                live.begin(elapsed: call.getDouble("elapsed") ?? 0, english: call.getBool("english") ?? false)
            }
            call.resolve()
        } catch { stop(); call.reject("本机存储不可用，未开始记录。") }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if manager === lookup {
            lookupAuthorized(manager); return
        }
        guard manager === self.manager else { return }
        if permissionCall != nil { authorize() }
        else if active != nil && (manager.authorizationStatus == .denied || manager.authorizationStatus == .restricted) {
            warning = "定位权限已关闭"; stop()
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        if manager === lookup {
            guard let fix = locations.last, fix.horizontalAccuracy >= 0 else {
                finishLookup(["state":"unavailable"]); return
            }
            finishLookup(["lat":fix.coordinate.latitude, "lng":fix.coordinate.longitude,
                          "accuracy":fix.horizontalAccuracy, "at":fix.timestamp.timeIntervalSince1970 * 1000])
            return
        }
        guard manager === self.manager else { return }
        guard active != nil, let handle = file else { return }
        do {
            for p in locations {
                let t = floor(p.timestamp.timeIntervalSince1970 * 1000)
                guard t > lastTime, CLLocationCoordinate2DIsValid(p.coordinate),
                      p.horizontalAccuracy >= 0 else { continue }
                let age = p.timestamp.timeIntervalSince(beganAt)
                if p.horizontalAccuracy > 35 || (first && age < 10 && p.horizontalAccuracy > 20) {
                    warning = "正在等待更准确的定位"
                    continue
                }
                var row: [String: Any] = ["timestamp": t, "latitude": p.coordinate.latitude,
                    "longitude": p.coordinate.longitude, "accuracy": p.horizontalAccuracy,
                    "speed": p.speed, "speedAccuracy": p.speedAccuracy, "segmentStart": first]
                if let estimate = motion.speed(at: p.timestamp.timeIntervalSince1970) {
                    row["motionSpeed"] = estimate
                }
                try WalkLog.append(row, to: handle)
                if #available(iOS 16.2, *), abs(p.timestamp.timeIntervalSinceNow) < 30 { live.fix() }
                first = false
                lastTime = t
                warning = ""
            }
        } catch { warning = "轨迹写入失败，请检查存储空间"; stop() }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        if manager === lookup {
            finishLookup(["state":"unavailable"]); return
        }
        guard manager === self.manager else { return }
        warning = "暂时无法定位，请到开阔处重试"
        if (error as? CLError)?.code == .denied { stop() }
    }

    private func stop(pausing: Bool = false) {
        if #available(iOS 16.2, *) {
            if pausing { live.pause() } else { live.finish() }
        }
        leg = UUID()
        pedometer.stopUpdates()
        activities.stopActivityUpdates()
        motion = WalkMotion()
        manager.stopUpdatingLocation()
        manager.allowsBackgroundLocationUpdates = false
        try? file?.close()
        file = nil
        active = nil
        permissionCall?.reject("记录已取消")
        permissionCall = nil
    }

    // Consume only complete rows. Keep them until IndexedDB confirms final save.
    private func transfer(_ call: CAPPluginCall, mode: String) {
        DispatchQueue.main.async {
            do {
                let path = try self.url(call)
                let recording = self.active == path
                if mode == "recordingState" {
                    call.resolve(["running": recording && self.file != nil])
                    return
                }
                if recording && mode != "read" { self.stop(pausing: mode == "pause") }
                else if mode == "clear", self.active == nil, #available(iOS 16.2, *) { self.live.finish() }
                if mode == "clear" {
                    if FileManager.default.fileExists(atPath: path.path) {
                        try FileManager.default.removeItem(at: path)
                    }
                    call.resolve(); return
                }
                let (rows, offset) = try WalkLog.read(path, from: call.getInt("offset") ?? 0)
                call.resolve(["rows":rows,"offset":offset,"running":self.active == path,
                              "warning":self.warning,"precise":self.manager.accuracyAuthorization == .fullAccuracy])
            } catch { call.reject("无法读取手机上的散步记录。") }
        }
    }

    @objc func recordingState(_ call: CAPPluginCall) { transfer(call,mode:"recordingState") }
    @objc func read(_ call: CAPPluginCall) { transfer(call,mode:"read") }
    @objc func pause(_ call: CAPPluginCall) { transfer(call,mode:"pause") }
    @objc func clear(_ call: CAPPluginCall) { transfer(call,mode:"clear") }
}
#endif
