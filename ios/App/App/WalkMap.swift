import UIKit
import MapKit
import Capacitor

// The web layer sends exactly the filtered points used by the diary and distance counter.
@objc(WalkMap)
final class WalkMap: CAPPlugin, CAPBridgedPlugin {
    let identifier = "WalkMap"
    let jsName = "WalkMap"
    let pluginMethods: [CAPPluginMethod] = ["show", "hide", "places"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }
    private var live: RouteView?
    private weak var review: UIViewController?

    private var placesScreen: PlacePicker?
    @objc func places(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let host = self.bridge?.viewController, host.presentedViewController == nil else {
                call.reject("Map unavailable")
                return
            }
            let vc = PlacePicker()
            vc.english = call.getBool("english") == true
            vc.pins = call.getArray("pins", JSObject.self) ?? []
            vc.center = call.getArray("center", Double.self) ?? []
            vc.done = { [weak self] result in
                self?.placesScreen = nil
                call.resolve(result)
            }
            let nav = UINavigationController(rootViewController: vc)
            nav.modalPresentationStyle = .fullScreen
            self.placesScreen = vc
            host.present(nav, animated: true)
        }
    }


    @objc func hide(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.live?.removeFromSuperview()
            self.live = nil
            call.resolve()
        }
    }

    @objc func show(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let host = self.bridge?.viewController,
                  let rows = call.getArray("points", [Double].self), !rows.isEmpty else {
                call.reject("地图暂不可用"); return
            }
            let english = call.getBool("english") == true
            let map: RouteView
            if call.getBool("review") == true {
                guard host.presentedViewController == nil else { call.reject("请稍后重试"); return }
                let vc = UIViewController()
                map = RouteView(frame: host.view.bounds)
                map.isReview = true
                map.isAtlas = call.getBool("atlas") == true
                vc.view = map
                vc.title = call.getString("title") ?? "散步路线"
                vc.navigationItem.rightBarButtonItem = UIBarButtonItem(title: english ? "Done" : "完成", style: .done,
                    target: self, action: #selector(self.closeReview))
                let nav = UINavigationController(rootViewController: vc)
                nav.modalPresentationStyle = .fullScreen
                self.review = nav
                host.present(nav, animated: true)
            } else {
                map = self.live ?? RouteView(frame: .zero)
                let size = host.view.bounds.size
                let height = size.height * min(1, max(0,call.getDouble("height") ?? 0))
                map.frame = CGRect(x: (size.width - min(size.width,460))/2, y: 0,
                                   width: min(size.width,460), height: height)
                if self.live == nil { host.view.addSubview(map); self.live = map }
            }
            map.english = english
            map.render(rows)
            if let guide = call.getArray("guide",[Double].self),guide.count>1 {
                let coords = guide.compactMap { pair -> CLLocationCoordinate2D? in
                    guard pair.count == 2 else { return nil }
                    let point = CLLocationCoordinate2D(latitude:pair[0],longitude:pair[1])
                    return CLLocationCoordinate2DIsValid(point) ? point : nil
                }
                if coords.count>1 {
                    let line = MKPolyline(coordinates:coords,count:coords.count)
                    line.title = "guide"
                    map.addOverlay(line,level:.aboveRoads)
                }
            }
            call.resolve()
        }
    }

    @objc private func closeReview() { review?.dismiss(animated: true) }
}

