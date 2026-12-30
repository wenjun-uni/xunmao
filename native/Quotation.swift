import AppKit
import CoreGraphics

/// The public quotation is deliberately independent of the costing worksheet.
/// The whitelist is the only route from UI fields into this single-page document.
@MainActor enum Quotation {
    private struct Problem: LocalizedError {
        let errorDescription: String?
        init(_ message: String) { errorDescription = message }
    }
    private static let pageSize = CGRect(x: 0, y: 0, width: 210 * 72 / 25.4, height: 297 * 72 / 25.4)
    private static let keys = ["number", "date", "company", "seller", "buyer", "product", "specs",
                               "quantity", "unit", "price", "currency", "total", "terms", "delivery",
                               "validity", "payment", "notes"]

    static func pdf(_ args: [String: Any]) throws -> String {
        var values = [String: String]()
        for key in keys {
            let raw = (args[key] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard raw.utf8.count < 14_000 else { throw Problem("报价内容过长，请精简规格、条款或备注后重试。") }
            values[key] = raw.replacingOccurrences(of: "\r\n", with: "\n")
                .replacingOccurrences(of: "\r", with: "\n")
                .replacingOccurrences(of: "\t", with: "    ")
        }
        guard values.values.contains(where: { !$0.isEmpty }) else { throw Problem("请先填写报价内容。") }
        var selected: Layout?
        for scale in [CGFloat(1), 0.94, 0.88] {
            let draft = Layout(fields: values, scale: scale, size: pageSize)
            draft.build()
            if draft.fits { selected = draft; break }
        }
        guard let layout = selected else {
            throw Problem("报价超出一页 A4 的可用空间，请缩短公司信息、产品规格、条款、金额或备注后重试。")
        }
        let data = NSMutableData()
        var box = pageSize
        let meta = [kCGPDFContextTitle as String: "Quotation"] as CFDictionary
        guard let sink = CGDataConsumer(data: data as CFMutableData),
              let ctx = CGContext(consumer: sink, mediaBox: &box, meta) else {
            throw Problem("无法创建报价 PDF，请重试。")
        }
        ctx.beginPDFPage(nil)
        ctx.saveGState()
        ctx.translateBy(x: 0, y: pageSize.height)
        ctx.scaleBy(x: 1, y: -1)
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: true)
        layout.draw()
        NSGraphicsContext.restoreGraphicsState()
        ctx.restoreGState()
        ctx.endPDFPage()
        ctx.closePDF()
        guard data.length > 0 else { throw Problem("报价 PDF 未生成，请重试。") }
        return data.base64EncodedString()
    }

    @MainActor private final class Layout {
        let fields: [String: String]
        let scale: CGFloat
        let paper: CGRect
        var fits = true
        private var fills = [(CGRect, NSColor)]()
        private var text = [(NSRect, NSAttributedString)]()
        private let side: CGFloat = 43
        private var width: CGFloat { paper.width - side * 2 }
        private var right: CGFloat { paper.width - side }
        private var footer: CGFloat { paper.height - 66 }
        private let ink = NSColor(srgbRed: 0.075, green: 0.15, blue: 0.26, alpha: 1)
        private let muted = NSColor(srgbRed: 0.29, green: 0.36, blue: 0.47, alpha: 1)
        private let blue = NSColor(srgbRed: 0.10, green: 0.32, blue: 0.79, alpha: 1)
        private let rule = NSColor(srgbRed: 0.81, green: 0.85, blue: 0.91, alpha: 1)
        private let wash = NSColor(srgbRed: 0.93, green: 0.96, blue: 1, alpha: 1)
        private let options: NSString.DrawingOptions = [.usesLineFragmentOrigin, .usesFontLeading]

        init(fields: [String: String], scale: CGFloat, size: CGRect) {
            self.fields = fields
            self.scale = scale
            paper = size
        }
        private subscript(key: String) -> String { fields[key] ?? "" }
        private func band(_ y: CGFloat, _ height: CGFloat, _ color: NSColor) {
            fills.append((CGRect(x: side, y: y, width: width, height: height), color))
        }
        private func priced(_ key: String) -> String {
            self[key].isEmpty ? "" : [self["currency"], self[key]].filter { !$0.isEmpty }.joined(separator: " ")
        }

        // Store the measured attributed strings themselves for drawing. Anything
        // wider than a single money column or taller than the page fails closed.
        @discardableResult private func put(_ value: String, _ x: CGFloat, _ y: CGFloat,
                                             _ w: CGFloat, _ size: CGFloat,
                                             _ weight: NSFont.Weight = .regular, _ color: NSColor? = nil,
                                             align: NSTextAlignment = .left, single: Bool = false,
                                             kern: CGFloat = 0) -> CGFloat {
            guard !value.isEmpty, fits else { return y }
            let p = NSMutableParagraphStyle()
            p.alignment = align
            p.lineBreakMode = .byWordWrapping
            p.lineSpacing = 2 * scale
            let font = NSFont.systemFont(ofSize: size * scale, weight: weight)
            let attributes: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color ?? ink,
                                                              .paragraphStyle: p, .kern: kern]
            let string = NSAttributedString(string: value, attributes: attributes)
            if single && (value.contains("\n") || string.size().width > w - 1) { fits = false; return y }
            let measure = string.boundingRect(with: NSSize(width: w, height: 100_000), options: options)
            let h = ceil(measure.height) + 2
            guard measure.width <= w + 1, y + h < paper.height - 16 else { fits = false; return y }
            text.append((NSRect(x: x, y: y, width: w, height: h), string))
            return y + h
        }

