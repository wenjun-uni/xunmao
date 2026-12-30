import AppKit
import WebKit
import UniformTypeIdentifiers

private typealias Dict = [String: Any]
private struct AppError: LocalizedError {
    let errorDescription: String?
    init(_ text: String) { errorDescription = text }
}

// One serial store per process. A failed load must never be replaced by an empty database.
private final class Store: @unchecked Sendable {
    let queue = DispatchQueue(label: "XunMao.local-store", qos: .userInitiated)
    private var readable = false

    func folder() throws -> URL {
        let fm = FileManager.default
        let support = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        let url = support.appendingPathComponent("XunMao", isDirectory: true)
        try fm.createDirectory(at: url, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        return url
    }

    func perform(_ method: String, args: Dict) throws -> Any {
        let url = try folder().appendingPathComponent("data.json")
        if method == "load" {
            readable = false
            do {
                let object = try JSONSerialization.jsonObject(with: Data(contentsOf: url))
                guard let data = object as? Dict else { throw AppError("本地数据格式错误，请检查 data.json。") }
                readable = true
                return data
            } catch let e as CocoaError where e.code == .fileReadNoSuchFile {
                readable = true
                return NSNull()
            } catch {
                throw AppError("无法读取本地数据，已暂停保存以保护原文件。\n\(error.localizedDescription)")
            }
        }
        guard readable else { throw AppError("请先成功加载本地数据，再保存更改。") }
        guard let object = args["data"] as? Dict, JSONSerialization.isValidJSONObject(object)
        else { throw AppError("保存内容不是有效的 JSON 对象。") }
        let body = try JSONSerialization.data(withJSONObject: object, options: [.withoutEscapingSlashes])
        let v1Backup = url.deletingLastPathComponent().appendingPathComponent("before-2.0.json")
        if !FileManager.default.fileExists(atPath: v1Backup.path), FileManager.default.fileExists(atPath: url.path),
           let previous = try? JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? Dict, previous["jobs"] == nil && previous["quotes"] == nil {
            try FileManager.default.copyItem(at: url, to: v1Backup)
        }
        try body.write(to: url, options: .atomic)
        try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath:url.path)
        return true
    }
}

