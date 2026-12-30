import { scheduled } from "./pipeline";
import React, { useState, useMemo } from "react";
import {
  Sparkles,
  Search,
  Mail,
  Phone,
  Plus,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Download,
  Star,
  Trash2,
  Pencil,
  Copy,
  ExternalLink,
  Check,
  Globe2,
  UserRound,
  CircleHelp,
  History,
  CheckCircle2,
  StickyNote,
  ArrowRight,
  UsersRound,
  FileUp,
  Undo2,
  ListChecks,
  Bell,
  ShieldBan,
} from "lucide-react";
import {
  call,
  day,
  now,
  fields,
  make,
  Lead,
  score,
  filtered,
  uniqueRows,
  csv,
  saveFile,
  stages,
  msg,
  host,
} from "./core";
import {
  useApp,
  Company,
  Modal,
  Field,
  WebLink,
  Stage,
  Empty,
  Spin,
} from "./shared";
export function Leads({ arg }: any) {
  const { db, open, patch, go, toast, change } = useApp(),
    [filter, set] = useState<Record<string, string>>(
      arg.kind ? { [arg.kind]: arg.value } : {},
    ),
    [q, query] = useState(""),
    [order, sort] = useState("最近添加"),
    [page, jump] = useState(1),
    [select, mark] = useState<string[]>([]);
  const update = (k: string, v: string) => {
    set({ ...filter, [k]: v });
    jump(1);
    mark([]);
  };
  const rows = useMemo(() => {
    const arr = filtered(db.leads, q).filter(
      (l) =>
        ["stage", "country", "source"].every(
          (k) => !filter[k] || l[k] === filter[k],
        ) &&
        (!filter.type ||
          (filter.type === "重点客户"
            ? l.star
            : filter.type === "有邮箱"
              ? l.email
              : filter.type === "勿联系"
                ? l.blocked
                : !l.blocked)),
    );
    if (order === "优先分最高")
      arr.sort(
        (a, b) => score(b, db.profile).value - score(a, db.profile).value,
      );
    if (order === "最近跟进日期")
      arr.sort((a, b) => (a.next || "9999").localeCompare(b.next || "9999"));
    if (order === "公司名称") arr.sort((a, b) => a.name.localeCompare(b.name));
    return arr;
  }, [filter, q, db, order]);
  const count = Math.max(1, Math.ceil(rows.length / 30)),
    n = Math.min(count, page),
    subset = rows.slice((n - 1) * 30, n * 30),
    all = subset.length > 0 && subset.every((l) => select.includes(l.id));
  function bulk(data: Partial<Lead>) {
    change((o) => ({
      ...o,
      leads: o.leads.map((l) =>
        select.includes(l.id) ? { ...l, ...data } : l,
      ),
    }));
    mark([]);
    toast("已更新 " + select.length + " 家客户");
  }
  async function download() {
    try {
      const res = await saveFile(
        "寻贸客户_" + day() + ".csv",
        csv(select.length ? rows.filter((l) => select.includes(l.id)) : rows),
      );
      if (res) toast("客户名单已导出");
    } catch (e) {
      toast(msg(e), true);
    }
  }
  if (!db.leads.length)
    return (
      <div className="panel">
        <Empty
          icon={UsersRound}
          title="建立你的第一个客户档案"
          info="从全球商家搜索开始，或把现有的 Excel、CSV 名单导入本机。"
        >
          <button className="btn primary" onClick={() => go("discover")}>
            去发现客户 <ArrowRight />
          </button>
          <button className="btn" onClick={() => open("import")}>
            <FileUp />
            导入名单
          </button>
        </Empty>
      </div>
    );
  return (
    <div className="panel">
      <div className="paneltop row wrap">
        <h3>
          我的客户 <small>{rows.length}</small>
        </h3>
        <div className="grow" />
        <div className="searchbox inline">
          <Search />
          <input
            value={q}
            onChange={(e) => {
              query(e.target.value);
              jump(1);
              mark([]);
            }}
            placeholder="搜索公司、行业、标签…"
          />
        </div>
        <button
          className="btn small"
          disabled={!rows.length}
          onClick={download}
        >
          <Download />
          {select.length ? "导出所选" : "导出名单"}
        </button>
      </div>
      <div className="bar row wrap">
        {[
          ["stage", "全部阶段", ...stages],
          [
            "country",
            "全部市场",
            ...new Set(db.leads.map((l) => l.country).filter(Boolean)),
          ],
          [
            "source",
            "全部来源",
            ...new Set(db.leads.map((l) => l.source).filter(Boolean)),
          ],
          ["type", "全部客户", "重点客户", "有邮箱", "可联系", "勿联系"],
        ].map(([k, title, ...opt]) => (
          <select
            className="compact"
            value={filter[k] || ""}
            key={k}
            onChange={(e) => update(k, e.target.value)}
          >
            <option value="">{title}</option>
            {opt.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
        <button
          className="link"
          onClick={() => {
            set({});
            query("");
            jump(1);
            mark([]);
          }}
        >
          重置
        </button>
        <div className="grow" />
        <select
          className="compact"
          value={order}
          onChange={(e) => {
            sort(e.target.value);
            jump(1);
          }}
        >
          {["最近添加", "优先分最高", "最近跟进日期", "公司名称"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      {!!select.length && (
        <div className="bulk row">
          <span>已选 {select.length} 家</span>
          <select
            className="compact"
            value=""
            onChange={(e) => {
              if (e.target.value) bulk({ stage: e.target.value });
            }}
          >
            <option value="">批量改阶段</option>
            {stages.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <button className="link" onClick={() => go("auto", { ids: select })}>
            <Sparkles />
            自动背调与跟进
          </button>
          <button className="link" onClick={() => bulk({ star: true })}>
            设为重点
          </button>
          <button className="link" onClick={() => mark([])}>
            取消选择
          </button>
        </div>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  checked={all}
                  onChange={() =>
                    mark(
                      all
                        ? select.filter(
                            (id) => !subset.some((l) => l.id === id),
                          )
                        : [...new Set([...select, ...subset.map((l) => l.id)])],
                    )
                  }
                />
              </th>
              <th>公司 / 市场</th>
              <th>联系人 / 联系方式</th>
              <th>阶段</th>
              <th title="规则评分，鼠标悬停查看明细">优先分</th>
              <th>下次跟进</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {subset.map((l) => {
              const s = score(l, db.profile);
              return (
                <tr
                  className="clickable"
                  key={l.id}
                  onClick={() => open("detail", l.id)}
                >
                  <td onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={select.includes(l.id)}
                      onChange={(e) =>
                        mark(
                          e.target.checked
                            ? [...select, l.id]
                            : select.filter((id) => id !== l.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <Company lead={l} />
                  </td>
                  <td>
                    <div className="cell" title={l.email || l.phone}>
                      {l.contact || "—"}
                      <small>{l.email || l.phone || host(l.website)}</small>
                    </div>
                  </td>
                  <td>
                    <Stage l={l} />
                  </td>
                  <td>
                    <b className="points" title={s.note}>
                      {s.value}
                    </b>
                  </td>
                  <td
                    className={
                      l.next && l.next < day() && !l.blocked ? "red" : ""
                    }
                  >
                    {(!l.blocked && l.next) || "—"}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row tight">
                      <button
                        className={"icon " + (l.star ? "gold" : "")}
                        title="重点客户"
                        onClick={() => patch(l.id, { star: !l.star })}
                      >
                        <Star />
                      </button>
                      <button
                        className="icon"
                        title="写开发信"
                        disabled={l.blocked}
                        onClick={() => go("compose", { id: l.id })}
                      >
                        <Mail />
                      </button>
                      <button
                        className="icon"
                        title="查看档案"
                        onClick={() => open("detail", l.id)}
                      >
                        <ChevronRight />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <Empty title="没有符合条件的客户" info="可以重置筛选条件后再试。" />
      )}
      {count > 1 && (
        <div className="bar row">
          <div className="grow" />
          <button
            className="icon"
            disabled={n === 1}
            onClick={() => jump(n - 1)}
          >
            <ChevronLeft />
          </button>
          {n} / {count}
          <button
            className="icon"
            disabled={n === count}
            onClick={() => jump(n + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </div>
  );
}
export function Edit({ lead, arg }: { lead?: Lead; arg?: Partial<Lead> }) {
  const { db, close, change, open, toast } = useApp(),
    [l, set] = useState(() => lead || make(arg));
  const [original] = useState(l);
  function save() {
    const item = {
      ...l,
      name: l.name.trim(),
      email: l.email.trim(),
      website: l.website.trim(),
      phone: l.phone.trim(),
    };
    if (!item.name) return toast("请填写公司名称", true);
    if (item.website && !host(item.website))
      return toast("请检查官网地址", true);
    const [match] = uniqueRows(
      [item],
      db.leads.filter((x) => x.id !== item.id),
    );
    if (
      match.dup &&
      (!lead ||
        ["name", "email", "website", "city", "country"].some(
          (k) => l[k] !== original[k],
        )) &&
      !confirm(
        "已有相同公司、邮箱或官网的记录。请先确认是否重复，仍要保存独立档案吗？",
      )
    )
      return;
    if (
      item.blocked ||
      (lead &&
        (item.next !== lead.next ||
          item.task !== lead.task ||
          item.stage !== lead.stage))
    )
      delete item.sequence;
    if (item.blocked) {
      item.next = "";
      item.task = "";
    }
    change((o) => ({
      ...o,
      leads: lead
        ? o.leads.map((x) => (x.id === item.id ? item : x))
        : [item, ...o.leads],
    }));
    close();
    toast("客户档案已保存");
    if (!lead) open("detail", item.id);
  }
  return (
    <Modal
      wide
      title={lead ? "编辑客户" : "新增客户"}
      footer={
        <>
          <button className="btn" onClick={close}>
            取消
          </button>
          <button className="btn primary" onClick={save}>
            保存客户
          </button>
        </>
      }
    >
      <div className="form">
        {[
          "name",
          "stage",
          "country",
          "city",
          "industry",
          "website",
          "contact",
          "role",
          "email",
          "phone",
          "address",
          "tags",
          "source",
          "sourceUrl",
          "next",
          "task",
          "notes",
          "summary",
        ].map((k) => (
          <Field
            key={k}
            label={fields[k] + (k === "name" ? " *" : "")}
            value={l[k]}
            set={(v) => set({ ...l, [k]: v })}
            area={["notes", "summary"].includes(k)}
            rows={2}
            span={["notes", "summary"].includes(k)}
            type={k === "next" ? "date" : "text"}
            disabled={l.blocked && ["next", "task"].includes(k)}
            placeholder={
              {
                name: "输入客户的公司名称",
                website: "www.example.com",
                task: "如 询问样品反馈",
                tags: "用逗号分隔",
                next: "选择跟进日期",
              }[k]
            }
            options={k === "stage" ? stages : undefined}
          />
        ))}
        <label className="chk">
          <input
            type="checkbox"
            checked={l.star}
            onChange={() => set({ ...l, star: !l.star })}
          />
          重点客户
        </label>
        <label className="chk">
          <input
            type="checkbox"
            checked={l.blocked}
            onChange={() => set({ ...l, blocked: !l.blocked })}
          />
          勿联系（清除计划并禁用写信）
        </label>
      </div>
    </Modal>
  );
}
export function Detail({ lead: l }: { lead: Lead }) {
  const { db, open, patch, change, close, toast, go, ai, copy } = useApp(),
    [busy, wait] = useState(false);
  const sc = score(l, db.profile),
    [product, specify] = useState(db.profile.product);
  async function analyze() {
    wait(true);
    try {
      const text = await ai("analyze", {
        lead: l,
        profile: { ...db.profile, product },
      });
      patch(l.id, { analysis: text });
      toast("分析已保存至客户档案");
    } catch (e) {
      toast(msg(e), true);
    } finally {
      wait(false);
    }
  }
  function remove() {
    if (
      !confirm(
        "删除「" +
          l.name +
          "」及其任务结果、跟进记录和开发信草稿？历史报价将单独保留。此操作无法撤销。",
      )
    )
      return;
    change((o) => ({
      ...o,
      jobs: o.jobs?.map((j) => ({
        ...j,
        targets: j.targets.filter((t) => t.lead.id !== l.id),
      })),
      quotes: o.quotes?.map((q) =>
        q.leadId === l.id ? { ...q, leadId: "" } : q,
      ),
      leads: o.leads.filter((x) => x.id !== l.id),
      drafts: o.drafts.filter((d) => d.leadId !== l.id),
    }));
    close();
    toast("已删除客户");
  }
  return (
    <Modal
      drawer
      title="客户档案"
      footer={
        <>
          <button className="icon danger" onClick={remove} title="删除客户">
            <Trash2 />
          </button>
          <div className="grow" />
          <button className="btn" onClick={() => open("event", l.id)}>
            <Plus />
            记录跟进
          </button>
          <button
            disabled={l.blocked}
            className="btn primary"
            onClick={() => go("compose", { id: l.id })}
          >
            <Mail />
            写开发信
          </button>
        </>
      }
    >
      <div className="row">
        <Company lead={l} />
        <div className="grow" />
        <button
          className={"icon " + (l.star ? "gold" : "")}
          onClick={() => patch(l.id, { star: !l.star })}
        >
          <Star />
        </button>
        <button className="btn small" onClick={() => open("edit", l.id)}>
          <Pencil />
          编辑
        </button>
      </div>
      <div className="row mt">
        <Stage l={l} />
        <span title={sc.note} className="muted">
          优先分 {sc.value} / 100 ⓘ
        </span>
        <div className="grow" />
        <button className="link" onClick={() => open("inspect", l.id)}>
          <Globe2 />
          官网提取
        </button>
      </div>
      <div className="info">
        {[
          "industry",
          "contact",
          "role",
          "email",
          "phone",
          "website",
          "address",
          "tags",
          "source",
          "sourceUrl",
          "notes",
          "summary",
          "created",
        ]
          .filter((k) => l[k] || ["contact", "email", "phone"].includes(k))
          .map((k) => (
            <div key={k}>
              <small>{fields[k]}</small>
              <span>
                {["website", "sourceUrl"].includes(k) ? (
                  <WebLink url={l[k]} />
                ) : (
                  l[k] || "—"
                )}
                {["email", "phone"].includes(k) && l[k] && (
                  <button
                    className="icon inlinecopy"
                    title="复制"
                    onClick={() => copy(l[k])}
                  >
                    <Copy />
                  </button>
                )}
              </span>
            </div>
          ))}
      </div>
      <div className="row wrap mb">
        <button
          className="btn small"
          disabled={l.blocked}
          onClick={() => go("auto", { ids: [l.id] })}
        >
          <Sparkles />
          自动背调与跟进
        </button>
        <button
          className="btn small"
          disabled={l.blocked}
          onClick={() => go("quote", { id: l.id })}
        >
          处理询盘与报价
        </button>
      </div>
      <div className="analysis">
        <div className="row">
          <Sparkles />
          <h3>AI 客户分析</h3>
          <div className="grow" />
          <button disabled={busy} className="link" onClick={analyze}>
            {busy ? <Spin /> : l.analysis ? "重新分析" : "开始分析"}
          </button>
        </div>
        <input
          aria-label="本次分析的产品"
          className="mt"
          value={product}
          placeholder="本次想卖的产品或服务（可留空）"
          onChange={(e) => specify(e.target.value)}
          disabled={busy}
        />
        <p>
          {l.analysis ||
            "可临时填入一个产品来分析匹配度。留空时，AI 仅依据已有资料给出初步判断。"}
        </p>
        {l.analysis && (
          <small>本地 AI 生成，采购意向与关键信息仍需核实。</small>
        )}
      </div>
      <div className="sectionhead">
        <h3>跟进记录</h3>
        <button className="link" onClick={() => open("event", l.id)}>
          设置计划
        </button>
      </div>
      {l.next && !l.blocked && (
        <div className="notice">
          {l.next}　{l.task || "跟进客户"}
        </div>
      )}
      {l.events.length ? (
        l.events.map((ev, i) => (
          <div className="log" key={i}>
            <small>{ev.date}</small>
            <p>{ev.text}</p>
          </div>
        ))
      ) : (
        <p className="hint">还没有跟进记录</p>
      )}
    </Modal>
  );
}
export function RecordEvent({ lead: l }: { lead: Lead }) {
  const { close, patch, toast } = useApp();
  const [a, set] = useState({
    text: "",
    next: l.next,
    task: l.task,
    stage: l.stage,
  });
  function save() {
    if (!a.next && a.task.trim())
      return toast("请为下一步设置跟进日期，或清空下一步", true);
    const events = a.text.trim()
      ? [{ date: now(), text: a.text.trim() }, ...l.events]
      : l.events;
    patch(l.id, {
      ...(a.next !== l.next ||
      a.task !== l.task ||
      ["已成交", "暂缓"].includes(a.stage)
        ? { sequence: undefined }
        : {}),
      stage: a.stage,
      next: l.blocked ? "" : a.next,
      task: l.blocked ? "" : a.task,
      events,
    });
    close();
    toast("已保存跟进");
  }
  return (
    <Modal
      title="记录跟进"
      footer={
        <>
          <button className="btn" onClick={close}>
            取消
          </button>
          <button className="btn primary" onClick={save}>
            保存跟进
          </button>
        </>
      }
    >
      <Company lead={l} />
      <div className="form mt">
        {["text", "stage", "next", "task"].map((k) => (
          <Field
            span={["text", "task"].includes(k)}
            key={k}
            value={a[k]}
            set={(v) => set({ ...a, [k]: v })}
            label={fields[k] || "本次沟通内容"}
            options={k === "stage" ? stages : undefined}
            type={k === "next" ? "date" : "text"}
            disabled={l.blocked && ["next", "task"].includes(k)}
            area={k === "text"}
            placeholder={k === "text" ? "例如 客户希望先看英文产品目录" : ""}
          />
        ))}
      </div>
      {!l.blocked && (
        <div className="row mt">
          {[1, 3, 7].map((n) => (
            <button
              className="btn small"
              key={n}
              onClick={() => set({ ...a, next: day(n) })}
            >
              {n} 天后
            </button>
          ))}
          <button
            className="link"
            onClick={() => set({ ...a, next: "", task: "" })}
          >
            清除计划
          </button>
        </div>
      )}
    </Modal>
  );
}
export function Follow() {
  const { db, open, patch, toast, go } = useApp(),
    [type, set] = useState("待跟进");
  const all = db.leads
    .filter((l) => !l.blocked && l.next)
    .sort((a, b) => a.next.localeCompare(b.next));
  const groups = {
    待跟进: all,
    已逾期: all.filter((l) => l.next < day()),
    今天: all.filter((l) => l.next === day()),
    未来: all.filter((l) => l.next > day()),
  };
  const done = (l: Lead) => {
    if (l.sequence && l.sequence.steps[l.sequence.index]) {
      if (
        !confirm(
          "确认已实际完成这一步？系统只会记录完成时间，若有下一步将自动排期。",
        )
      )
        return;
      const data = scheduled(l, l.sequence.index);
      patch(l.id, data);
      toast(data.next ? "下次跟进已安排在 " + data.next : "此跟进方案已完成");
      return;
    }
    patch(l.id, {
      next: "",
      task: "",
      events: [
        { date: now(), text: "已完成 · " + (l.task || "跟进客户") },
        ...l.events,
      ],
    });
    toast("跟进已完成，已写入客户档案");
  };
  return (
    <div className="panel">
      <div className="bar row wrap">
        {Object.keys(groups).map((k) => (
          <button
            key={k}
            className={"tab " + (type === k ? "on" : "")}
            onClick={() => set(k)}
          >
            {k} {groups[k].length}
          </button>
        ))}
        <div className="grow" />
        <small>今天　{day()}</small>
      </div>
      {!groups[type].length ? (
        <Empty
          icon={CalendarCheck2}
          title="暂无对应计划"
          info="打开客户档案，点击「记录跟进」就能安排下一次联系。"
        >
          <button className="btn" onClick={() => go("leads")}>
            前往客户库
          </button>
        </Empty>
      ) : (
        groups[type].map((l: Lead) => (
          <div className="followline" key={l.id}>
            <button className="icon" title="标为完成" onClick={() => done(l)}>
              <CheckCircle2 />
            </button>
            <button onClick={() => open("detail", l.id)}>
              <Company lead={l} />
            </button>
            <div className="cell">
              {l.task || "跟进客户"}
              <small className={l.next < day() ? "red" : ""}>
                {l.next} {l.next < day() ? "已逾期" : ""}
              </small>
            </div>
            <Stage l={l} />
            <button className="btn small" onClick={() => open("event", l.id)}>
              记录跟进
            </button>
            <button
              className="icon"
              title={l.sequence ? "查看对应草稿" : "写开发信"}
              onClick={() =>
                go("compose", {
                  id: l.id,
                  draftId: l.sequence?.drafts[Math.min(1, l.sequence.index)],
                })
              }
            >
              <Mail />
            </button>
          </div>
        ))
      )}
    </div>
  );
}