        private func party(_ title: String, _ name: String, _ more: String,
                           _ x: CGFloat, _ y: CGFloat, _ w: CGFloat) -> CGFloat {
            let top = put(title, x, y, w, 9, .semibold, blue, kern: 0.75) + 6 * scale
            let primary = name.isEmpty ? more : name
            let first = put(primary, x, top, w, 13.5, .semibold)
            if more.isEmpty || primary == more { return first }
            return put(more, x, first + 3 * scale, w, 10.5, .regular, muted)
        }

        func build() {
            let pad = 16 * scale
            band(39, 2.8, blue)
            let top: CGFloat = 59
            var y = put("Quotation", side, top, 207, 31, .semibold, ink, kern: -0.65)
            var meta = top + 2
            let labels = [("number", "Quote no."), ("date", "Date")]
            let style = NSFont.systemFont(ofSize: 10.5 * scale, weight: .semibold)
            let widest = labels.map { (self[$0.0] as NSString).size(withAttributes: [.font: style]).width }.max() ?? 0
            let metaWidth = min(width - 294, ceil(widest) + 4)
            for (key, label) in labels where !self[key].isEmpty {
                let a = put(label, right - metaWidth - 80, meta, 68, 10, .regular, muted, align: .right)
                let b = put(self[key], right - metaWidth, meta, metaWidth, 10.5, .semibold, ink, align: .right)
                meta = max(a, b) + 3
            }
            y = max(y, meta) + 20 * scale
            let sender = !self["company"].isEmpty || !self["seller"].isEmpty
            let buyer = !self["buyer"].isEmpty
            if sender || buyer {
                band(y, 0.65, rule)
                y += pad
                let col = sender && buyer ? (width - 28) / 2 : width
                let a = sender ? party("FROM", self["company"], self["seller"], side, y, col) : y
                let b = buyer ? party("PREPARED FOR", self["buyer"], "", right - col, y, col) : y
                y = max(a, b) + 27 * scale
            }

            let qty = [self["quantity"], self["unit"]].filter { !$0.isEmpty }.joined(separator: " ")
            let price = priced("price")
            let hasItem = !self["product"].isEmpty || !self["specs"].isEmpty
            if hasItem || !qty.isEmpty || !price.isEmpty {
                let outer = side + 12
                let amountW: CGFloat = price.isEmpty ? 0 : 127
                let countW: CGFloat = qty.isEmpty ? 0 : 100
                let amountX = right - amountW - 12
                let countX = amountX - countW - (price.isEmpty ? 0 : 14)
                let itemW = countX - outer - (qty.isEmpty ? 0 : 14)
                band(y, 32 * scale, ink)
                if hasItem { put("Description", outer, y + 9 * scale, itemW, 10.2, .medium, .white) }
                if !qty.isEmpty { put("Quantity", countX, y + 9 * scale, countW, 10.2, .medium, .white, align: .right) }
                if !price.isEmpty { put("Unit price", amountX, y + 9 * scale, amountW, 10.2, .medium, .white, align: .right) }
                y += 47 * scale
                let p = put(self["product"], outer, y, itemW, 12.3, .semibold)
                let q = put(qty, countX, y, countW, 11.2, .medium, ink, align: .right)
                let u = put(price, amountX, y, amountW, 11.2, .medium, ink, align: .right, single: true)
                y = max(p, q, u)
                if !self["specs"].isEmpty {
                    y = put(self["specs"], outer, y + 7 * scale, width - 24, 10.7, .regular, muted)
                }
                y += pad
                band(y, 0.7, rule)
            }

            if !priced("total").isEmpty {
                band(y, 53 * scale, wash)
                put("Total", side + 12, y + 19 * scale, 95, 11, .semibold)
                put(priced("total"), side + 120, y + 13 * scale, width - 132, 20.5, .semibold, blue, align: .right, single: true)
                y += 53 * scale
            }

            let terms = [("terms", "Trade terms"), ("delivery", "Delivery"),
                         ("payment", "Payment"), ("validity", "Validity")].filter { !self[$0.0].isEmpty }
            if !terms.isEmpty {
                y = put("Commercial terms", side, y + 29 * scale, width, 14, .semibold) + 9 * scale
                for (key, label) in terms {
                    band(y, 0.6, rule)
                    let a = put(label, side, y + 10 * scale, 108, 10.7, .medium, muted)
                    let b = put(self[key], side + 126, y + 10 * scale, width - 126, 10.7)
                    y = max(a, b) + 8 * scale
                }
                band(y, 0.6, rule)
            }
            if !self["notes"].isEmpty {
                y = put("Notes", side, y + 23 * scale, width, 12.5, .semibold) + 5 * scale
                y = put(self["notes"], side, y, width, 10.7, .regular, muted)
            }
            guard y < footer - 12 else { fits = false; return }
            band(footer, 0.65, rule)
            put("Quotation", side, footer + 12, width / 2, 9.4, .medium, muted)
            put("1 / 1", right - 65, footer + 12, 65, 9.4, .medium, muted, align: .right)
        }

        func draw() {
            for (bounds, color) in fills { color.setFill(); bounds.fill() }
            for (bounds, string) in text { string.draw(with: bounds, options: options) }
        }
    }
}
