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

#if os(iOS)
import UIKit
import CoreLocation
import Capacitor
import CryptoKit

final class WalkViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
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
    let pluginMethods: [CAPPluginMethod] = ["begin", "read", "pause", "clear", "recordingState"].map {
        CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)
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
            stop(); call.reject("请在 iPhone 设置中允许 Slow Walker 使用期间定位，并开启精确位置。"); return
        }
        do {
            if !FileManager.default.fileExists(atPath: path.path) {
                try Data().write(to: path, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            }
            file = try WalkLog.open(path)
            lastTime = Date().timeIntervalSince1970 * 1000 - 1000
            first = true
            warning = ""
            manager.allowsBackgroundLocationUpdates = true
            manager.startUpdatingLocation()
            call.resolve()
        } catch { stop(); call.reject("本机存储不可用，未开始记录。") }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if permissionCall != nil { authorize() }
        else if active != nil && (manager.authorizationStatus == .denied || manager.authorizationStatus == .restricted) {
            warning = "定位权限已关闭"; stop()
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard active != nil, let handle = file else { return }
        do {
            for p in locations {
                let t = floor(p.timestamp.timeIntervalSince1970 * 1000)
                guard t > lastTime, CLLocationCoordinate2DIsValid(p.coordinate),
                      p.horizontalAccuracy >= 0, p.horizontalAccuracy <= 50 else { continue }
                let row: [String: Any] = ["timestamp": t, "latitude": p.coordinate.latitude,
                    "longitude": p.coordinate.longitude, "accuracy": p.horizontalAccuracy,
                    "speed": p.speed, "speedAccuracy": p.speedAccuracy, "segmentStart": first]
                try WalkLog.append(row, to: handle)
                first = false
                lastTime = t
                warning = ""
            }
        } catch { warning = "轨迹写入失败，请检查存储空间"; stop() }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        warning = "暂时无法定位，请到开阔处重试"
        if (error as? CLError)?.code == .denied { stop() }
    }

    private func stop() {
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
                if recording && mode != "read" { self.stop() }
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
