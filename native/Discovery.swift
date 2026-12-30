import Foundation
import Compression
import Darwin

/// Public, on-demand business lookup. All category, keyword and ranking work happens
/// locally. Each area is a geographic sample, not a municipal boundary.
enum Discovery {
    private struct Failure: LocalizedError {
        let errorDescription: String?
        init(_ text: String) { errorDescription = text }
    }
    private static let damaged = Failure("商家数据格式暂时无法识别。")
    private static let ua = "XunMao/2.0 (macOS; local business directory)"
    private typealias Row = [String:String]
    private static let noSpace = CharacterSet.whitespacesAndNewlines
    private static func fold(_ s: String) -> String {
        s.trimmingCharacters(in: noSpace).folding(options: [.diacriticInsensitive, .caseInsensitive, .widthInsensitive], locale: Locale(identifier:"en_US_POSIX"))
    }
    private static let zh = Locale(identifier:"zh_Hans")
    private struct City {
        let name: String, country: String, code: String, lat: Double, lon: Double, id: String
    }
    private static let cities: [String:[City]] = {
        var index: [String:[City]] = [:]
        guard let url = Bundle.main.url(forResource:"cities",withExtension:"tsv"),
              let text = try? String(contentsOf:url,encoding:.utf8) else { return index }
        var regions:Row = ["AE":"阿联酋"]
        text.enumerateLines { line,_ in
            let p = line.split(separator:"\t")
            guard p.count == 5, let lat=Double(p[1]), let lon=Double(p[2]), abs(lat)<86, abs(lon)<=180, Int(p[3]) != nil else { return }
            let code=String(p[0]), names=p[4].split(separator:",")
            guard let name=names.first else { return }
            if regions[code]==nil { regions[code] = zh.localizedString(forRegionCode:code) ?? code }
            // The nominal Dubai centroid is outside the central trading area.
            // Use GeoNames 292261 (Dayrah) for its map tile, retaining Dubai's own city ID.
            let isDubai = p[3]=="292223"
            let c=City(name:String(name),country:regions[code] ?? code,code:code,
                       lat:isDubai ? 25.27143:lat,lon:isDubai ? 55.30207:lon,id:String(p[3]))
            for key in Set(names.map { fold(String($0)) }) { index[key,default:[]].append(c) }
        }
        return index
    }()
    private static func city(_ text: String) throws -> City {
        guard !cities.isEmpty else { throw Failure("未找到本地城市库，请重新打开完整的应用程序。") }
        let parts=text.components(separatedBy:CharacterSet(charactersIn:",，")).map(fold)
        let alias=["uk":"gb","usa":"us","united states of america":"us","uae":"ae","阿联酋":"ae","england":"gb","korea":"kr","türkiye":"tr","turkey":"tr","中国香港":"hk"]
        if let key=parts.first, let variants=cities[key] {
            if parts.count==1, let c=variants.first { return c }
            let filter=alias[parts.last ?? ""] ?? parts.last ?? ""
            let en=Locale(identifier:"en_US")
            if let c=variants.first(where:{ [fold($0.country),fold($0.code),fold(en.localizedString(forRegionCode:$0.code) ?? "")].contains(filter) }) { return c }
        }
        throw Failure("本地城市库未匹配到该城市。试试英文城市名，或用逗号区分国家，如 London, UK。")
    }
    private struct Sector {
        let id: String, label: String, pattern: NSRegularExpression
        init(_ key:String,_ title:String,_ patterns:String) {
            id=key; label=title
            pattern=try! NSRegularExpression(pattern:patterns)
        }
        func accepts(_ text:String) -> Bool {
            pattern.firstMatch(in:text,range:NSRange(location:0,length:text.utf16.count)) != nil
        }
    }
    private static let sectors = [
        Sector("wholesale","批发商与贸易公司","wholesal|distributor|supplier|importer|exporter|import export|international trad|trading|distribution|großhandel|批发|贸易"),
        Sector("industrial","工厂与仓储","manufactur|warehouse|industrial|fabrication|machine shop|factory|metallurg|logistic|mechanical engineering|machinery|生产|制造"),
        Sector("construction","建筑与装修","building|construction|contractor|interior design|architecture|architectural|roofing|plumber|flooring|remodel|renovation|装修|建筑"),
        Sector("hardware","五金与建材","(?<!computer )(?<!consumer )hardware|building supply|building material|tools|paint store|timber|plumbing supply|lumber|五金|建材"),
        Sector("furniture","家具与家居","furniture|home decor|home goods|interior design|mattress|bedding|kitchen|lighting|home furnishing|carpet|家具|家居"),
        Sector("electronics","电子与电器","electronic|electrical|computer store|mobile phone|appliance|consumer hardware|computer hardware|telecommunic|电子|电器"),
        Sector("auto","汽车与配件","automotive|automobile|auto part|auto dealer|auto repair|car dealer|car repair|motorcycle|tire shop|motor vehicle|汽车|汽配"),
        Sector("apparel","服装与鞋包","fashion|apparel|clothing|textile|shoe|footwear|luggage|leather goods|handbag|garment|服装|鞋包"),
        Sector("grocery","超市与食品","food and beverage store|grocery|convenience store|marketplace|bakery|supermarket|food processing|food manufactur|butcher|食品|超市"),
        Sector("hospitality","酒店与餐饮","restaurant|hotel|hospitality|lodging|catering|resort|cafe|coffee shop|eatery|motel|酒店|餐饮"),
        Sector("health","医疗与药房","medical|pharma|healthcare|health care|clinic|hospital |dental|optician|drugstore|医疗|药店"),
        Sector("beauty","美妆与个护","beauty|cosmetic|personal care|fragrance|spa |hair salon|nail salon|美妆|美容"),
        Sector("sports","运动与户外","sport|fitness|camping|outdoor|bicycle|gym |hiking|运动|户外"),
        Sector("office","企业与办事处","corporate|business office|professional service|company|b2b|consulting|technology|engineering|agency|consultant|business service|咨询|公司")
    ]
    private static let blanks = ["name":"","city":"","country":"","website":"","phone":"","email":"","industry":"","address":"","source":"","sourceUrl":"","notes":"","summary":""]
    private static func match(_ candidate:Row,_ city:City,_ sector:Sector?,_ keyword:String) -> (Int,Row)? {
        let name=candidate["name"] ?? "", group=candidate["group"] ?? "", detail=candidate["detail"] ?? ""
        let category = group=="hardware_home_and_garden_store" && !detail.isEmpty ? "" : group
        let text=fold([category,detail,name].joined(separator:" ").replacingOccurrences(of:"_",with:" "))+" "
        guard !name.isEmpty, sector?.accepts(text) != false else { return nil }
        let label=sector?.label ?? sectors.first(where:{ $0.accepts(text) })?.label ?? detail.replacingOccurrences(of:"_",with:" ")
        if !keyword.isEmpty && !text.contains(keyword) && !label.contains(keyword) { return nil }
        let address=candidate["address"] ?? "", phone=candidate["phone"] ?? ""
        let web=normalizedURL(candidate["website"] ?? "")?.absoluteString ?? ""
        let email=businessEmail(candidate["email"] ?? "")
        guard !web.isEmpty || !email.isEmpty || !phone.isEmpty else { return nil }
        var row=blanks
        row["name"]=name; row["country"]=city.country; row["city"]=city.name
        row["website"]=web; row["email"]=email; row["phone"]=phone; row["industry"]=label
        row["source"]=candidate["source"]; row["sourceUrl"]=candidate["sourceUrl"]; row["address"]=address
        row["notes"]=detail.replacingOccurrences(of:"_",with:" ")

        var rank=(web.isEmpty ? 0:5)+(email.isEmpty ? 0:8)+(phone.isEmpty ? 0:2)+(address.isEmpty ? 0:1)
        if !keyword.isEmpty && fold(name).contains(keyword) { rank += 8 }
        if let domain = URL(string:web)?.host?.lowercased(), !email.isEmpty, email.lowercased().hasSuffix("@"+domain.replacingOccurrences(of:"www.",with:"")) { rank += 1 }
        return (rank,row)
    }
    static func search(_ args: [String:Any]) async throws -> [[String:Any]] {
        let location=try city(String((args["city"] as? String ?? "").prefix(160)))
        let key=args["category"] as? String ?? "all", sector=sectors.first(where:{$0.id==key})
        let keyword=fold(String((args["keyword"] as? String ?? "").prefix(100)))
        let cap=max(1,min(100,args["limit"] as? Int ?? 30))
        if key != "all" && !key.isEmpty && sector==nil { throw Failure("请选择列表中的行业。") }
        var matches:[(Int,Row)]=[], success=false
        do {
            let records=try await places(location)
            success=true
            matches=records.compactMap{ match($0,location,sector,keyword) }
        } catch { try Task.checkCancellation() }
        if matches.isEmpty {
            do {
                let records=try await wikidata(location)
                success=true
                matches=records.compactMap{ match($0,location,sector,keyword) }
            } catch { try Task.checkCancellation() }
        }
        guard success else { throw Failure("公开商家库暂时连接失败。请检查网络后重试，或改用官网提取和表格导入。") }
        var seen=Set<String>(), result=[[String:Any]]()
        for (_,row) in matches.sorted(by:{ $0.0 > $1.0 }) {
            guard seen.insert(fold(row["name"] ?? "")).inserted else { continue }
            result.append(row)
            if result.count >= cap { break }
        }
        return result
    }

