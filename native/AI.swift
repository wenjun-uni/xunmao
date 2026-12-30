import Foundation

/// The only model endpoint is the local Ollama daemon. Never follow a redirect
/// to another host or select a model declared as remote by the daemon.
enum AI {
    private struct Failure: LocalizedError {
        let message: String
        var errorDescription: String? { message }
        init(_ message: String) { self.message = message }
    }

    private final class LocalOnly: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask,
                        willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest,
                        completionHandler: @escaping (URLRequest?) -> Void) {
            completionHandler(nil)
        }
    }

    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.connectionProxyDictionary = [:]
        config.timeoutIntervalForResource = 150
        return URLSession(configuration: config, delegate: LocalOnly(), delegateQueue: nil)
    }()

    private static func call(_ endpoint: String, body: [String:Any]? = nil) async throws -> [String:Any] {
        var request = URLRequest(url: URL(string: "http://127.0.0.1:11434/api/" + endpoint)!)
        request.timeoutInterval = body == nil ? 5 : 140
        if let body = body {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch let err as URLError {
            switch err.code {
            case .timedOut:
                throw Failure("本机模型响应超时，请稍后重试或选择更小的模型。")
            case .cancelled:
                throw Failure("已取消生成。")
            default:
                throw Failure("未能连接本机 Ollama。请打开 Ollama，确认服务已启动后重试。")
            }
        } catch {
            throw Failure("连接本机 Ollama 失败，请检查服务后重试。")
        }
        guard let http = response as? HTTPURLResponse else { throw Failure("本机 Ollama 响应无效。") }
        let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String:Any]
        if !(200..<300).contains(http.statusCode) || obj?["error"] != nil {
            let error = (obj?["error"] as? String ?? "").lowercased()
            if error.contains("does not support thinking") || error.contains("doesn't support thinking") {
                throw ModelCapability.unsupportedThinking
            }
            if error.contains("memory") || error.contains("out of space") {
                throw Failure("运行模型所需的内存或磁盘空间不足，请关闭其他应用或切换较小的模型。")
            }
            if http.statusCode == 404 || error.contains("not found") {
                throw Failure("找不到指定的本地模型，请刷新模型列表后重新选择。")
            }
            throw Failure("本机 Ollama 请求失败（\(http.statusCode)），请检查模型是否支持对话或切换模型。")
        }
        guard let result = obj else { throw Failure("本机模型未返回有效数据，请重试。") }
        return result
    }

    private enum ModelCapability: Error { case unsupportedThinking }

    static func models() async throws -> [String] {
        let tags = try await call("tags")
        guard let available = tags["models"] as? [[String:Any]] else {
            throw Failure("无法读取本机模型列表，请检查 Ollama 服务。")
        }
        let names = available.compactMap { entry -> String? in
            guard let name = entry["name"] as? String, !name.isEmpty,
                  entry["remote_host"] == nil, entry["remote_model"] == nil else { return nil }
            let lower = name.lowercased()
            guard !lower.contains(":cloud"), !lower.hasSuffix("-cloud"),
                  !lower.hasPrefix("ollama.com/") else { return nil }
            if let capabilities = entry["capabilities"] as? [String],
               !capabilities.isEmpty && !capabilities.contains("completion") { return nil }
            return name
        }
        return names.sorted { ($0 == "qwen3:4b" ? 0 : 1, $0) < ($1 == "qwen3:4b" ? 0 : 1, $1) }
    }

    static func chat(_ args: [String:Any]) async throws -> String {
        let system = (args["system"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let prompt = (args["prompt"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !prompt.isEmpty else { throw Failure("请先填写生成内容所需的信息。") }
        guard system.utf8.count + prompt.utf8.count <= 24000 else {
            throw Failure("输入内容较长，请精简后重试。")
        }
        let names = try await models()
        guard let first = names.first else {
            throw Failure("请先在 Ollama 下载支持对话的本地模型，例如 qwen3:4b。")
        }
        let selected = (args["model"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let model = selected.isEmpty ? first : selected
        guard names.contains(model) else {
            throw Failure("所选模型不在本机，请刷新列表并选择已下载的模型。")
        }
        let temperature = min(1.2, max(0, (args["temperature"] as? NSNumber)?.doubleValue ?? 0.35))
        let maxTokens = max(48, min(2048, (args["maxTokens"] as? NSNumber)?.intValue ?? 600))
        let json = args["json"] as? Bool == true
        var messages: [[String:String]] = []
        if !system.isEmpty { messages.append(["role":"system", "content":system]) }
        messages.append(["role":"user", "content":prompt])
        var body: [String:Any] = [
            "model": model,
            "stream": false,
            "think": false,
            "messages": messages,
            "options": ["temperature": temperature, "num_predict": maxTokens, "num_ctx": 8192]
        ]
        if json { body["format"] = "json" }
        let response: [String:Any]
        do {
            response = try await call("chat", body: body)
        } catch ModelCapability.unsupportedThinking {
            body.removeValue(forKey: "think")
            response = try await call("chat", body: body)
        }
        guard response["done_reason"] as? String != "length" else {
            throw Failure("本机模型生成的内容过长，请缩短要求再试。")
        }
        guard let message = response["message"] as? [String:Any],
              let content = message["content"] as? String else {
            throw Failure("模型返回内容格式不正确，请重新生成。")
        }
        let result = content
            .replacingOccurrences(of: "(?is)<think>.*?(?:</think>|$)", with: "", options: .regularExpression)
            .replacingOccurrences(of: "\\r\\n?", with: "\n", options: .regularExpression)
            .replacingOccurrences(of: "[ \\t]+(?=\\n)", with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard !result.isEmpty else { throw Failure("本机模型没有生成内容，请重试或切换模型。") }
        if json, (try? JSONSerialization.jsonObject(with: Data(result.utf8))) == nil {
            throw Failure("模型返回的结构化结果无效，请重新生成。")
        }
        return result
    }
}
