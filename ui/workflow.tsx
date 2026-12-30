import React, { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  ArrowLeft,
  FlaskConical,
  MapPin,
  Package,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Globe2,
  FileSearch,
  ScanSearch,
  Send,
  ClipboardCheck,
  BookOpenCheck,
  Trash2,
  Plus,
  Sparkles,
  Copy,
  Check,
  Clock3,
  UsersRound,
  Play,
  Pause,
  Star,
  FileText,
  Filter,
  Mail,
  CalendarDays,
  ArrowUpRight,
  ListFilter,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  Info,
  Search,
  LoaderCircle,
  Zap,
  Settings2,
  MessageSquareText,
  ShieldCheck,
} from "lucide-react";
import { useApp, Company, Field, Spin, WebLink, Modal, Empty } from "./shared";
import { categories, day, saveFile, csv, host, msg, DB, Lead } from "./core";
import {
  Job,
  Spec,
  Target,
  newJob,
  places,
  allJobs,
  runPipeline,
  promote,
  stopped,
  unlisted,
} from "./pipeline";
const stages = ["扩展关键词", "搜索与筛选", "官网背调", "生成方案", "待你审核"];
const languages = [
  "English",
  "Español",
  "Deutsch",
  "Français",
  "Português",
  "Italiano",
  "Русский",
  "العربية",
  "日本語",
  "한국어",
  "简体中文",
];
function defaults(db: DB): Spec {
  return {
    product: db.profile.product,
    buyer: db.profile.buyer,
    market: db.profile.market,
    category: "all",
    language: "English",
    wide: false,
    limit: 3,
    local: false,
    keywords: "",
    extra: "",
  };
}
export function Workflow({ arg }: any) {
  const { db, change, toast, go, open, current, models } = useApp();
  const [spec, set] = useState(() => defaults(db)),
    [more, show] = useState(false),
    [working, work] = useState(""),
    [id, pick] = useState(""),
    [ids, restrict] = useState<string[] | undefined>();
  const all = allJobs(db),
    job = all.find((x) => x.id === id);
  const token = useRef(0);
  useEffect(
    () => () => {
      token.current++;
    },
    [],
  );
  const market = places(spec.market);
  function patch(v: Partial<Spec>) {
    set((s) => ({ ...s, ...v }));
  }
  useEffect(() => {
    if (arg?.ids) {
      restrict(arg.ids);
      pick("");
      patch({ local: true });
    }
    if (arg?.job) pick(arg.job);
  }, [arg]);
  useEffect(() => {
    if (!spec.product && db.profile.product)
      patch({ product: db.profile.product });
  }, [db.profile.product]);
  function run(j: Job) {
    if (working) return toast("请先暂停当前任务，再开始下一项");
    const n = ++token.current;
    pick(j.id);
    work(j.id);
    document.querySelector("main")?.scrollTo(0, 0);
    const valid = () =>
      n === token.current &&
      allJobs(current()).some((item) => item.id === j.id);
    const write = (next: Job) =>
      change((o) => ({
        ...o,
        jobs: [
          {
            ...next,
            targets: next.targets.filter(
              (t) =>
                !t.fromCRM ||
                o.leads.some((l) => l.id === t.lead.id && !l.blocked),
            ),
          },
          ...allJobs(o).filter((r) => r.id !== next.id),
        ],
      }));
    write(j);
    runPipeline(j, current, valid, write).finally(() => {
      if (token.current === n) {
        work("");
        const latest = allJobs(current()).find((t) => t.id === j.id);
        toast(latest?.status || "已停止");
      }
    });
  }
  function pause() {
    token.current++;
    work("");
    change((o) => ({
      ...o,
      jobs: allJobs(o).map((j) =>
        j.id === working ? { ...j, status: "任务已暂停" } : j,
      ),
    }));
  }
  function remove(j: Job) {
    if (
      j.id === working ||
      !confirm("删除这个任务和候选结果？已收录的客户、草稿和跟进记录仍会保留。")
    )
      return;
    change((o) => ({
      ...o,
      jobs: allJobs(o).filter((item) => item.id !== j.id),
    }));
    if (j.id === id) pick("");
  }
  function start() {
    const data = {
      ...spec,
      product: spec.product.trim(),
      buyer: spec.buyer.trim(),
      market: spec.market.trim(),
    };
    if (!data.product) return toast("填写一个产品或服务即可开始", true);
    if (!data.local && (!market.length || market.length > 12))
      return toast("请输入目标市场，一次可处理 1 至 12 个城市", true);
    const j = newJob(data, current(), ids);
    if (spec.local && !j.localIds?.length)
      return toast("暂无可处理的客户，先导入名单或选择公开搜索。", true);
    run(j);
  }
  const existing = all.find((x) => x.id === working);
  if (job)
    return (
      <JobView
        key={job.id}
        job={job}
        busy={working === job.id}
        onBack={() => pick("")}
        onPause={pause}
        onRun={() => run(job)}
        onCopy={() => {
          set(job.spec);
          restrict(job.localIds);
          pick("");
          show(true);
        }}
      />
    );
  const urgent = db.leads.filter(
    (l) => !l.blocked && l.next && l.next <= day(),
  );
  return (
    <div className="wf">
      <div className="hero wh">
        <div className="art" />
        <h1>自动获客工作台</h1>
        <p>输入产品和目标市场，获取有依据的客户名单、开发信和跟进计划。</p>
      </div>
      <div className="panel launch">
        <div className="row formTitle">
          <h2>新建任务</h2>
          {!spec.product && !spec.market && !spec.local && (
            <button
              className="link sampleFill"
              onClick={() => {
                patch({
                  product: "furniture",
                  market: "伦敦",
                  buyer: "批发商、进口商",
                  wide: true,
                  limit: 1,
                });
                show(true);
              }}
            >
              试填家具示例
            </button>
          )}
          <div className="grow" />
          <div className="switch">
            {["全球商家搜索", "从客户库筛选"].map((v, i) => (
              <button
                className={spec.local === !!i ? "sel" : ""}
                key={i}
                onClick={() => {
                  patch({ local: !!i });
                  restrict(undefined);
                }}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        <div className="inputline">
          <Field
            label="产品或服务"
            value={spec.product}
            set={(product) => patch({ product })}
            placeholder="如 办公家具"
            maxLength={180}
          />
          {!spec.local ? (
            <Field
              label="目标市场"
              value={spec.market}
              set={(market) => patch({ market })}
              placeholder="如 德国、英国、迪拜"
              maxLength={250}
            />
          ) : (
            <div>
              <span className="muted">筛选范围</span>
              <div className="row localPick">
                {ids?.length
                  ? "已选 " + ids.length + " 家"
                  : "未成交、未暂缓的客户"}
                <div className="grow" />
                <button className="link" onClick={() => go("leads")}>
                  选择
                </button>
              </div>
            </div>
          )}
          <Field
            label="目标买家类型"
            value={spec.buyer}
            set={(buyer) => patch({ buyer })}
            placeholder="如 批发商、经销商"
            maxLength={160}
          />
        </div>
        {!spec.local && (
          <div className="presets row wrap">
            {market.length ? (
              <>
                <span className="muted">将查询 {market.length} 个城市</span>
                <span title={market.join(" · ")}>
                  {market.slice(0, 6).join("　")}
                  {market.length > 6 ? " 等" : ""}
                </span>
              </>
            ) : (
              <>
                <span>快速选市场</span>
                {[
                  ["欧美", "英国、德国、美国"],
                  ["中东", "阿联酋、沙特阿拉伯、卡塔尔"],
                  ["东南亚", "新加坡、泰国、越南"],
                  ["拉美", "墨西哥、巴西、智利"],
                  ["非洲", "南非、肯尼亚、尼日利亚"],
                ].map(([title, v]) => (
                  <button key={title} onClick={() => patch({ market: v })}>
                    {title}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
        {more && (
          <div className="form more">
            {!spec.local && (
              <>
                <Field
                  label="行业限制"
                  value={spec.category}
                  options={Object.entries(categories)}
                  set={(category) => patch({ category })}
                />
                <Field
                  label="搜索范围"
                  value={spec.wide ? "1" : "0"}
                  set={(v) => patch({ wide: v === "1" })}
                  options={[
                    [0, "快速 · 中心区域"],
                    [1, "扩展 · 中心及周边抽样"],
                  ]}
                />
              </>
            )}
            <Field
              label="邮件语言"
              options={languages}
              value={spec.language}
              set={(language) => patch({ language })}
            />
            <Field
              label="自定义检索词（替代自动扩展）"
              value={spec.keywords}
              set={(keywords) => patch({ keywords })}
              placeholder="用逗号分隔，建议包含英语或当地语言"
            />
            <Field
              label="本次卖点、目标或要求"
              span
              value={spec.extra}
              set={(extra) => patch({ extra })}
              placeholder="只填写真实可提供的服务，例如可小批量打样"
              maxLength={400}
            />
          </div>
        )}
        <div className="row controls wrap">
          <button className="advanced" onClick={() => show(!more)}>
            <Settings2 />
            高级选项{more ? <ChevronUp /> : <ChevronDown />}
          </button>
          <div className="grow" />
          <label className="row">
            <span>重点处理</span>
            <select
              className="compact"
              value={spec.limit}
              onChange={(e) => patch({ limit: Number(e.target.value) })}
            >
              {[1, 3, 5, 10, 20].map((n) => (
                <option key={n} value={n}>
                  前 {n} 家
                </option>
              ))}
            </select>
          </label>
          {existing ? (
            <button className="btn primary" onClick={() => pick(existing.id)}>
              <Spin />
              返回进行中的任务
            </button>
          ) : (
            <button className="btn primary" onClick={start}>
              <Sparkles />
              开始自动获客
            </button>
          )}
        </div>
        <div className="safe">
          <ShieldCheck />{" "}
          {models.length ? "本机 AI 处理" : "本机 AI 未连接，使用规则和模板"} ·
          联网查询公开资料及官网 · 草稿需你确认后发送
        </div>
      </div>
      <div className="quicklane">
        <button
          className="panel tool"
          onClick={() => go("quote", { new: true })}
        >
          <i className="toolicon">
            <MessageSquareText />
          </i>
          <div>
            <h3>已有询盘？直接报价</h3>
            <small>提取需求，核算毛利，准备回复</small>
          </div>
          <ArrowUpRight />
        </button>
        <button className="panel tool" onClick={() => go("follow")}>
          <i className="toolicon">
            <CalendarDays />
          </i>
          <div>
            <h3>今天待跟进　{urgent.length}</h3>
            <small>
              {urgent.length
                ? "查看到期计划和待审核草稿"
                : "收录方案后生成首个待办"}
            </small>
          </div>
          <ChevronRight />
        </button>
      </div>
      <div className="sectionhead">
        <h2>任务记录</h2>
        <small>按最近处理时间排列</small>
      </div>
      <div className="panel historyJobs">
        {!all.length ? (
          <div className="row quiet">
            <Clock3 />
            完成首次任务后，筛选结果和跟进方案会保存在这里。
            <div className="grow" />
            <button className="link" onClick={() => open("help")}>
              使用指南
            </button>
          </div>
        ) : (
          all.map((j) => (
            <div className="row jobLine" key={j.id}>
              <button className="row grow left" onClick={() => pick(j.id)}>
                <span className="jobIcon">
                  {j.spec.local ? <UsersRound /> : <Globe2 />}
                </span>
                <div className="grow cut">
                  <strong>
                    {j.spec.product} · {j.spec.local ? "客户库" : j.spec.market}
                  </strong>
                  <small>
                    {j.created}　{j.targets.length} 家候选 ·{" "}
                    {j.targets.filter((t) => t.plan).length} 份方案
                  </small>
                </div>
                <span className="muted">
                  {j.id === working
                    ? "运行中"
                    : j.stage === 4
                      ? j.status
                      : "可继续"}
                </span>
                <ChevronRight />
              </button>
              <button
                className="icon danger"
                disabled={j.id === working}
                onClick={() => remove(j)}
                title="删除任务"
              >
                <Trash2 />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
function JobView({ job: j, busy, onBack, onPause, onRun, onCopy }: any) {
  const { db, change, toast, go, open, link } = useApp();
  const [mode, filter] = useState("重点"),
    [q, query] = useState(""),
    [audit, toggle] = useState(false);
  const job = j as Job,
    planned = job.targets.filter((t) => t.plan),
    shortlist = job.targets.filter((t) => t.chosen);
  const selectable = (t: Target) =>
    !!t.plan &&
    !t.linked &&
    !stopped(t, db) &&
    (t.fromCRM ? db.leads.some((l) => l.id === t.lead.id) : unlisted(t, db));
  const actionable = planned.filter(selectable);
  const current =
    mode === "重点" && shortlist.length
      ? shortlist
      : mode === "有邮箱"
        ? job.targets.filter((t) => t.lead.email)
        : job.targets;
  const list = current.filter((t) =>
    [
      t.lead.name,
      t.lead.country,
      t.lead.city,
      t.lead.website,
      t.lead.email,
      t.lead.industry,
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  const issue = job.scans.some((s) => s.error),
    failedSites = job.targets.filter((t) => !!t.issue).length;
  function put() {
    if (
      !confirm(
        "将 " +
          actionable.length +
          " 家的方案存入客户库，保存草稿并安排跟进。已有的跟进计划会保留，不发送消息。",
      )
    )
      return;
    change((d) =>
      promote(
        d,
        j.id,
        actionable.map((t) => t.lead.id),
      ),
    );
    toast("已收录 " + actionable.length + " 份方案和草稿");
  }
  async function download() {
    try {
      if (
        await saveFile(
          "寻贸候选_" + day() + ".csv",
          csv(
            list
              .filter((t) => !stopped(t, db))
              .map((t) => ({
                ...t.lead,
                analysis: [
                  t.plan?.summary,
                  t.plan?.angle,
                  t.rank.reasons.join("、"),
                  t.rank.risks.join("、"),
                ]
                  .filter(Boolean)
                  .join("\n"),
              })),
          ),
        )
      )
        toast("已导出可联系的候选名单");
    } catch (e) {
      toast(msg(e), true);
    }
  }
  return (
    <div className="wf">
      <div className="row jobHeading">
        <button className="icon" title="返回工作台" onClick={onBack}>
          <ArrowLeft />
        </button>
        <h2>
          {j.spec.product} · {j.spec.local ? "客户库" : j.spec.market}
        </h2>
        <div className="grow" />
        {busy ? (
          <button className="btn" onClick={onPause}>
            <Pause />
            暂停任务
          </button>
        ) : (
          <>
            {j.stage !== 4 && (
              <button className="btn primary" onClick={onRun}>
                <Play />
                继续任务
              </button>
            )}
            <button className="btn" onClick={onCopy}>
              <Copy />
              复用条件
            </button>
          </>
        )}
      </div>
      <div className="panel progressPanel">
        <div className="flow">
          {stages.map((name, i) => (
            <div
              className={
                i < j.stage || j.stage === 4
                  ? "done"
                  : j.stage === i
                    ? "here"
                    : ""
              }
              key={name}
            >
              <i>
                {i < j.stage || j.stage === 4 ? (
                  <Check />
                ) : busy && j.stage === i ? (
                  <Spin />
                ) : (
                  i + 1
                )}
              </i>
              <span>{name}</span>
            </div>
          ))}
        </div>
        <div className="row statusLine">
          <span>{!busy && j.stage !== 4 ? "已暂停 · 可继续" : j.status}</span>
          <div className="grow" />
          <button className="link" onClick={() => toggle(!audit)}>
            查看检索范围与来源 {audit ? <ChevronUp /> : <ChevronDown />}
          </button>
        </div>
        {j.error && <p className="error">{j.error}</p>}
        {j.queries?.fallback && (
          <small>关键词来自本地规则，若结果较少可手动补充英文产品词。</small>
        )}
        {issue && !audit && (
          <p className="error">
            有 {j.scans.filter((s) => s.error).length}{" "}
            个查询未完成。请展开上方来源查看原因。
          </p>
        )}
        {!!failedSites && (
          <small>
            {failedSites} 家未能完成官网核对，可在「全部」中查看原因。
            {job.targets.filter((t) => t.report || t.issue).length >
            job.spec.limit
              ? "已检查备选企业。"
              : ""}
          </small>
        )}
        {audit && (
          <div className="audit">
            <p>产品词　{j.queries?.terms.join("、") || "准备中"}</p>
            <p>偏好渠道　{j.queries?.roles.join("、") || "不限"}</p>
            {job.scans.map((s) => (
              <div key={s.request}>
                <strong>
                  {s.request} ·{" "}
                  {s.error
                    ? "查询失败"
                    : s.scanned +
                      " 家待筛 / " +
                      s.count +
                      " 家入选" +
                      (s.areas ? " / " + s.areas + " 个区域" : "")}
                </strong>
                {s.areaNames?.length ? (
                  <small>{s.areaNames.join("、")}</small>
                ) : null}
                {s.warnings.map((m, i) => (
                  <small key={i}>{m}</small>
                ))}
              </div>
            ))}
            <small>
              系统仅对城市局部区域抽样，采购意向需核实。
              <button className="link" onClick={() => open("help")}>
                数据说明
              </button>
            </small>
          </div>
        )}
        <div className="summaryNums">
          {[
            ["已筛查记录", job.scans.reduce((n, s) => n + s.scanned, 0)],
            ["匹配后去重", j.duplicates],
            ["候选企业", j.targets.length],
            [
              "读取官网",
              job.targets.filter((t) => t.report?.pages.length).length,
            ],
            ["跟进方案", planned.length],
          ].map(([label, n]) => (
            <div key={label}>
              <small>{label}</small>
              <b>{n}</b>
            </div>
          ))}
        </div>
      </div>
      {!!j.targets.length ? (
        <div className="panel candidates">
          <div className="row wrap bar">
            <div className="switch">
              {["重点", "全部", "有邮箱"].map((k) => (
                <button
                  key={k}
                  className={mode === k ? "sel" : ""}
                  onClick={() => filter(k)}
                >
                  {k}
                </button>
              ))}
            </div>
            <input
              className="slimfind"
              type="search"
              aria-label="筛选候选企业"
              placeholder="搜索企业或地区…"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
            <div className="grow" />
            <button
              className="btn small"
              disabled={!list.length}
              onClick={download}
            >
              导出
            </button>
            <button
              className="btn small primary"
              disabled={busy || j.stage !== 4 || !actionable.length}
              onClick={put}
            >
              收录方案与草稿 {actionable.length || ""}
            </button>
          </div>
          {list.map((t) => (
            <button
              className="candidate"
              key={t.lead.id}
              onClick={() => open("target", t.lead.id, j.id)}
            >
              <Company lead={t.lead} />
              <div className="detailLine">
                <span>
                  {t.plan?.angle || t.rank.recommend || t.lead.industry}
                </span>
                <small>
                  {[
                    t.lead.email || t.lead.phone || "待查联系方式",
                    t.issue
                      ? "官网未核实"
                      : t.report?.pages.length
                        ? "已查 " + t.report.pages.length + " 页"
                        : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              <div title="规则优先分，并非下单概率">
                <b>{t.rank.score}</b>
                <small>优先分</small>
              </div>
              <div className="state">
                {stopped(t, db)
                  ? "勿联系"
                  : t.linked
                    ? "已收录"
                    : t.plan
                      ? t.plan.fallback
                        ? "模板方案"
                        : "查看方案"
                      : t.chosen
                        ? "处理中"
                        : "查看资料"}
              </div>
              <ChevronRight />
            </button>
          ))}
          {!list.length && (
            <p className="quiet">没有匹配记录，可切换到全部或更改关键词。</p>
          )}
        </div>
      ) : (
        !busy && (
          <div className="panel mt">
            <Empty
              icon={ScanSearch}
              title="没有新的候选企业"
              info="展开来源查看具体情况。可复用条件，改用英语产品词、扩大地区，或从客户库筛选。"
            >
              <button className="btn primary" onClick={onCopy}>
                调整条件
              </button>
            </Empty>
          </div>
        )
      )}
    </div>
  );
}
export function TargetView({ id, jobId }: any) {
  const { db, go, open, change, copy, toast, close } = useApp();
  const job = allJobs(db).find((j) => j.id === jobId),
    t = job?.targets.find((v) => v.lead.id === id);
  if (!job || !t) return <Modal title="任务记录">任务已移除</Modal>;
  const { lead: l, rank: r, plan: p, report: h } = t,
    blocked = stopped(t, db);
  const saved = db.leads.find((x) => x.id === l.id),
    available = t.fromCRM ? !!saved : unlisted(t, db);
  function apply() {
    change((d) => promote(d, jobId, [id]));
    toast("已保存客户、方案和草稿");
  }
  const existing = !!saved && !!t.linked;
  const isActive = job.stage !== 4;
  return (
    <Modal
      drawer
      title="客户开发方案"
      footer={
        blocked ? (
          <span className="red">已标记勿联系</span>
        ) : existing ? (
          <>
            <button className="btn" onClick={() => open("detail", id)}>
              客户档案
            </button>
            <button
              className="btn primary"
              onClick={() =>
                go("compose", {
                  id,
                  draftId:
                    saved?.sequence?.drafts[0] ||
                    db.drafts.find((d) => d.leadId === id)?.id,
                })
              }
            >
              <Mail />
              查看草稿
            </button>
          </>
        ) : p ? (
          <button
            className="btn primary"
            disabled={!available || isActive || !!t.linked}
            onClick={apply}
          >
            {isActive
              ? "待任务完成后收录"
              : available
                ? "保存方案、草稿与跟进"
                : "已存在或已删除"}
          </button>
        ) : saved ? (
          <button className="btn" onClick={() => open("detail", id)}>
            查看档案
          </button>
        ) : (
          <button
            className="btn"
            disabled={!available}
            onClick={() => open("edit", undefined, l)}
          >
            单独建档
          </button>
        )
      }
    >
      <div className="row">
        <Company lead={l} />
        <div className="grow" />
        <b className="points">{r.score} 分</b>
      </div>
      <div className="info">
        {[
          ["联系邮箱", l.email],
          ["电话", l.phone],
          ["业务类别", l.evidence || l.notes || l.industry],
          ["来源区域", l.area || l.address || l.source],
          ["官网", l.website],
          ["原始记录", l.sourceUrl],
        ].map(
          ([k, v]) =>
            v && (
              <div key={k}>
                <small>{k}</small>
                <span>
                  {k === "官网" || k === "原始记录" ? <WebLink url={v} /> : v}
                </span>
              </div>
            ),
        )}
      </div>
      <div className="analysis">
        <h3>为什么入选</h3>
        <p>{r.reasons.join(" · ") || r.recommend}</p>
        <small>分数为本次筛选优先级，不代表会下单。</small>
      </div>
      <div className="vetting">
        {[
          ...new Set(
            [t.issue, ...r.risks, ...(h?.warnings || [])].filter(Boolean),
          ),
        ].map((s) => (
          <p key={s}>{s}</p>
        ))}
      </div>
      {h && (
        <div className="evidence">
          <h3>官网证据</h3>
          {h.pages.map((pg, i) => (
            <div key={i}>
              <WebLink text={pg.title || "页面 " + (i + 1)} url={pg.url} />
              <small>{pg.snippet}</small>
            </div>
          ))}
          {h.email && l.email !== h.email && <p>官网另见　{h.email}</p>}
          {h.emailUrl && <WebLink text="核查官网公开邮箱" url={h.emailUrl} />}
        </div>
      )}
      {p && !blocked && (
        <div className="plan">
          <h3>{p.fallback ? "规则与模板方案" : "本地 AI 方案"}</h3>
          <p>{p.summary}</p>
          <strong>建议切入点</strong>
          <p>{p.angle}</p>
          <strong>先确认这个问题</strong>
          <p>{p.question}</p>
          {p.steps.map((s, i) => (
            <div key={i} className="planStep">
              <b>{s.day === 0 ? "当天" : "+" + s.day + " 天"}</b>
              {s.action}
            </div>
          ))}
          {[
            ["首封开发信", "Subject: " + p.subject + "\n\n" + p.body],
            ["跟进信", p.followup],
          ].map(([label, txt]) => (
            <div className="planLetter" key={label}>
              <div className="row">
                <strong>{label}</strong>
                <div className="grow" />
                <button className="link" onClick={() => copy(txt)}>
                  <Copy />
                  复制
                </button>
              </div>
              <p>{txt}</p>
            </div>
          ))}
          <small>发送前请核对收件人、事实和业务条款。</small>
        </div>
      )}
    </Modal>
  );
}