    // A query is evaluated entirely on this Mac. Never include the user's
    // product, role or CRM information in a request to an external provider.
    private struct Phrase {
        let raw:String, re:NSRegularExpression
        static func compile(_ list:[String],limit:Int) throws -> [Phrase] {
            let terms=list.map { $0.trimmingCharacters(in:.whitespacesAndNewlines) }.filter { !$0.isEmpty }
            if terms.count>limit || terms.contains(where: { $0.count>100 }) {
                throw Failure("搜索词过多或过长。请将每个词组限制在 100 个字符内。")
            }
            var known=Set<String>(), out=[Phrase]()
            for raw in terms {
                let s=Discovery.lexical(raw)
                guard !s.isEmpty, known.insert(s).inserted else { continue }
                // Strip accents first, then bound Latin tokens. E.g. Portuguese
                // "móveis" must not match automóveis or imóveis. Permit common
                // German compounds as well as unsegmented Han/Kana scripts.
                let latin=s.allSatisfy { $0.isASCII }
                var body=NSRegularExpression.escapedPattern(for:s)
                if latin {
                    let word=s.split(separator:" ").last ?? ""
                    if word.count>=3 && word.allSatisfy({ $0.isLetter }) {
                        if word.hasSuffix("ies") && word.count>=5 {
                            body=String(body.dropLast(3))+"(?:y|ies)"
                        } else if word.hasSuffix("y"), word.count>=4 {
                            body=String(body.dropLast())+"(?:y|ies)"
                        } else if word.hasSuffix("s") && !word.hasSuffix("ss") && word.count>=4 {
                            body+="?"
                        } else if word=="wholesale" || word=="retail" {
                            body+=word=="wholesale" ? "(?:rs?)?" : "(?:ers?)?"
                        } else if word.count>=3 {
                            body+="(?:es|s)?"
                        }
                    }
                    if s=="mobel" || s=="moebel" {
                        body="(?:mobel|moebel)"
                    } else {
                        if s=="hardware" { body="(?<!computer )(?<!consumer )"+body }
                        body="(?<![a-z0-9])"+body+"(?![a-z0-9])"
                    }
                }
                out.append(Phrase(raw:raw,re:try NSRegularExpression(pattern:body)))
            }
            if !terms.isEmpty && out.isEmpty { throw Failure("请使用含文字或数字的有效搜索词。") }
            return out
        }
        func hits(_ text:String) -> Bool {
            re.firstMatch(in:text,range:NSRange(location:0,length:text.utf16.count)) != nil
        }
    }
    private static let delimiters=try! NSRegularExpression(pattern:#"[^\p{L}\p{N}\p{M}]+"#)
    private static func lexical(_ input:String) -> String {
        let text=fold(input)
        return delimiters.stringByReplacingMatches(in:text,range:NSRange(location:0,length:text.utf16.count),withTemplate:" ").trimmingCharacters(in:noSpace)
    }
    private struct Segment {
        let id:Int, name:String
    }
    private static func regions(_ city:City,wide:Bool) -> [Segment] {
        // Zoom 14 is the only level published for places. Wide mode samples the
        // four adjoining blocks plus four diagonal outer blocks. No assertion
        // that an administrative boundary or entire radius has been covered.
        var offsets=[(0,0,"中心参照区")]
        if wide {
            let side=2.446*cos(city.lat * .pi/180)
            let d=min(10,max(3,Int((6/max(0.5,side)).rounded())))
            offsets += [(1,0,"东侧邻区"),(-1,0,"西侧邻区"),(0,-1,"北侧邻区"),(0,1,"南侧邻区"),
                        (d,-d,"东北外围"),(-d,-d,"西北外围"),(d,d,"东南外围"),(-d,d,"西南外围")]
        }
        return offsets.map { x,y,title in
            Segment(id:tileID(city,dx:x,dy:y),name:title)
        }
    }
    private struct Candidate {
        let row:Row,score:Int,identity:String
    }
    private struct Filters {
        let terms:[Phrase],roles:[Phrase],sector:Sector?
        func select(_ record:Row,city:City,area:String) -> Candidate? {
            let name=record["name"] ?? ""
            let specific=record["detail"] ?? ""
            var group=record["group"] ?? ""
            if !specific.isEmpty && (group=="hardware_home_and_garden_store" || group.contains("_or_")) {
                group=""
            }
            var fields=[String]()
            for field in [specific,group,record["secondary"] ?? "",name] where !field.isEmpty {
                let plain=field.replacingOccurrences(of:"_",with:" ")
                if !fields.contains(plain) { fields.append(plain) }
            }
            let description=fields.joined(separator:" · ")
            let text=fields.map(Discovery.lexical).joined(separator:" · ")
            if let sector, !sector.accepts(text+" ") { return nil }
            let keywords=terms.filter { $0.hits(text) }
            guard terms.isEmpty || !keywords.isEmpty else { return nil }
            let channels=roles.filter { $0.hits(text) }
            guard let (contact,base)=match(record,city,nil,"") else { return nil }
            var row=base
            row["matched"]=keywords.map(\.raw).joined(separator:", ")
            row["roleMatched"]=channels.map(\.raw).joined(separator:", ")
            row["evidence"]=description
            row["area"]=area
            if let sector { row["industry"]=sector.label }
            if let local=record["locality"], !local.isEmpty { row["city"]=local }
            let nameText=Discovery.lexical(name)
            let isProductInName=keywords.contains { $0.hits(nameText) }
            let isCorporate=sectors[0].accepts(text)
            let site=row["website"] ?? ""
            let host=URL(string:site)?.host?.lowercased() ?? ""
            let platform=["facebook.com","instagram.com","wa.me","linkedin.com","tiktok.com","linktr.ee","x.com","youtube.com"].contains(where:{ host==$0 || host.hasSuffix("."+$0) })
            var score=contact+(isProductInName ? 5:0)
            if !channels.isEmpty { score+=18+min(4,channels.count) }
            if !keywords.isEmpty { score+=min(8,keywords.count*2) }
            if isCorporate { score+=5 }
            if !site.isEmpty && !platform { score+=7 }
            if !host.isEmpty, let email=row["email"], !email.isEmpty, email.hasSuffix("@"+host.replacingOccurrences(of:"www.",with:"")) { score+=5 }
            // Only use Overture's own source confidence to order comparable
            // records. This number says nothing about a lead's intent to buy.
            if let value=record["confidence"].flatMap(Double.init), (0...1).contains(value) {
                score+=Int((value*6).rounded())
            }
            return Candidate(row:row,score:score,identity:nameText)
        }
    }

    /// Returns a count of unique place records with public contact fields that
    /// were actually evaluated. A reachable but empty market is a valid result.
    static func scan(_ args:[String:Any]) async throws -> [String:Any] {
        let location=try city(String((args["city"] as? String ?? "").prefix(160)))
        let key=args["category"] as? String ?? "all"
        let sector=sectors.first(where:{$0.id==key})
        if key != "all" && !key.isEmpty && sector==nil { throw Failure("请选择有效的行业。") }
        let filters=Filters(terms:try Phrase.compile(args["terms"] as? [String] ?? [],limit:32),
                            roles:try Phrase.compile(args["roles"] as? [String] ?? [],limit:20),sector:sector)
        let cap=max(1,min(150,args["limit"] as? Int ?? 40))
        let segments=regions(location,wide:args["wide"] as? Bool ?? false)
        var visited=Set<String>(), names=Set<String>(), results=[Row](), proposals=[Candidate]()
        var areas=0, wikiOK=false, issues=[String](), scannedAreas=[String]()
        let deadline=Date().addingTimeInterval(55)
        func evaluate(_ records:[Row],_ area:String) {
            for r in records {
                guard let key=r["sourceUrl"],visited.insert(key).inserted else { continue }
                if let proposal=filters.select(r,city:location,area:area) { proposals.append(proposal) }
            }
        }
        do {
            let catalog=try await catalogURL()
            // Warm the shared world directory once. Each worker decodes one
            // block in memory and the group is limited to two concurrent reads.
            _=try await bytes(catalog,limit:16384,range:0)
            var pending=segments[...]
            while !pending.isEmpty && Date()<deadline {
                try Task.checkCancellation()
                let chosen=Array(pending.prefix(2))
                pending=pending.dropFirst(chosen.count)
                let responses=await withTaskGroup(of:(Int,[Row]?).self,returning:[(Int,[Row]?)].self) { group in
                    for (i,part) in chosen.enumerated() {
                        group.addTask { (i,try? await places(location,part.id,catalog)) }
                    }
                    var completed=[(Int,[Row]?)]()
                    for await item in group { completed.append(item) }
                    return completed.sorted { $0.0 < $1.0 }
                }
                for (n,records) in responses {
                    guard let records else { continue }
                    areas+=1
                    scannedAreas.append(chosen[n].name)
                    evaluate(records,chosen[n].name)
                }
                if areas==0 && chosen.count>=2 { break }
            }
        } catch {
            try Task.checkCancellation()
        }
        try Task.checkCancellation()
        if areas<segments.count {
            issues.append("地图区域查询成功 \(areas)/\(segments.count)，其余区域超时或暂时不可用。")
        }
        if proposals.isEmpty {
            do {
                let other=try await wikidata(location)
                wikiOK=true
                evaluate(other,"总部登记城市")
                if !proposals.isEmpty { issues.append("使用 Wikidata 的企业总部登记资料补充匹配。") }
            } catch {
                try Task.checkCancellation()
                issues.append("Wikidata 补充查询暂不可用。")
            }
        }
        guard areas>0 || wikiOK else { throw Failure("该城市的公开商家库和补充来源均无法访问，请检查网络后重试。") }
        let ranked=proposals.sorted { $0.score > $1.score }
        for item in ranked {
            if !item.identity.isEmpty && !names.insert(item.identity).inserted { continue }
            results.append(item.row)
            if results.count==cap { break }
        }
        if results.isEmpty {
            issues.append("本次采样未找到符合条件且有公开联系方式的商家，可扩大范围或调整搜索词。")
        }
        return ["rows":results,"scanned":visited.count,"areas":areas,"warnings":issues,
                "areaNames":scannedAreas,"city":location.name,"country":location.country]
    }

    // The delegate disables automatic redirects and limits decoded response sizes.
    private final class Fetch: NSObject, URLSessionDataDelegate, @unchecked Sendable {
        private final class Pending {
            let limit:Int, ranged:Bool
            var bytes=Data()
            var response:HTTPURLResponse?
            let cont: CheckedContinuation<(Data,HTTPURLResponse),Error>
            init(limit:Int,range:Bool,continuation:CheckedContinuation<(Data,HTTPURLResponse),Error>) {
                self.limit=limit; self.ranged=range; self.cont=continuation
            }
        }
        private let lock=NSLock()
        private var active=[Int:Pending]()
        private var client:URLSession!
        override init() {
            super.init()
            let config=URLSessionConfiguration.ephemeral
            config.httpShouldSetCookies=false; config.httpCookieStorage=nil
            config.urlCredentialStorage=nil; config.urlCache=nil
            config.timeoutIntervalForResource=25
            config.httpMaximumConnectionsPerHost=3
            client=URLSession(configuration:config,delegate:self,delegateQueue:nil)
        }
        private func pending(_ task:URLSessionTask,remove:Bool=false) -> Pending? {
            lock.lock(); defer { lock.unlock() }
            return remove ? active.removeValue(forKey:task.taskIdentifier) : active[task.taskIdentifier]
        }
        static let shared=Fetch()
        func run(_ request:URLRequest,limit:Int,range:Bool=false) async throws -> (Data,HTTPURLResponse) {
            let task=client.dataTask(with:request)
            return try await withCheckedThrowingContinuation { continuation in
                lock.lock()
                active[task.taskIdentifier]=Pending(limit:limit,range:range,continuation:continuation)
                lock.unlock()
                task.resume()
            }
        }
        func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping (URLRequest?)->Void) {
            completionHandler(nil)
        }
        func urlSession(_ session:URLSession,dataTask:URLSessionDataTask,didReceive response:URLResponse,completionHandler:@escaping (URLSession.ResponseDisposition)->Void) {
            guard let state=pending(dataTask),let r=response as? HTTPURLResponse,r.expectedContentLength<=state.limit,(!state.ranged || r.statusCode==206) else { completionHandler(.cancel); return }
            state.response=r; completionHandler(.allow)
        }
        func urlSession(_ session:URLSession,dataTask:URLSessionDataTask,didReceive data:Data) {
            guard let state=pending(dataTask), state.bytes.count+data.count<=state.limit else { dataTask.cancel(); return }
            state.bytes.append(data)
        }
        func urlSession(_ session:URLSession,task:URLSessionTask,didCompleteWithError error:Error?) {
            guard let state=pending(task,remove:true) else { return }
            if let error { state.cont.resume(throwing:error) }
            else if let response=state.response { state.cont.resume(returning:(state.bytes,response)) }
            else { state.cont.resume(throwing:damaged) }
        }
    }
    private static let cache: NSCache<NSString,NSData> = {
        let c=NSCache<NSString,NSData>(); c.totalCostLimit=50_000_000; c.countLimit=120; return c
    }()
    private static func bytes(_ url:URL, limit:Int, range:Int?=nil) async throws -> Data {
        let key="\(url.absoluteString)@\(range ?? -1)/\(limit)" as NSString
        if let value=cache.object(forKey:key) { return value as Data }
        try Task.checkCancellation()
        var req=URLRequest(url:url,timeoutInterval:limit>100_000 ? 15:8)
        req.setValue(ua,forHTTPHeaderField:"User-Agent")
        if let start=range {
            req.setValue("bytes=\(start)-\(start+limit-1)",forHTTPHeaderField:"Range")
            req.setValue("identity",forHTTPHeaderField:"Accept-Encoding")
        }
        let (data,r)=try await Fetch.shared.run(req,limit:limit,range:range != nil)
        guard r.statusCode/100==2, !data.isEmpty else { throw damaged }
        if let start=range {
            guard data.count==limit, r.value(forHTTPHeaderField:"Content-Range")?.hasPrefix("bytes \(start)-") == true else { throw damaged }
        }
        cache.setObject(data as NSData,forKey:key,cost:data.count)
        return data
    }
    private static func wikidata(_ city:City) async throws -> [Row] {
        // The GeoNames identifier is read only from the signed city gazetteer.
        let q="""
        SELECT DISTINCT ?org ?website ?orgLabel ?industryLabel WHERE {
            ?hq wdt:P1566 "\(city.id)" .
            ?org wdt:P159 ?hq ; wdt:P856 ?website ; wdt:P452 ?industry .
            FILTER NOT EXISTS { ?org wdt:P576 ?dissolved }
            SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
        } LIMIT 300
        """
        var spec=URLComponents(string:"https://query.wikidata.org/sparql")!
        spec.queryItems=[URLQueryItem(name:"query",value:q), URLQueryItem(name:"format",value:"json")]
        guard let url=spec.url else { throw damaged }
        let data=try await bytes(url,limit:1_000_000)
        guard let root=try JSONSerialization.jsonObject(with:data) as? [String:Any],
              let results=root["results"] as? [String:Any], let items=results["bindings"] as? [[String:Row]] else { throw damaged }
        return items.compactMap { item in
            guard let name=item["orgLabel"]?["value"], let id=item["org"]?["value"]?.split(separator:"/").last,
                  name != id, id.hasPrefix("Q"), Int(id.dropFirst()) != nil else { return nil }
            return ["name":name,"website":item["website"]?["value"] ?? "","detail":item["industryLabel"]?["value"] ?? "",
                    "source":"Wikidata","sourceUrl":"https://www.wikidata.org/wiki/\(id)"]
        }
    }

