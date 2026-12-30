import React, { useState, useRef, useMemo } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Search,
  Check,
  X,
  MapPin,
  Globe2,
  BriefcaseBusiness,
  Building2,
  Mail,
  Phone,
  Link2,
  ListFilter,
  History,
  FileSpreadsheet,
  Sparkles,
  ChevronRight,
  Link,
  Plus,
  RotateCcw,
  Copy,
  CheckCircle2,
  Wand2,
  Radar,
  ChevronDown,
  CircleHelp,
  Inbox,
} from "lucide-react";
import { useApp, Modal, Field, Empty, Company, WebLink, Spin } from "./shared";
import {
  call,
  msg,
  make,
  uniqueRows,
  Lead,
  Query,
  categories,
  host,
  address,
  fields,
} from "./core";
const cities = [
  ["迪拜", "阿联酋", "🇦🇪", "Dubai, AE", "dubai"],
  ["汉堡", "德国", "🇩🇪", "Hamburg, DE", "hamburg"],
  ["洛杉矶", "美国", "🇺🇸", "Los Angeles, US", "la"],
  ["悉尼", "澳大利亚", "🇦🇺", "Sydney, AU", "sydney"],
];
export function Discover() {
  const { db, change, toast, open, go, link } = useApp();
  const [q, set] = useState<Query>({ city: "", category: "all", keyword: "" }),
    [active, setActive] = useState<Query | null>(null);
  const [loading, wait] = useState(false),
    [error, warn] = useState(""),
    [rows, results] = useState<Lead[]>([]);
  const [selected, select] = useState<string[]>([]),
    [filter, by] = useState(""),
    [history, show] = useState(false);
  const task = useRef(0),
    input = useRef<HTMLInputElement>(null);
  function reset() {
    task.current++;
    wait(false);
    setActive(null);
    select([]);
    results([]);
    by("");
    warn("");
  }
  async function search(query: Query) {
    const current = {
      ...query,
      city: query.city.trim(),
      keyword: query.keyword.trim(),
    };
    if (!current.city) {
      toast("先输入想开发的城市，例如 Dubai", true);
      input.current?.focus();
      return;
    }
    reset();
    const n = task.current;
    show(false);
    set(current);
    wait(true);
    setActive(current);
    try {
      const data = await call<Partial<Lead>[]>("search", {
        ...current,
        limit: 60,
      });
      if (n !== task.current) return;
      results(data.map((info) => make(info)).filter((l) => l.name));
      change((o) => ({
        ...o,
        history: [
          current,
          ...o.history.filter(
            (k) =>
              k.city !== current.city ||
              k.category !== current.category ||
              k.keyword !== current.keyword,
          ),
        ].slice(0, 20),
      }));
    } catch (e) {
      if (n === task.current) warn(msg(e));
    } finally {
      if (n === task.current) wait(false);
    }
  }
  const enriched = useMemo(() => uniqueRows(rows, db.leads), [rows, db.leads]);
  const visible = enriched.filter((r) => !filter || r[filter]),
    possible = visible.filter((r) => !r.dup);
  const all =
    possible.length > 0 && possible.every((r) => selected.includes(r.id));
  function add(ids: string[]) {
    const list = rows.filter(
      (l) => ids.includes(l.id) && possible.some((p) => p.id === l.id),
    );
    if (!list.length) return;
    change((o) => ({ ...o, leads: [...list, ...o.leads] }));
    toast("已加入客户库 · " + list.length + " 家");
    select((s) => s.filter((i) => !ids.includes(i)));
  }
  const tools: any[] = [
    ["inspect", Globe2, "官网提取", "从企业官网提取联系方式", "#2565ed"],
    ["keywords", Sparkles, "AI 搜索词", "生成多组海外买家搜索词", "#8052dd"],
    ["import", FileSpreadsheet, "批量导入", "Excel、CSV 或粘贴名单", "#089a80"],
  ];
  return (
    <>
      <section className="hero">
        <div className="art" />
        <h1>发现全球买家</h1>
        <p>按城市和行业搜索公开商家，找到适合你的潜在客户。</p>
        <form
          className="finderbar"
          onSubmit={(e) => {
            e.preventDefault();
            search(q);
          }}
        >
          <label>
            <MapPin />
            <input
              ref={input}
              value={q.city}
              onChange={(e) => set({ ...q, city: e.target.value })}
              placeholder="输入目标城市，如伦敦"
              aria-label="目标城市"
              maxLength={100}
            />
          </label>
          <label>
            <BriefcaseBusiness />
            <select
              value={q.category}
              aria-label="选择行业"
              onChange={(e) => set({ ...q, category: e.target.value })}
            >
              {Object.entries(categories).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
            <ChevronDown className="chev" />
          </label>
          <label>
            <Search />
            <input
              value={q.keyword}
              onChange={(e) => set({ ...q, keyword: e.target.value })}
              placeholder="商家关键词（选填）"
              aria-label="商家名称"
              maxLength={80}
            />
          </label>
          <button className="btn primary" disabled={loading}>
            {loading ? <Spin /> : <Search />}
            {loading ? "搜索中" : "搜索客户"}
          </button>
        </form>
        <div className="suggest">
          <span>快捷搜索</span>
          {[
            ["伦敦", "furniture"],
            ["迪拜", "hardware"],
            ["多伦多", "auto"],
          ].map(([city, category]) => (
            <button
              key={city}
              onClick={() => search({ city, category, keyword: "" })}
            >
              {city} · {categories[category]}
            </button>
          ))}
          <div className="grow" />
          <button className="history" onClick={() => show(!history)}>
            <History />
            搜索记录
          </button>
        </div>
      </section>
      {history && (
        <div className="panel historybox">
          <div className="row">
            <h3>最近搜索</h3>
            <div className="grow" />
            {db.history.length > 0 && (
              <button
                className="link"
                onClick={() => change((o) => ({ ...o, history: [] }))}
              >
                清空记录
              </button>
            )}
            <button className="icon" onClick={() => show(false)}>
              <X />
            </button>
          </div>
          <div className="row wrap">
            {db.history.length ? (
              db.history.map((a, i) => (
                <button className="btn small" key={i} onClick={() => search(a)}>
                  {[a.city, categories[a.category], a.keyword]
                    .filter(Boolean)
                    .join(" · ")}
                </button>
              ))
            ) : (
              <small>搜索完成后会在此保留最近 20 次条件。</small>
            )}
          </div>
        </div>
      )}
      {active ? (
        <section className="panel results">
          <div className="paneltop row wrap">
            <h3>
              {active.city} · {categories[active.category]}
            </h3>
            {active.keyword && <small>{active.keyword}</small>}
            <span className="muted">
              {!loading && !error && visible.length + " 家"}
            </span>
            <div className="grow" />
            {!loading && !!rows.length && (
              <>
                <select
                  className="compact"
                  value={filter}
                  onChange={(e) => {
                    by(e.target.value);
                    select([]);
                  }}
                >
                  <option value="">全部结果</option>
                  <option value="website">有官网</option>
                  <option value="email">有邮箱</option>
                  <option value="phone">有电话</option>
                </select>
                <button
                  className="btn primary small"
                  disabled={!selected.length}
                  onClick={() => add(selected)}
                >
                  加入客户库
                  {selected.length ? " (" + selected.length + ")" : ""}
                </button>
              </>
            )}
            <button className="icon" title="关闭结果" onClick={reset}>
              <X />
            </button>
          </div>
          {loading ? (
            <div className="empty">
              <Spin />
              <h3>正在查询 {active.city} 的公开商家</h3>
              <p>首次加载城市数据可能需要几十秒。你可以切换到其他页面。</p>
              <button className="link" onClick={reset}>
                停止等待
              </button>
            </div>
          ) : !visible.length ? (
            <Empty
              icon={Radar}
              title={error ? "查询未完成" : "没有找到匹配的企业"}
              info={error || "尝试切换到全部行业、改用当地名称或清除关键词。"}
            >
              <button className="btn" onClick={() => search(active)}>
                重新搜索
              </button>
              <button className="btn" onClick={() => open("keywords")}>
                试用 AI 搜索词
              </button>
            </Empty>
          ) : (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        checked={all}
                        disabled={!possible.length}
                        onChange={() =>
                          select(all ? [] : possible.map((r) => r.id))
                        }
                      />
                    </th>
                    <th>公司 / 地区</th>
                    <th>行业与来源</th>
                    <th>公开联系方式</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <input
                          type="checkbox"
                          disabled={l.dup}
                          checked={selected.includes(l.id)}
                          onChange={(e) =>
                            select(
                              e.target.checked
                                ? [...selected, l.id]
                                : selected.filter((i) => i !== l.id),
                            )
                          }
                        />
                      </td>
                      <td>
                        <Company lead={l} />
                        <WebLink url={l.website} />
                      </td>
                      <td>
                        <div className="cell">{l.industry || "—"}</div>
                        <small>
                          {l.sourceUrl ? (
                            <WebLink text={l.source} url={l.sourceUrl} />
                          ) : (
                            l.source
                          )}
                        </small>
                      </td>
                      <td>
                        <div className="cell contact">
                          {l.email && <div title={l.email}>{l.email}</div>}
                          {l.phone && <small>{l.phone}</small>}
                          {!l.email && !l.phone && "—"}
                        </div>
                      </td>
                      <td>
                        {l.dup ? (
                          <span className="muted">已收录或重复</span>
                        ) : (
                          <div className="row">
                            <button
                              className="link"
                              onClick={() => add([l.id])}
                            >
                              加入
                            </button>
                            <button
                              className="link"
                              onClick={() => open("edit", undefined, l)}
                            >
                              查看
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="attribution">
            仅覆盖城市周边部分公开商家，行业和联系方式请核实。{" "}
            <button
              onClick={() => link("https://docs.overturemaps.org/attribution/")}
            >
              © Overture Maps Foundation
            </button>{" "}
            ·{" "}
            <button onClick={() => link("https://www.geonames.org/")}>
              GeoNames
            </button>{" "}
            · <button onClick={() => open("help")}>数据说明</button>
          </div>
        </section>
      ) : null}
      <div className="sectionhead">
        <h2>获客工具</h2>
      </div>
      <div className="tools">
        {tools.map(([id, Icon, title, sub, color]) => (
          <button key={id} className="panel tool" onClick={() => open(id)}>
            <i className="toolicon" style={{ color, background: color + "10" }}>
              <Icon />
            </i>
            <div>
              <h3>{title}</h3>
              <small>{sub}</small>
            </div>
            <ChevronRight />
          </button>
        ))}
      </div>
      {!active && (
        <>
          <div className="sectionhead">
            <h2>探索市场</h2>
            <span className="muted">点击城市，按当前行业搜索</span>
          </div>
          <div className="cities">
            {cities.map(([city, country, flag, eng, key]) => (
              <button
                className="panel city"
                key={city}
                onClick={() => search({ ...q, city: eng })}
              >
                <div className="row">
                  <div>
                    <h3>{city}</h3>
                    <small>
                      {flag}　{country}
                    </small>
                  </div>
                  <div className="grow" />
                  <ArrowUpRight />
                </div>
                <img src={"./art/" + key + ".svg"} />
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
export function Inspect({ lead, arg }: { lead?: Lead; arg?: any }) {
  const { open, toast, patch, close } = useApp(),
    [url, set] = useState(lead?.website || arg?.website || ""),
    [info, result] = useState<Partial<Lead> | null>(null),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  async function inspect() {
    if (!host(url)) return warn("请输入完整的企业网站地址");
    wait(true);
    warn("");
    result(null);
    try {
      const data = await call("inspect", { url: address(url) });
      result(data);
    } catch (e) {
      warn(msg(e));
    } finally {
      wait(false);
    }
  }
  function apply() {
    if (!info) return;
    if (lead) {
      const data: Partial<Lead> = {};
      for (const k of [
        "website",
        "email",
        "phone",
        "summary",
        "address",
        "city",
        "country",
      ])
        if (info[k] && !lead[k]) data[k] = info[k];
      if (!Object.keys(data).length) {
        toast("未发现可补充的空白字段，可以复制内容后手动编辑");
        return;
      }
      patch(lead.id, data);
      close();
      toast("已补全 " + Object.keys(data).length + " 项资料");
    } else {
      close();
      open("edit", undefined, make({ ...info, name: info.name || host(url) }));
    }
  }
  return (
    <Modal
      title="官网提取"
      footer={
        <>
          <button className="btn" onClick={close}>
            取消
          </button>
          <button
            className="btn primary"
            disabled={!info || busy}
            onClick={apply}
          >
            {lead ? "补全空白字段" : "核对并创建客户"}
          </button>
        </>
      }
    >
      <p className="hint">
        联网读取你指定的公开网页。网站可能未公布邮箱或需要运行脚本，可尝试输入其
        Contact 页面。
      </p>
      <div className="row">
        <input
          className="grow"
          autoFocus
          placeholder="https://www.example.com"
          value={url}
          onChange={(e) => {
            set(e.target.value);
            result(null);
          }}
          disabled={busy}
          onKeyDown={(e) => {
            if (e.key === "Enter") inspect();
          }}
        />
        <button
          disabled={busy || !url.trim()}
          className="btn primary"
          onClick={inspect}
        >
          {busy ? <Spin /> : <Globe2 />}提取
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {info && (
        <div className="info">
          {["name", "website", "email", "phone", "address", "summary"].map(
            (k) => (
              <div key={k}>
                <small>{fields[k]}</small>
                <span>{info[k] || "未提取到"}</span>
              </div>
            ),
          )}
        </div>
      )}
    </Modal>
  );
}
export function Keywords() {
  const { ai, toast, db, copy, link } = useApp(),
    [data, set] = useState({ ...db.profile }),
    [busy, wait] = useState(false),
    [lines, results] = useState<string[]>([]),
    [engine, choose] = useState("Google");
  async function generate() {
    wait(true);
    try {
      const text = await ai("keywords", { profile: data });
      results(
        text
          .split("\n")
          .map((s) => s.replace(/^[#\s\d.、)\-*]+/, "").trim())
          .filter(Boolean)
          .slice(0, 8),
      );
    } catch (e) {
      toast(msg(e), true);
    } finally {
      wait(false);
    }
  }
  function search(s: string) {
    const query = encodeURIComponent(s);
    link(
      engine === "Google Maps"
        ? "https://www.google.com/maps/search/" + query
        : engine === "LinkedIn"
          ? "https://www.linkedin.com/search/results/companies/?keywords=" +
            query
          : engine === "Bing"
            ? "https://www.bing.com/search?q=" + query
            : "https://www.google.com/search?q=" + query,
    );
  }
  return (
    <Modal title="AI 搜索词">
      <p className="hint">
        本机 AI
        把产品和买家画像转成英文搜索词。点击搜索时，关键词会交给所选网站。
      </p>
      <div className="form">
        {[
          ["product", "产品或品类", "如 LED 灯具"],
          ["market", "国家或地区", "如 德国"],
          ["buyer", "目标客户类型", "如 经销商、工程采购商"],
        ].map(([k, l, p], i) => (
          <Field
            key={k}
            label={l}
            value={data[k]}
            span={i === 2}
            set={(v) => set({ ...data, [k]: v })}
            placeholder={p}
          />
        ))}
      </div>
      <div className="row mt">
        <select
          className="compact"
          value={engine}
          onChange={(e) => choose(e.target.value)}
        >
          {["Google", "Google Maps", "LinkedIn", "Bing"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <div className="grow" />
        <button
          className="btn primary"
          disabled={busy || !data.product.trim()}
          onClick={generate}
        >
          {busy ? <Spin /> : <Sparkles />}
          {busy ? "正在生成" : "生成搜索词"}
        </button>
      </div>
      {lines.map((s, i) => (
        <div key={i} className="line">
          <span className="grow">{s}</span>
          <button className="icon" title="复制" onClick={() => copy(s)}>
            <Copy />
          </button>
          <button className="link" onClick={() => search(s)}>
            搜索 <ArrowUpRight />
          </button>
        </div>
      ))}
    </Modal>
  );
}