@MainActor
private final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private let store = Store()
    private var window: NSWindow!
    private var webView: WKWebView!
    private var indexURL: URL!
    private var lockFD: Int32 = -1

    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            let path = try store.folder().appendingPathComponent(".launch.lock").path
            lockFD = open(path, O_CREAT | O_RDWR | O_CLOEXEC | O_NOFOLLOW, 0o600)
            guard lockFD >= 0 else { throw AppError("无法访问本地数据目录。") }
            guard flock(lockFD, LOCK_EX | LOCK_NB) == 0 else {
                if let id = Bundle.main.bundleIdentifier,
                   let prior = NSRunningApplication.runningApplications(withBundleIdentifier: id)
                    .first(where: { $0.processIdentifier != getpid() }) {
                    prior.activate(options: [.activateAllWindows])
                    NSApp.terminate(nil)
                    return
                }
                throw AppError("数据目录已被占用，请检查是否有其他寻贸窗口在运行。")
            }
            guard let url = Bundle.main.url(forResource: "index", withExtension: "html")
            else { throw AppError("找不到界面文件 index.html，请使用完整的应用程序包。") }
            indexURL = url
        } catch {
            fail(error)
            return
        }
        buildMenu()
        let available = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1440, height: 900)
        let size = NSSize(width: min(1350, available.width - 36), height: min(870, available.height - 56))
        window = NSWindow(contentRect: NSRect(origin: .zero, size: size),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false
        window.title = "寻贸 · 自动获客与报价"
        window.contentMinSize = NSSize(width: min(1020, size.width), height: min(670, size.height))
        window.tabbingMode = .disallowed
        window.center()
        window.setFrameAutosaveName("XunMaoMain")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        // Restrict network access in addition to the page's CSP. Only the native bridge has network access.
        let rules = #"[{"trigger":{"url-filter":".*"},"action":{"type":"block"}},{"trigger":{"url-filter":"^file:"},"action":{"type":"ignore-previous-rules"}},{"trigger":{"url-filter":"^data:"},"action":{"type":"ignore-previous-rules"}},{"trigger":{"url-filter":"^blob:"},"action":{"type":"ignore-previous-rules"}}]"#
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "local-only-v1", encodedContentRuleList: rules) { [weak self] list, error in
            guard let self else { return }
            guard let list else { self.fail(error ?? AppError("无法限制外部资源。")); return }
            let config = WKWebViewConfiguration()
            config.websiteDataStore = .nonPersistent()
            config.preferences.javaScriptCanOpenWindowsAutomatically = false
            config.userContentController.add(list)
            config.userContentController.add(self, name: "host")
            let view = WKWebView(frame: .zero, configuration: config)
            view.navigationDelegate = self
            view.uiDelegate = self
            view.allowsBackForwardNavigationGestures = false
            self.webView = view
            self.window.contentView = view
            self.window.makeFirstResponder(view)
            view.loadFileURL(self.indexURL, allowingReadAccessTo: self.indexURL.deletingLastPathComponent())
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationWillTerminate(_ notification: Notification) {
        store.queue.sync { }
        if lockFD >= 0 { close(lockFD) }
    }

    private func fail(_ error: Error) {
        let alert = NSAlert()
        alert.messageText = "无法打开寻贸"
        alert.informativeText = error.localizedDescription
        alert.addButton(withTitle: "退出")
        alert.runModal()
        NSApp.terminate(nil)
    }

    private func buildMenu() {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let item = NSMenuItem()
            bar.addItem(item)
            let submenu = NSMenu(title: title)
            item.submenu = submenu
            return submenu
        }
        let app = menu("寻贸")
        app.addItem(withTitle: "关于寻贸", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "隐藏寻贸", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "退出寻贸", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu("编辑")
        for (title, selector, key) in [("撤销","undo:","z"), ("重做","redo:","Z"), ("剪切","cut:","x"),
                                        ("拷贝","copy:","c"), ("粘贴","paste:","v"), ("全选","selectAll:","a")] {
            if key == "x" { edit.addItem(.separator()) }
            edit.addItem(withTitle: title, action: Selector(selector), keyEquivalent: key)
        }
        let windows = menu("窗口")
        windows.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "缩放", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windows.addItem(withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
        NSApp.windowsMenu = windows
    }

    private func isMainPage(_ url: URL?) -> Bool {
        guard let url, url.isFileURL else { return false }
        return url.standardizedFileURL.path == indexURL.standardizedFileURL.path
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = navigationAction.request.url
        if navigationAction.targetFrame?.isMainFrame == true, isMainPage(url) {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
            if navigationAction.navigationType == .linkActivated, let url,
               isMainPage(navigationAction.sourceFrame.request.url) {
                _ = try? openExternal(url.absoluteString)
            }
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { fail(error) }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.loadFileURL(indexURL, allowingReadAccessTo: indexURL.deletingLastPathComponent())
    }

    private func alert(_ text: String, cancel: Bool = true) -> NSAlert {
        let alert = NSAlert()
        alert.messageText = "寻贸"
        alert.informativeText = text
        alert.addButton(withTitle: "确定")
        if cancel { alert.addButton(withTitle: "取消") }
        return alert
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping () -> Void) {
        alert(message, cancel: false).beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (Bool) -> Void) {
        alert(message).beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let panel = alert(prompt)
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 310, height: 24))
        field.stringValue = defaultText ?? ""
        panel.accessoryView = field
        panel.window.initialFirstResponder = field
        panel.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn ? field.stringValue : nil) }
    }

    // callAsyncJavaScript passes structured values; no user-provided text is interpolated into a script.
    private func reply(_ id: Any, _ result: Any = NSNull(), error: Error? = nil) {
        let args: Dict = ["requestId": id, "payload": result, "err": error.map { $0.localizedDescription as Any } ?? NSNull()]
        webView.callAsyncJavaScript("window.__nativeReply(requestId,payload,err)", arguments: args,
                                    in: nil, in: .page, completionHandler: nil)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.webView === webView, message.frameInfo.isMainFrame, isMainPage(message.frameInfo.request.url),
              let body = message.body as? Dict, let id = body["id"], let method = body["method"] as? String else { return }
        let args = body["args"] as? Dict ?? [:]
        if method == "save" || method == "load" {
            let db = store
            db.queue.async {
                let result = Result { try db.perform(method, args: args) }
                DispatchQueue.main.async {
                    switch result {
                    case .success(let value): self.reply(id, value)
                    case .failure(let error): self.reply(id, error: error)
                    }
                }
            }
            return
        }
        Task {
            do {
                let value: Any
                switch method {
                case "models": value = try await AI.models()
                case "chat": value = try await AI.chat(args)
                case "scan": value = try await Discovery.scan(args)
                case "research": value = try await Discovery.research(args)
                case "quotation": value = try Quotation.pdf(args)
                case "search": value = try await Discovery.search(args)
                case "inspect": value = try await Discovery.inspect(args)
                case "export": value = try await exportFile(args)
                case "import": value = try await importFile(args)
                case "openExternal": value = try openExternal(args["url"] as? String ?? "")
                case "copy":
                    guard let text = args["text"] as? String else { throw AppError("缺少需要拷贝的文字。") }
                    NSPasteboard.general.clearContents()
                    guard NSPasteboard.general.setString(text, forType: .string) else { throw AppError("无法写入剪贴板。") }
                    value = true
                case "dataFolder":
                    guard NSWorkspace.shared.open(try store.folder()) else { throw AppError("无法打开数据目录。") }
                    value = true
                default: throw AppError("未知操作。")
                }
                reply(id, value)
            } catch { reply(id, error: error) }
        }
    }

    private func openExternal(_ raw: String) throws -> Bool {
        guard let parts = URLComponents(string: raw), let scheme = parts.scheme?.lowercased(),
              parts.user == nil, parts.password == nil,
              (["https", "http"].contains(scheme) && !(parts.host ?? "").isEmpty) ||
                (scheme == "mailto" && parts.host == nil && !parts.path.contains(where: { $0.isNewline })),
              let url = parts.url else { throw AppError("仅支持有效的网页或邮件链接。") }
        guard NSWorkspace.shared.open(url) else { throw AppError("请检查系统默认浏览器或邮件应用。") }
        return true
    }

    private func exportFile(_ args: Dict) async throws -> Bool {
        guard let encoded = args["base64"] as? String, let data = Data(base64Encoded: encoded),
              let name = args["name"] as? String, !name.isEmpty else { throw AppError("导出内容无效。") }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = (name as NSString).lastPathComponent
        panel.canCreateDirectories = true
        panel.isExtensionHidden = false
        if let type = UTType(filenameExtension: (name as NSString).pathExtension) { panel.allowedContentTypes = [type] }
        guard await panel.beginSheetModal(for: window) == .OK, let url = panel.url else { return false }
        try data.write(to: url, options: .atomic)
        return true
    }

    private func importFile(_ args: Dict) async throws -> Any {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = false
        panel.canChooseDirectories = false
        let types = (args["extensions"] as? [String] ?? []).compactMap { UTType(filenameExtension: $0) }
        if !types.isEmpty { panel.allowedContentTypes = types }
        guard await panel.beginSheetModal(for: window) == .OK, let url = panel.url else { return NSNull() }
        let metadata = try url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
        guard metadata.isRegularFile == true, let size = metadata.fileSize, size <= 32 * 1024 * 1024
        else { throw AppError("请选择大小不超过 32 MB 的文件。") }
        let data = try Data(contentsOf: url)
        return ["name": url.lastPathComponent, "base64": data.base64EncodedString()]
    }
}

let application = NSApplication.shared
private let delegate = MainActor.assumeIsolated { AppDelegate() }
application.delegate = delegate
application.setActivationPolicy(.regular)
application.run()