    // Read individual Overture Places blocks using PMTiles 3 / gzip / MVT.
    private static let bucket="https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com"
    private static func release() async -> String {
        let previous = "2026-11-18.0"
        guard let index = URL(string:bucket+"/?list-type=2&prefix=tiles%2F&delimiter=%2F"),
              let content=try? await bytes(index,limit:32_768),
              let list=String(data:content,encoding:.utf8) else { return previous }
        return matches(#"[0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]+"#,list).max() ?? previous
    }
    private struct Reader {
        let data:Data
        var index=0
        var end:Bool { index>=data.count }
        mutating func integer() throws -> Int {
            var v=0
            for n in 0..<9 {
                guard index<data.count else { throw damaged }
                let b=Int(data[index]); index+=1
                v |= (b&127) << (n*7)
                if b&128==0 { return v }
            }
            throw damaged
        }
        mutating func take(_ n:Int) throws -> Data {
            guard n>=0, n<=data.count-index else { throw damaged }
            defer { index+=n }
            return data.subdata(in:index..<(index+n))
        }
        mutating func field() throws -> (Int,Data) {
            let tag=try integer()
            switch tag&7 {
            case 2:
                let n=try integer()
                return (tag>>3,try take(n))
            case 0:
                // Feature ids can use all 64 bits. Skip this unsigned varint
                // without coercing it to the signed integer used for lengths.
                for i in 0..<10 {
                    guard index<data.count else { throw damaged }
                    let byte=data[index]; index+=1
                    if byte&128==0 { break }
                    if i==9 { throw damaged }
                }
            case 1: _=try take(8)
            case 5: _=try take(4)
            default: throw damaged
            }
            return (0,Data())
        }
    }
    private static func unzip(_ data:Data) throws -> Data {
        guard data.count>=19, data.prefix(4).elementsEqual([31,139,8,0]) else { throw damaged }
        let size=data.suffix(4).reversed().reduce(0){ $0*256+Int($1) }
        guard (1...36_000_000).contains(size) else { throw damaged }
        var output=Data(count:size)
        let n=output.withUnsafeMutableBytes { (dest:UnsafeMutableRawBufferPointer) in
            data.withUnsafeBytes { (input:UnsafeRawBufferPointer) in
                compression_decode_buffer(dest.bindMemory(to:UInt8.self).baseAddress!,size,
                    input.bindMemory(to:UInt8.self).baseAddress!+10,data.count-18,nil,COMPRESSION_ZLIB)
            }
        }
        guard n==size else { throw damaged }
        return output
    }
    private struct Entry { let offset:Int, length:Int, directory:Bool }
    private static func find(_ data:Data, _ tile:Int) throws -> Entry? {
        var src=Reader(data:try unzip(data))
        let n=try src.integer()
        guard n<=100_000 else { throw damaged }
        var current=0, key=0, at = -1, run=0, sizes=[Int]()
        for i in 0..<n {
            let d=try src.integer()
            guard d<1<<45 else { throw damaged }
            current+=d
            if current<=tile { key=current; at=i }
        }
        if at<0 { return nil }
        for i in 0..<n {
            let count=try src.integer()
            if i==at { run=count }
        }
        if run>0 && tile-key>=run { return nil }
        for _ in 0..<n {
            let n=try src.integer()
            guard n>0,n<=8_000_000 else { throw damaged }
            sizes.append(n)
        }
        var position=0
        for i in 0...at {
            let value=try src.integer()
            guard value<1<<47, value>0 || i>0 else { throw damaged }
            position = value>0 ? value-1 : position+sizes[i-1]
        }
        return Entry(offset:position,length:sizes[at],directory:run==0)
    }
    private static func tileID(_ city:City,dx:Int=0,dy:Int=0) -> Int {
        let n=16384
        var x=Int((city.lon+180)/360*Double(n))
        var y=Int((1-asinh(tan(city.lat * .pi/180)) / .pi)/2*Double(n))
        x=(x+dx+n)%n
        y=max(0,min(n-1,y+dy))
        var s=n/2, id=(n*n-1)/3
        while s>0 {
            let rx=x&s==0 ? 0:1, ry=y&s==0 ? 0:1
            id+=s*s*((3*rx)^ry)
            if ry==0 {
                if rx==1 { x=s-1-x; y=s-1-y }
                swap(&x,&y)
            }
            s/=2
        }
        return id
    }
    private static func catalogURL() async throws -> URL {
        let snapshot=await release()
        guard let url=URL(string:bucket+"/tiles/"+snapshot+"/places.pmtiles") else { throw damaged }
        return url
    }
    private static func places(_ city:City) async throws -> [Row] {
        try await places(city,tileID(city),catalogURL())
    }
    private static func places(_ city:City,_ id:Int,_ url:URL) async throws -> [Row] {
        let head=try await bytes(url,limit:16384,range:0)
        func u64(_ offset:Int) throws -> Int {
            let v=head[offset..<(offset+8)].reversed().reduce(UInt64(0)){ ($0<<8)+UInt64($1) }
            guard v < 1<<47 else { throw damaged }
            return Int(v)
        }
        guard head.prefix(8)==Data("PMTiles\u{03}".utf8),head[97]==2,head[98]==2,head[99]==1,head[101]>=14 else { throw damaged }
        let root=try u64(8), length=try u64(16), leaves=try u64(40), base=try u64(56)
        guard root+length<=head.count else { throw damaged }
        var directory=head.subdata(in:root..<(root+length))
        for _ in 0...3 {
            guard let e=try find(directory,id) else { return [] }
            let data=try await bytes(url,limit:e.length,range:(e.directory ? leaves:base)+e.offset)
            if !e.directory { return try parseTile(unzip(data),city:city) }
            directory=data
        }
        throw damaged
    }
    private static func parsed(_ json:String?) -> Any? {
        guard let s=json, s.utf8.count<16000 else { return nil }
        return try? JSONSerialization.jsonObject(with:Data(s.utf8))
    }
    private static func parseTile(_ data:Data,city:City) throws -> [Row] {
        var tile=Reader(data:data), records=[Row]()
        while !tile.end {
            let (type,layerData)=try tile.field()
            if type != 3 { continue }
            var layer=Reader(data:layerData),features=[Data](),keys=[String](),values=[String](),name=""
            while !layer.end {
                let (k,payload)=try layer.field()
                switch k {
                case 1: name=String(decoding:payload,as:UTF8.self)
                case 2: features.append(payload)
                case 3: keys.append(String(decoding:payload,as:UTF8.self))
                case 4:
                    var item=Reader(data:payload)
                    if payload.count==9 && payload.first==25 {
                        let bits=payload.dropFirst().reversed().reduce(UInt64(0)) { ($0<<8) | UInt64($1) }
                        values.append(String(Double(bitPattern:bits)))
                    } else if !item.end, let (num,v)=try? item.field(),num==1 {
                        values.append(String(decoding:v,as:UTF8.self))
                    } else { values.append("") }
                default: break
                }
                guard keys.count<10_000, values.count<600_000, features.count<100_000 else { throw damaged }
            }
            if name != "place" { continue }
            for feature in features {
                var fields=Reader(data:feature), props=Row()
                while !fields.end {
                    let (k,tags)=try fields.field()
                    if k != 2 { continue }
                    var pairs=Reader(data:tags)
                    while !pairs.end {
                        let k=try pairs.integer(),v=try pairs.integer()
                        guard k<keys.count, v<values.count else { throw damaged }
                        props[keys[k]]=values[v]
                    }
                }
                guard let business=props["@name"]?.trimmingCharacters(in:noSpace), !business.isEmpty,
                      let id=props["id"], UUID(uuidString:id) != nil,
                      !(props["operating_status"] ?? "").contains("closed") else { continue }
                func first(_ key:String) -> String { ((parsed(props[key]) as? [String])?.first ?? "").trimmingCharacters(in:noSpace) }
                let web=first("websites"), phone=first("phones"), email=first("emails")
                if web.isEmpty && phone.isEmpty && email.isEmpty { continue }
                let address=(parsed(props["addresses"]) as? [[String:Any]])?.first ?? [:]
                if let iso=address["country"] as? String, iso != city.code { continue }
                let classification=parsed(props["taxonomy"]) as? [String:Any]
                let primary=classification?["primary"] as? String
                let secondary=(classification?["alternates"] as? [String] ?? []).prefix(5).joined(separator:" · ")
                let group=props["basic_category"] ?? ""
                let url="https://explore.overturemaps.org/?mode=inspect&feature=places.place.\(id)#14/\(city.lat)/\(city.lon)"
                records.append(["name":business,"group":group,"detail":primary ?? group,"secondary":secondary,"website":web,
                                "locality":address["locality"] as? String ?? "","confidence":props["confidence"] ?? "",
                                "phone":phone,"email":email,"address":address["freeform"] as? String ?? "",
                                "source":"Overture Maps","sourceUrl":url])
            }
        }
        return records
    }

    // Domains only. HTTPS even if an old directory still lists an HTTP URL.
    // Never execute remote markup, submit forms, send cookies or follow a
    // server redirect without first checking its destination.
    private static func normalizedURL(_ input:String) -> URL? {
        var s=input.trimmingCharacters(in:noSpace)
        guard !s.isEmpty,s.utf8.count<=2048,!s.contains("\\"),s.rangeOfCharacter(from:.controlCharacters)==nil else { return nil }
        if s.hasPrefix("//") { s="https:"+s }
        else if !s.contains("://") { s="https://"+s }
        guard var p=URLComponents(string:s), ["http","https"].contains(p.scheme?.lowercased() ?? ""),
              p.user==nil,p.password==nil,p.port==nil || p.port==443 || (p.scheme=="http" && p.port==80),
              let host=p.url?.host?.lowercased(),host.count<254,host.contains("."),
              ![".localhost",".nip.io",".sslip.io",".localtest.me",".lvh.me",".home.arpa"].contains(where:host.hasSuffix),
              let tld=host.split(separator:".").last,tld.count>=2,tld.first?.isLetter==true,
              !["internal","local","lan","localhost","home","corp","test","invalid","onion","arpa","localdomain"].contains(String(tld)),
              host.split(separator:".",omittingEmptySubsequences:false).allSatisfy({ part in
                  (1...63).contains(part.count) && part.first != "-" && part.last != "-" &&
                  part.allSatisfy({$0.isASCII && ($0.isLetter || $0.isNumber || $0=="-")})
              }) else { return nil }
        p.scheme="https"; p.port=nil; p.fragment=nil; p.host=host
        return p.url
    }
    private static func requirePublicHost(_ host:String) throws {
        var result:UnsafeMutablePointer<addrinfo>?
        var hints=addrinfo()
        hints.ai_socktype=SOCK_STREAM; hints.ai_family=AF_UNSPEC
        guard getaddrinfo(host,nil,&hints,&result)==0,let first=result else { throw Failure("无法解析官网地址，请检查拼写或网络连接。") }
        defer { freeaddrinfo(first) }
        func public4(_ a:in_addr) -> Bool {
            let n=UInt32(bigEndian:a.s_addr)
            // Some desktop VPNs resolve all public hostnames to synthetic
            // 198.18.x.y destinations. No raw IP URL is accepted, and the
            // original DNS name still has to pass HTTPS certificate checks.
            return ![0,10,127].contains(n>>24) && (n>>24)<224 &&
                   (n>>16) != 0xa9fe && (n>>16) != 0xc0a8 &&
                   (n>>20) != 0xac1 && (n>>22) != 0x191 &&
                   ![0xc00000,0xc00002,0xc63364,0xcb0071].contains(n>>8)
        }
        var current=result
        while let node=current {
            let i=node.pointee
            let allowed:Bool
            if i.ai_family==AF_INET {
                allowed=i.ai_addr.withMemoryRebound(to:sockaddr_in.self,capacity:1){public4($0.pointee.sin_addr)}
            } else if i.ai_family==AF_INET6 {
                var addr=i.ai_addr.withMemoryRebound(to:sockaddr_in6.self,capacity:1){$0.pointee.sin6_addr}
                allowed=withUnsafeBytes(of:&addr) { p in
                    if p.prefix(10).allSatisfy({$0==0}) && p[10]==255 && p[11]==255 {
                        return public4(in_addr(s_addr:p.loadUnaligned(fromByteOffset:12,as:UInt32.self)))
                    }
                    return p[0]&0xe0==0x20 && !(p[0]==0x20 && p[1]==0x02)
                }
            } else { allowed=false }
            if !allowed { throw Failure("仅支持可公开访问的企业官网，不读取本机或内网地址。") }
            current=i.ai_next
        }
    }
    private static func page(_ start:URL,until:Date=Date().addingTimeInterval(18)) async throws -> (URL,String) {
        var url=start
        func bare(_ s:String) -> String {
            let h=s.lowercased()
            return h.hasPrefix("www.") ? String(h.dropFirst(4)):h
        }
        for _ in 0..<4 {
            guard let host=url.host,until.timeIntervalSinceNow>0 else { break }
            try Task.checkCancellation()
            try requirePublicHost(host)
            try Task.checkCancellation()
            guard until.timeIntervalSinceNow>0 else {break}
            var request=URLRequest(url:url,timeoutInterval:min(until.timeIntervalSinceNow,12))
            request.setValue(ua,forHTTPHeaderField:"User-Agent")
            request.setValue("text/html,application/xhtml+xml",forHTTPHeaderField:"Accept")
            let (data,res):(Data,HTTPURLResponse)
            do { (data,res)=try await Fetch.shared.run(request,limit:2_500_000) }
            catch { throw Failure("未能读取该网页。请确认官网支持 HTTPS 且页面可公开访问，或直接粘贴联系页网址。") }
            if (300...399).contains(res.statusCode) {
                guard let next=res.value(forHTTPHeaderField:"Location"),let location=URL(string:next,relativeTo:url)?.absoluteURL,
                      let checked=normalizedURL(location.absoluteString),bare(checked.host ?? "")==bare(host) else {
                    throw Failure("官网跳转到了不同域名。请核对后输入最终官网地址。")
                }
                url=checked; continue
            }
            guard res.statusCode/100==2 else { throw Failure("该网站未允许读取此页面（HTTP \(res.statusCode)），请改用公开联系页或手动填写。") }
            guard ["text/html","application/xhtml+xml"].contains(res.mimeType ?? "") else { throw Failure("该链接不是 HTML 网页，请输入企业官网或联系页。") }
            guard let html=String(data:data,encoding:.utf8) ?? String(data:data,encoding:.windowsCP1252) else { throw Failure("未能识别此网页的文字编码。") }
            return (url,html)
        }
        throw Failure("该网址重定向过多或超时，请使用最终官网地址重试。")
    }
    private static func matches(_ pattern:String,_ s:String,group:Int=0,cap:Int=100) -> [String] {
        guard let re=try? NSRegularExpression(pattern:pattern,options:[.caseInsensitive,.dotMatchesLineSeparators]) else { return [] }
        let value=s as NSString
        var out=[String]()
        re.enumerateMatches(in:s,range:NSRange(location:0,length:value.length)) { match,_,stop in
            guard let match, match.numberOfRanges>group else { return }
            let r=match.range(at:group)
            if r.location != NSNotFound { out.append(value.substring(with:r)) }
            if out.count>=cap { stop.pointee=true }
        }
        return out
    }
    private static func clean(_ input:String) -> String {
        var s=input.replacingOccurrences(of:#"<[^>]{1,2048}>"#,with:" ",options:.regularExpression)
        let entities=["&amp;":"&","&lt;":"<","&gt;":">","&quot;":"\"","&apos;":"'","&nbsp;":" ","&ndash;":"–","&mdash;":"—","&copy;":"©","&reg;":"®","&rsquo;":"’","&commat;":"@"]
        for (k,v) in entities { s=s.replacingOccurrences(of:k,with:v) }
        for e in Set(matches(#"&#(?:[0-9]{1,7}|x[0-9a-f]{1,6});"#,s,cap:60)) {
            let hex=e.lowercased().hasPrefix("&#x")
            if let n=UInt32(e.dropFirst(hex ? 3:2).dropLast(),radix:hex ? 16:10),n>31,let u=UnicodeScalar(n) {
                s=s.replacingOccurrences(of:e,with:String(u))
            }
        }
        return s.replacingOccurrences(of:#"\s+"#,with:" ",options:.regularExpression).trimmingCharacters(in:noSpace)
    }
    private static func businessEmail(_ raw:String) -> String {
        let e=raw.trimmingCharacters(in:noSpace).lowercased()
        guard e.utf8.count<254,e.contains("@"),
              e.range(of:#"^[a-z0-9._%+\-]+@[a-z0-9\-]+(?:\.[a-z0-9\-]+)*\.[a-z]{2,24}$"#,options:.regularExpression) != nil,
              ![".png",".jpg",".webp",".gif",".svg",".jpeg","@example.com","@example.org"].contains(where:e.hasSuffix),
              !["no-reply","noreply","do-not-reply"].contains(where:e.hasPrefix) else { return "" }
        return e
    }
    /// Only JSON data is decoded. No page assets, remote schema references, or
    /// JavaScript are loaded. Ignore person profiles and product review objects.
    private static func organization(_ html:String) -> Row {
        let items=matches(#"<script\b[^>]{0,1024}type\s*=\s*['"]application/ld\+json['"][^>]{0,1024}>(.{1,65536}?)</script\s*>"#,html,group:1,cap:12)
        var best=Row()
        for raw in items {
            guard let data=try? JSONSerialization.jsonObject(with:Data(raw.utf8)) else { continue }
            var objects=data as? [[String:Any]] ?? []
            if let object=data as? [String:Any] {
                objects.append(object)
                objects.append(contentsOf:object["@graph"] as? [[String:Any]] ?? [])
            }
            for object in objects.prefix(200) {
                var types=object["@type"] as? [String] ?? []
                if let t=object["@type"] as? String { types.append(t) }
                let categories=["organization","business","company","corporation","store","supplier","manufacturer","hotel","restaurant","service","clinic"]
                guard types.contains(where:{ item in categories.contains(where:item.lowercased().hasSuffix) }) else { continue }
                var fields=Row()
                let contact=object["contactPoint"] as? [String:Any] ?? (object["contactPoint"] as? [[String:Any]])?.first
                for key in ["name","email","telephone","description"] {
                    if let value=object[key] as? String ?? contact?[key] as? String, !value.isEmpty {
                        fields[key]=clean(String(value.prefix(900)))
                    }
                }
                if let place=object["address"] as? [String:Any] {
                    if let v=place["addressLocality"] as? String { fields["city"]=v }
                    if let v=place["addressCountry"] as? String { fields["country"]=v.count==2 ? (zh.localizedString(forRegionCode:v.uppercased()) ?? v):v }
                    if let v=place["streetAddress"] as? String { fields["address"]=clean(v) }
                } else if let v=object["address"] as? String { fields["address"]=clean(v) }
                if fields.count>best.count { best=fields }
            }
        }
        return best
    }
    private static func extract(_ html:String,_ url:URL,prepared:String?=nil) -> Row {
        func one(_ pattern:String,_ src:String) -> String { matches(pattern,src,group:1,cap:1).first ?? "" }
        let schema=organization(html)
        let body=prepared ?? withoutScripts(html)
        var meta=Row()
        for tag in matches(#"<meta\b[^>]{1,4096}>"#,body) {
            let key=one(#"\b(?:name|property)\s*=\s*['"]([^'"]+)['"]"#,tag).lowercased()
            let v=one(#"\bcontent\s*=\s*"([^"]+)""#,tag)
            if !key.isEmpty { meta[key]=clean(v.isEmpty ? one(#"\bcontent\s*=\s*'([^']+)'"#,tag):v) }
        }
        let title=clean(one(#"<title\b[^>]*>(.{1,600}?)</title\s*>"#,body))
        let rawName=schema["name"] ?? meta["og:site_name"] ?? meta["og:title"] ?? title
        let name=rawName.isEmpty ? url.host ?? "" : rawName
        let visible=clean(String(body.prefix(240_000)))
        let summary=meta["description"] ?? meta["og:description"] ?? schema["description"] ?? visible
        let emails=[schema["email"] ?? ""] + matches(#"href\s*=\s*['"]mailto:([^'"?\s]+)"#,body,group:1,cap:20).map{clean($0.removingPercentEncoding ?? $0)} +
                   matches(#"[A-Za-z0-9._%+\-]{1,64}@[A-Za-z0-9.\-]{1,160}\.[a-z]{2,24}\b"#,visible,cap:20)
        var selected="",score = -1
        for raw in emails {
            let email=businessEmail(raw)
            if email.isEmpty { continue }
            let weight=mailboxScore(email,url)
            if weight>score { selected=email;score=weight }
        }
        let tel=one(#"href\s*=\s*['"]tel:([+0-9.() \-]{7,32})"#,body)
        let fallback=one(#"(?:tel(?:ephone)?|phone|call us|电话)\s*[.:：]?\s*(\+?\d[0-9.() \-]{6,26}\d)"#,visible)
        let phone=tel.isEmpty ? schema["telephone"] ?? fallback:tel
        var row=blanks
        for key in ["city","country","address"] { row[key]=String((schema[key] ?? "").prefix(350)) }
        if row["address"]=="" { row["address"]=String(clean(one(#"<address\b[^>]*>(.{1,512}?)</address\s*>"#,body)).prefix(300)) }
        row["name"]=String(name.prefix(160)); row["email"]=selected
        row["phone"]=(7...16).contains(phone.filter({$0.isNumber}).count) ? phone : ""
        row["summary"]=String(summary.prefix(700)); row["website"]=url.absoluteString
        row["source"]="官网提取"; row["sourceUrl"]=url.absoluteString
        return row
    }
    static func inspect(_ args:[String:Any]) async throws -> [String:Any] {
        guard let url=normalizedURL(args["url"] as? String ?? "") else {
            throw Failure("请输入有效的公开官网域名或 HTTPS 链接，不支持本机地址、IP 或自定义端口。")
        }
        let (link,html)=try await page(url)
        return extract(html,link)
    }

    // Only enter real, publicly linked business pages. Never submit forms, follow
    // query links, run scripts, search for individuals or bypass access controls.
    private static func siteKey(_ url:URL) -> String {
        let host=(url.host ?? "").lowercased()
        return host.hasPrefix("www.") ? String(host.dropFirst(4)):host
    }
    private static func identity(_ url:URL) -> String {
        siteKey(url)+"/"+url.path.trimmingCharacters(in:CharacterSet(charactersIn:"/"))
    }
    private static func association(_ email:String,_ site:URL) -> Bool {
        guard let domain=email.split(separator:"@").last,!domain.isEmpty else {return false}
        let host=siteKey(site)
        return host==domain || host.hasSuffix("."+domain) || domain.hasSuffix("."+host)
    }
    private static func mailboxScore(_ email:String,_ site:URL) -> Int {
        guard let mailbox=email.split(separator:"@").first else {return -1}
        let omitted=["abuse","legal","career","careers","jobs","employment","hr","security","spam","press","media","privacy","gdpr","datenschutz","dpo","webmaster","postmaster","unsubscribe","noreply","do-not-reply","donotreply","test","example","sentry"]
        if omitted.contains(where:{ mailbox==$0 || mailbox.hasPrefix($0+".") || mailbox.hasPrefix($0+"-") }) {return -1}
        let purchasing=["procurement","purchasing","purchase","sourcing","buyer","buying","einkauf","import","imports","compras","achats"]
        let general=["contact","info","office","general","hello","enquiries","enquiry","inquiries","kontakt","sales","export","wholesale","commercial","business","orders"]
        let roleScore=purchasing.contains(String(mailbox)) ? 6 : general.contains(String(mailbox)) ? 4 : 0
        return (association(email,site) ? 10 : 0)+roleScore
    }

    private struct Doc {
        let url:URL
        let fields:Row
        let title:String
        let snippet:String
        let hits:[String]
        let links:[URL]
    }
    private static func fieldValue(_ tag:String,_ key:String) -> String {
        let pat="(?:^|\\s)"+key+#"\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))"#
        guard let re=try? NSRegularExpression(pattern:pat,options:.caseInsensitive),
              let match=re.firstMatch(in:tag,range:NSRange(location:0,length:tag.utf16.count)) else {return ""}
        for i in 1...3 where match.range(at:i).location != NSNotFound {
            return (tag as NSString).substring(with:match.range(at:i))
        }
        return ""
    }
    private static let linkRoles:[String]=[
        #"\b(contact(?:s|ez|ar|o|os|us)?|kontakt(?:e|o)?|nous joindre|inquir(?:y|ies)|get in touch|reach us|contatt[io]|impressum|contatos?|iletişim|iletisim|lien he|hubungi|kontak|контакты|اتصل)\b|联系我们|聯絡|联系方式|お問い合わせ|お問合せ|문의|تماس"#,
        #"\b(about(?:us)?|company|who we are|our story|our business|profile|a propos|qui sommes nous|uber uns|ueber uns|nosotros|empresa|quienes somos|chi siamo|quem somos|hakkimizda|tentang|over ons|о компании|من نحن)\b|关于|關於|公司简介|会社概要|企業情報|회사소개"#,
        #"\b(products?|solutions?|brands?|assortment|collections?|catalog(?:ue)?|our range|categories|business areas|produits?|produkte?|sortiment|productos?|prodotti|produtos?|catalogo|marques|urunler|каталог|продукция)\b|产品|商品|製品|事業内容|제품|منتجات"#
    ]
    private static func pagesToVisit(_ body:String,_ base:URL,_ hasEmail:Bool) -> [URL] {
        for tag in matches(#"<meta\b[^>]{1,2048}>"#,body,cap:80) {
            let name=fieldValue(tag,"name").lowercased()
            if name=="robots" || name=="xunmao" {
                let policy=fieldValue(tag,"content").lowercased().split{ $0=="," || $0.isWhitespace }
                if policy.contains("nofollow") || policy.contains("none") {return []}
            }
        }
        let rolePatterns=linkRoles.compactMap{try? NSRegularExpression(pattern:$0)}
        guard rolePatterns.count==3 else {return []}
        let anchorPattern=#"<a(?:\s+[^>]{1,2100})>(?:.{0,400}?</a\s*>)?"#
        var candidates=[Int:(Int,URL)]()
        var seen=Set([identity(base)])
        for raw in matches(anchorPattern,body,cap:300) {
            guard let end=raw.firstIndex(of:">") else {continue}
            let tag=String(raw[...end])
            let href=fieldValue(tag,"href").trimmingCharacters(in:noSpace)
            guard !href.isEmpty,!href.hasPrefix("#"),!href.contains("?"),!href.contains("\\"),
                  !fieldValue(tag,"rel").lowercased().contains("nofollow"),
                  !tag.lowercased().contains(" download"),
                  let ref=URL(string:href,relativeTo:base)?.absoluteURL,
                  let next=normalizedURL(ref.absoluteString),next.query==nil,
                  siteKey(next)==siteKey(base),!seen.contains(identity(next)) else {continue}
            let path=fold(next.path).replacingOccurrences(of:"[-_/]+",with:" ",options:.regularExpression).trimmingCharacters(in:noSpace)
            let ext=next.pathExtension.lowercased()
            guard (ext.isEmpty || ["html","htm","php","aspx","asp"].contains(ext)), path.count<=110,
                  !path.isEmpty, next.pathComponents.count<=6,
                  path.range(of:#"\b(account|user|login|logout|cart|checkout|order|payment|subscribe|unsubscribe|delete|remove|action|callback|admin|privacy|career|jobs|share|token|wp admin|api|reviews|redirect|search)\b"#,options:.regularExpression)==nil else {continue}
            let label=fold(clean(String(raw[raw.index(after:end)...])))
            let target=path+" "+label
            guard let role=rolePatterns.firstIndex(where:{$0.firstMatch(in:target,range:NSRange(location:0,length:target.utf16.count)) != nil}) else {continue}
            seen.insert(identity(next))
            let score=(rolePatterns[role].firstMatch(in:path,range:NSRange(location:0,length:path.utf16.count)) != nil ? 120:0)-path.count
            if candidates[role]==nil || score>candidates[role]!.0 {candidates[role]=(score,next)}
        }
        return Array((hasEmail ? [1,2,0] : [0,1,2]).compactMap{candidates[$0]?.1}.prefix(2))
    }

    private static func withoutScripts(_ html:String) -> String {
        var body=html
        for tag in ["script","style","svg","noscript","template"] {
            body=body.replacingOccurrences(of:"(?is)<\(tag)\\b[^>]*>.*?</\(tag)\\s*>",with:" ",options:.regularExpression)
        }
        return body.replacingOccurrences(of:"(?s)<!--.*?-->",with:" ",options:.regularExpression)
    }
    private static func excerpt(_ summary:String,_ body:String,_ terms:[String]) -> (String,[String]) {
        var best="",hits=[String](),score=Int.min
        // Exact token boundaries for short English names prevent LED matching "called".
        let searches=terms.map { term -> NSRegularExpression? in
            let word=fold(term)
            guard word.utf8.allSatisfy({$0<128}) else {return nil}
            let value=NSRegularExpression.escapedPattern(for:word)
            let end=word.count>3 && !word.hasSuffix("s") ? "s?" : ""
            return try? NSRegularExpression(pattern:"(?<![a-z0-9])"+value+end+"(?![a-z0-9])")
        }
        func termHits(_ normalized:String) -> [String] {
            let range=NSRange(location:0,length:normalized.utf16.count)
            return terms.indices.compactMap{ i -> String? in
                if let pattern=searches[i] {
                    return pattern.firstMatch(in:normalized,range:range)==nil ? nil : terms[i]
                }
                return normalized.contains(fold(terms[i])) ? terms[i] : nil
            }
        }
        let paragraphs=matches(#"<(?:p|h1|h2|h3|li)\b[^>]{0,800}>(.{1,1800}?)</(?:p|h1|h2|h3|li)\s*>"#,String(body.prefix(300_000)),group:1,cap:150)
        for (i,raw) in ([summary]+paragraphs).enumerated() {
            let text=clean(String(raw.prefix(900)))
            guard text.count>=10,!text.contains("@"),!text.contains("[at]"),!text.contains(" [dot] ") else {continue}
            let lowered=fold(text)
            if ["cookie","javascript","privacy policy","sign in to","subscribe to","all rights reserved","terms and conditions","captcha","enable js","access denied","please wait","just a moment","site can’t be reached","accept all","隐私政策","版权所有"].contains(where:lowered.contains) {continue}
            let found=termHits(lowered)
            let business=["distribut","wholesal","import","sourc","supply","industr","retail","manufacturer","established","founded","provider","stockist","products","we are","经销","批发","供应","生产","贸易"].contains(where:lowered.contains)
            let rank=min(found.count,5)*50+(business ? 12:0)+(i==0 ? 5:0)+(30...330 ~= text.count ? 4:0)
            if rank>score {
                var piece=String(text.prefix(300))
                if let first=found.first, !termHits(fold(piece)).contains(first), let range=text.range(of:first,options:[.caseInsensitive,.diacriticInsensitive]) {
                    let start=text.index(range.lowerBound,offsetBy:-80,limitedBy:text.startIndex) ?? text.startIndex
                    piece=String(text[start...].prefix(300))
                }
                best=piece;score=rank;hits=termHits(fold(piece))
            }
        }
        return (best,hits)
    }
    private static func document(_ url:URL,_ html:String,_ terms:[String],home:Bool) throws -> Doc {
        let body=withoutScripts(html)
        let title=String(clean(matches(#"<title\b[^>]*>(.{1,600}?)</title\s*>"#,body,group:1,cap:1).first ?? "").prefix(160))
        let lower=fold(title)
        if ["access denied","just a moment","attention required","security check","checking your browser","robot check","captcha","request blocked","404 not found","page not found","verify you're human","人机验证","网站已关闭","安全验证"].contains(where:lower.contains){
            throw Failure("官网显示验证或错误页面，请手动打开核对。")
        }
        let fields=extract(html,url,prepared:body)
        let (snippet,hits)=excerpt(fields["summary"] ?? "",body,terms)
        let hasEmail=mailboxScore(fields["email"] ?? "",url)>=10
        let links=home ? pagesToVisit(body,url,hasEmail):[]
        return Doc(url:url,fields:fields,title:title.isEmpty ? (fields["name"] ?? "") : title,snippet:snippet,hits:hits,links:links)
    }

    private static func report(_ docs:[Doc],_ terms:[String],_ reasons:[String]) throws -> [String:Any] {
        guard let first=docs.first else {throw Failure("没有可核实的公开页面。")}
        var warnings=reasons,evidence=[String](),sources=[Row]()
        var result=[String:Any]()
        for key in ["name","website","country","city","address","email","phone","summary","emailUrl","phoneUrl"] {result[key]=""}
        result["name"]=first.fields["name"] ?? ""
        result["website"]=first.url.absoluteString
        var emails=[String](),phones=[String](),bestEmail="",bestEmailUrl="",bestPhone="",bestPhoneUrl=""
        var bestMailRank = -1
        var summary=[String](),hasMatch=false
        for (idx,doc) in docs.enumerated() {
            let link=doc.url.absoluteString
            sources.append(["url":link,"title":doc.title,"snippet":doc.snippet])
            let email=doc.fields["email"] ?? ""
            let rank=mailboxScore(email,doc.url)
            if rank>=0 {
                emails.append(email)
                if rank>bestMailRank {bestMailRank=rank;bestEmail=email;bestEmailUrl=link}
            }
            if let phone=doc.fields["phone"],!phone.isEmpty {
                phones.append(phone.filter{$0.isNumber})
                if bestPhone.isEmpty {bestPhone=phone;bestPhoneUrl=link}
            }
            for key in ["country","city","address"] where (result[key] as? String)?.isEmpty == true {
                result[key]=doc.fields[key] ?? ""
            }
            if !doc.hits.isEmpty {hasMatch=true}
            guard !doc.snippet.isEmpty,!summary.contains(doc.snippet) else {continue}
            summary.append(doc.snippet)
            let termsLabel=doc.hits.isEmpty ? "" : " · 提到 "+doc.hits.prefix(3).joined(separator:"、")
            evidence.append("第\(idx+1)页"+termsLabel+" · "+doc.snippet)
        }
        if !terms.isEmpty && !hasMatch {warnings.append("所读页面摘要未直接匹配目标词，仍需核对业务范围。")}
        if summary.isEmpty {warnings.append("缺少可读业务描述，可能需要在浏览器中查看。")}
        if bestEmail.isEmpty {warnings.append("未找到可用的公开业务邮箱。")}
        else if !association(bestEmail,first.url) {warnings.append("邮箱域名与官网不一致，使用前请核实归属。")}
        if Set(emails).count>1 {warnings.append("多个页面列出了不同邮箱，已优先显示同域及业务部门邮箱。")}
        if Set(phones).count>1 {warnings.append("页面列出了多个电话号码，请核对所属部门。")}
        result["summary"]=String(summary.joined(separator:"\n").prefix(900))
        result["pages"]=sources;result["warnings"]=warnings;result["evidence"]=evidence
        result["email"]=bestEmail;result["phone"]=bestPhone
        result["emailUrl"]=bestEmailUrl;result["phoneUrl"]=bestPhoneUrl
        return result
    }

    // Request timeout alone is not a total deadline for sites that drip-feed data.
    // Stop waiting at the deadline, keeping results from previously completed pages.
    private final class TimedRead: @unchecked Sendable {
        private let lock=NSLock()
        private var waiting:CheckedContinuation<Doc,Error>?
        init(_ c:CheckedContinuation<Doc,Error>) {waiting=c}
        func finish(_ result:Result<Doc,Error>) {
            lock.lock()
            let c=waiting;waiting=nil
            lock.unlock()
            c?.resume(with:result)
        }
    }
    private static func readDocument(_ start:URL,_ terms:[String],_ deadline:Date,home:Bool) async throws -> Doc {
        let seconds=min(home ? 11:7,deadline.timeIntervalSinceNow)
        guard seconds>0.2 else {throw Failure("官网读取超时。")}
        let until=Date().addingTimeInterval(seconds)
        return try await withCheckedThrowingContinuation { c in
            let work=TimedRead(c)
            let pending=Task.detached(priority:.utility) {
                do {
                    let (url,html)=try await page(start,until:until)
                    try Task.checkCancellation()
                    let doc=try document(url,html,terms,home:home)
                    work.finish(.success(doc))
                } catch {work.finish(.failure(error))}
            }
            DispatchQueue.global(qos:.utility).asyncAfter(deadline:.now()+seconds) {
                pending.cancel()
                work.finish(.failure(Failure("官网读取超时。")))
            }
        }
    }
    static func research(_ args:[String:Any]) async throws -> [String:Any] {
        guard let url=normalizedURL(args["url"] as? String ?? "") else {
            throw Failure("请提供有效的公开企业官网，不支持本机地址、IP 或自定义端口。")
        }
        let host=siteKey(url)
        let social=["instagram.com","facebook.com","linkedin.com","tiktok.com","twitter.com","x.com","youtube.com","wa.me","whatsapp.com","vk.com","t.me","linktr.ee","yelp.com","maps.app.goo.gl"]
        if social.contains(where:{host==$0 || host.hasSuffix("."+$0)}) {
            throw Failure("该网址属于社交平台或第三方目录，请改用企业官网。")
        }
        var terms=[String]()
        for term in (args["terms"] as? [String] ?? []).prefix(20) {
            let s=String(term.trimmingCharacters(in:noSpace).prefix(65))
            if s.count>1 && !terms.contains(s) {terms.append(s)}
        }
        let deadline=Date().addingTimeInterval(22)
        let home=try await readDocument(url,terms,deadline,home:true)
        var docs=[home],reasons=[String]()
        for next in home.links.prefix(2) {
            try Task.checkCancellation()
            guard deadline.timeIntervalSinceNow>0.9 else {reasons.append("已达到背调时限，部分页面未读取。");break}
            try await Task.sleep(nanoseconds:450_000_000)
            do {
                let doc=try await readDocument(next,terms,deadline,home:false)
                if !docs.contains(where:{identity($0.url)==identity(doc.url)}) {docs.append(doc)}
            } catch {
                reasons.append("未读取 "+String(next.path.prefix(65))+"。"+error.localizedDescription)
            }
        }
        return try report(docs,terms,reasons)
    }
}