private final class RouteView: MKMapView, MKMapViewDelegate {
    private var palette = [ObjectIdentifier: ([UIColor], [CGFloat])]()
    private var fitted: MKMapRect?
    var isReview = false
    private let fit = UIButton(type: .system)
    var english = false {
        didSet { fit.accessibilityLabel = english ? "Show full route" : "查看整条路线" }
    }
    private var turnLabel: String { english ? "Turn" : "折返" }
    private var endLabel: String { isReview ? (english ? "Finish" : "终点") : (english ? "Current location" : "当前位置") }
    private var manual = false
    override init(frame: CGRect) {
        super.init(frame: frame)
        delegate = self
        isRotateEnabled = false
        isPitchEnabled = false
        pointOfInterestFilter = .excludingAll
        fit.setImage(UIImage(systemName: "arrow.up.left.and.arrow.down.right"), for: .normal)
        fit.accessibilityLabel = "查看整条路线"
        fit.backgroundColor = .systemBackground
        fit.tintColor = .systemTeal
        fit.layer.cornerRadius = 21
        fit.translatesAutoresizingMaskIntoConstraints = false
        addSubview(fit)
        NSLayoutConstraint.activate([fit.widthAnchor.constraint(equalToConstant: 42),
            fit.heightAnchor.constraint(equalToConstant: 42),
            fit.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -14),
            fit.topAnchor.constraint(equalTo: safeAreaLayoutGuide.topAnchor, constant: 14)])
        fit.addTarget(self, action: #selector(refit), for: .touchUpInside)
    }
    required init?(coder: NSCoder) { fatalError() }

    func mapView(_ mapView: MKMapView, regionWillChangeAnimated animated: Bool) {
        if subviews.contains(where: { $0.gestureRecognizers?.contains(where: {
            $0.state == .began || $0.state == .changed
        }) == true }) { manual = true }
    }
    @objc private func refit() {
        manual = false
        if let rect = fitted {
            setVisibleMapRect(rect, edgePadding: UIEdgeInsets(top: 100,left: 38,bottom: 58,right: 38), animated: false)
        }
    }
    var isAtlas = false
    func render(_ rows: [[Double]]) {
        var coords = [CLLocationCoordinate2D](), colors = [UIColor](), lengths = [CGFloat]()
        var rect = MKMapRect.null
        var markers = [MKPointAnnotation]()
        func flush() {
            defer { coords.removeAll(); colors.removeAll(); lengths.removeAll() }
            guard coords.count > 1, let total = lengths.last, total > 0 else { return }
            let line = MKPolyline(coordinates: coords, count: coords.count)
            colors[0] = colors[1]
            palette[ObjectIdentifier(line)] = (colors, lengths.map { $0 / total })
            addOverlay(line, level: .aboveRoads)
        }
        removeOverlays(overlays)
        removeAnnotations(annotations)
        palette.removeAll()
        for (index,row) in rows.enumerated() {
            guard row.count == 7 else { flush(); continue }
            let c = CLLocationCoordinate2D(latitude: row[0], longitude: row[1])
            guard CLLocationCoordinate2DIsValid(c) else { flush(); continue }
            if row[5] > 0 { flush() }
            let pt = MKMapPoint(c)
            rect = rect.union(MKMapRect(origin: pt,size: MKMapSize(width: 1,height: 1)))
            if !isAtlas && (index == 0 || index == rows.count-1 || row[6] > 0) {
                let mark = MKPointAnnotation()
                mark.coordinate = c
                mark.title = index == rows.count-1 ? endLabel : index == 0 ? (english ? "Start" : "起点") : turnLabel
                markers.append(mark)
            }
            let increment = coords.last.map { MKMapPoint($0).distance(to: pt) } ?? 0
            if increment == 0 && !coords.isEmpty { continue }
            lengths.append((lengths.last ?? 0) + increment)
            coords.append(c)
            colors.append(UIColor(red:row[2]/255, green:row[3]/255, blue:row[4]/255, alpha:isAtlas ? 0.5 : 1))
        }
        flush()
        addAnnotations(markers)
        guard !rect.isNull else { return }
        let minimum = (isReview ? 36.0 : 85.0) * MKMapPointsPerMeterAtLatitude(rect.origin.coordinate.latitude)
        let next = rect.insetBy(dx:min(0,(rect.width-minimum)/2),dy:min(0,(rect.height-minimum)/2))
        if !manual && (fitted == nil || !visibleMapRect.insetBy(dx:visibleMapRect.width*0.10,dy:visibleMapRect.height*0.18).contains(rect)) {
            fitted = next
            refit()
        } else { fitted = next }
    }
    func mapView(_ mapView: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
        if let line = overlay as? MKPolyline, line.title == "guide" {
            let renderer = MKPolylineRenderer(polyline:line)
            renderer.strokeColor = UIColor.systemPurple.withAlphaComponent(0.65)
            renderer.lineWidth = 6
            renderer.lineDashPattern = [6,5]
            return renderer
        }
        guard let line = overlay as? MKPolyline, let (colors, stops) = palette[ObjectIdentifier(line)]
            else { return MKOverlayRenderer(overlay: overlay) }
        let stroke = MKGradientPolylineRenderer(polyline: line)
        stroke.lineWidth = 6
        stroke.lineJoin = .round
        stroke.lineCap = .round
        stroke.setColors(colors, locations: stops)
        return stroke
    }
    func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
        guard let mark = annotation as? MKPointAnnotation else { return nil }
        let pin = MKAnnotationView(annotation: mark, reuseIdentifier: nil)
        let turn = mark.title == turnLabel
        pin.image = UIGraphicsImageRenderer(size: CGSize(width:24,height:24)).image { _ in
            let dot = UIBezierPath(ovalIn: CGRect(x:turn ? 1:4,y:turn ? 1:4,width:turn ? 22:16,height:turn ? 22:16))
            (mark.title == endLabel ? UIColor.systemOrange : UIColor(red:0.06,green:0.23,blue:0.2,alpha:1)).setFill()
            dot.fill(); UIColor.white.setStroke(); dot.lineWidth = 2; dot.stroke()
            if turn { UIImage(systemName:"arrow.uturn.backward")?.withTintColor(.white).draw(in:CGRect(x:6,y:6,width:12,height:12)) }
        }
        pin.displayPriority = .required
        pin.accessibilityLabel = mark.title
        return pin
    }
}

