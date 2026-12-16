import AuthenticationServices
import Capacitor
import UIKit

// Only the Supabase authorization code is returned to the local web view.
// The PKCE verifier stays with the Supabase client which initiated the request.
@objc(WalkAuth)
final class WalkAuth: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    let identifier = "WalkAuth"
    let jsName = "WalkAuth"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "google", returnType: CAPPluginReturnPromise)
    ]
    private var session: ASWebAuthenticationSession?
    private var anchor: ASPresentationAnchor?
    private let scheme = "com.ellencheng.slowwalker"

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        anchor ?? ASPresentationAnchor()
    }

    @objc func google(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self, self.session == nil, let window = self.bridge?.viewController?.view.window else {
                call.reject("请回到 App 后重试。"); return
            }
            guard let challenge = call.getString("challenge"),
                  challenge.count == 43,
                  challenge.range(of: "^[a-zA-Z0-9_-]{43}$", options: .regularExpression) != nil,
                  var request = URLComponents(string: "https://mdxzznxhuyqsufcdcomq.supabase.co/auth/v1/authorize") else {
                call.reject("无法开始安全登录，请重试。"); return
            }
            request.queryItems = [
                URLQueryItem(name: "provider", value: "google"),
                URLQueryItem(name: "redirect_to", value: self.scheme + "://auth/callback"),
                URLQueryItem(name: "code_challenge", value: challenge),
                URLQueryItem(name: "code_challenge_method", value: "s256"),
                URLQueryItem(name: "prompt", value: "select_account")
            ]
            guard let url = request.url else { call.reject("登录地址无效。"); return }
            self.anchor = window
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: self.scheme) { [weak self] url, error in
                DispatchQueue.main.async { [weak self] in
                    guard let self else { return }
                    self.session = nil
                    self.anchor = nil
                    if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin {
                        call.reject("已取消登录"); return
                    }
                    guard let url, let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
                          parts.scheme == self.scheme, parts.host == "auth", parts.path == "/callback",
                          parts.user == nil, parts.password == nil, parts.port == nil,
                          let query = parts.queryItems, !query.contains(where: { $0.name == "error" }),
                          let code = query.first(where: { $0.name == "code" })?.value, !code.isEmpty else {
                        call.reject("Google 登录未完成，请重新选择账号。"); return
                    }
                    call.resolve(["code": code])
                }
            }
            self.session = session
            session.presentationContextProvider = self
            if !session.start() {
                self.session = nil
                self.anchor = nil
                call.reject("无法打开 Google 登录，请重试。")
            }
        }
    }
}