private final class PlacePicker: UIViewController, MKMapViewDelegate {
    var pins: [JSObject] = []
    var center: [Double] = []
    var english = false
    var done: ((JSObject) -> Void)?
    private let map = MKMapView()
    private var indices = [ObjectIdentifier:Int]()

    override func viewDidLoad() {
        super.viewDidLoad()
        view = map
        map.delegate = self
        navigationItem.leftBarButtonItem = UIBarButtonItem(barButtonSystemItem: .cancel, target:self, action:#selector(cancel))
        title = pins.isEmpty ? (english ? "Tap to pin" : "点地图选位置") : (english ? "Nearby" : "附近地图")
        var rect = MKMapRect.null
        for (i, pin) in pins.enumerated() {
            guard let lat = pin["lat"] as? Double, let lng = pin["lng"] as? Double else { continue }
            let mark = MKPointAnnotation()
            mark.coordinate = CLLocationCoordinate2D(latitude:lat, longitude:lng)
            guard CLLocationCoordinate2DIsValid(mark.coordinate) else { continue }
            mark.title = pin["title"] as? String
            indices[ObjectIdentifier(mark)] = i
            map.addAnnotation(mark)
            rect = rect.union(MKMapRect(origin:MKMapPoint(mark.coordinate),size:MKMapSize(width:1,height:1)))
        }
        if !rect.isNull {
            map.setVisibleMapRect(rect.insetBy(dx:-850,dy:-850),edgePadding:UIEdgeInsets(top:150,left:48,bottom:90,right:48),animated:false)
        } else {
            if center.count == 2 {
                map.setRegion(MKCoordinateRegion(center: CLLocationCoordinate2D(latitude:center[0],longitude:center[1]),latitudinalMeters:1000,longitudinalMeters:1000),animated:false)
            }
            map.addGestureRecognizer(UITapGestureRecognizer(target:self, action:#selector(place(_:))))
        }
    }
    @objc private func cancel(){ finish([:]) }
    @objc private func place(_ tap: UITapGestureRecognizer) {
        let point = map.convert(tap.location(in:map),toCoordinateFrom:map)
        finish(["lat":point.latitude,"lng":point.longitude])
    }
    func mapView(_ mapView: MKMapView, didSelect view: MKAnnotationView) {
        if let pin = view.annotation as? MKPointAnnotation, let index = indices[ObjectIdentifier(pin)] {
            finish(["index":index])
        }
    }
    private func finish(_ result: JSObject) {
        guard let callback = done else { return }
        done = nil
        dismiss(animated:true){ callback(result) }
    }
}
