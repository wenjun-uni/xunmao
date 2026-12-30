import React, { useEffect, useState, useMemo, useRef } from "react";
import {
  Wand2,
  Sparkles,
  Copy,
  Mail,
  Trash2,
  Save,
  PencilLine,
  MessageSquareText,
  ChevronDown,
  Settings2,
  FolderOpen,
  Check,
  BookOpen,
  Send,
  Clock3,
} from "lucide-react";
import { Field, Company, Empty, useApp, Spin } from "./shared";
import { Draft, now, uid, filtered, msg } from "./core";
const init = (id = ""): Draft => ({
  id: uid(),
  leadId: id,
  channel: "邮件",
  language: "English",
  goal: "首次介绍产品",
  tone: "简洁专业",
  extra: "",
  text: "",
  date: now(),
});
export function Composer({ arg }: any) {
  const { db, go, toast, change, copy, link, ai, open } = useApp(),
    [d, set] = useState(() => init()),
    [busy, wait] = useState(false);
  const [q, query] = useState(""),
    [product, specify] = useState(""),
    [error, warn] = useState("");
  const leads = db.leads.filter((l) => !l.blocked),
    l = leads.find((l) => l.id === d.leadId),
    [manual, choose] = useState(false);
  const draftList = db.drafts.filter((x) => x.leadId === d.leadId),
    saved = draftList.find((x) => x.id === d.id);
  const run = useRef(0);
  function reset(id: string) {
    run.current++;
    wait(false);
    set(init(id));
    warn("");
    query("");
    choose(false);
  }
  useEffect(() => {
    if (arg?.id && arg.id !== d.leadId) reset(arg.id);
    else if (arg && !l && leads.length) reset(leads[0].id);
  }, [arg, db.leads]);
  useEffect(() => {
    if (arg?.draftId) {
      const draft = db.drafts.find(
        (x) => x.id === arg.draftId && x.leadId === arg.id,
      );
      if (draft) set(draft);
    }
  }, [arg]);
  useEffect(() => {
    specify(db.profile.product);
  }, [db.profile.product]);
  const options = useMemo(
    () => filtered(leads, q).slice(0, 200),
    [db.leads, q],
  );
  function save(doc = d, quiet = false) {
    if (!doc.text.trim() || !l) return;
    const data = { ...doc, date: now() };
    change((o) =>
      o.leads.some((item) => item.id === doc.leadId && !item.blocked)
        ? { ...o, drafts: [data, ...o.drafts.filter((r) => r.id !== doc.id)] }
        : o,
    );
    if (!quiet) toast("已保存至本地草稿");
  }
  async function generate() {
    if (!l || !product.trim()) return;
    const n = ++run.current;
    wait(true);
    warn("");
    try {
      const text = await ai("draft", {
        ...d,
        lead: l,
        profile: { ...db.profile, product },
      });
      if (n !== run.current) return;
      const doc = { ...d, id: uid(), date: now(), text: text.trim() };
      set(doc);
      save(doc, true);
      toast("已生成并保存草稿");
    } catch (e) {
      if (n === run.current) warn(msg(e));
    } finally {
      if (n === run.current) wait(false);
    }
  }
  function mail() {
    if (!l || !/^[-a-zA-Z0-9._+%]+@[-a-zA-Z0-9.]+\.[a-zA-Z]{2,}$/.test(l.email))
      return toast("请先在客户档案内填写一个有效的收件邮箱", true);
    const match = d.text.match(/^(?:subject|主题)\s*[:：]\s*(.*)\n/i);
    const subject = match?.[1]?.trim() || "",
      body = d.text.slice(match?.[0].length || 0).trim();
    const enc = encodeURIComponent;
    link(
      "mailto:" +
        enc(l.email).replace("%40", "@") +
        "?subject=" +
        enc(subject) +
        "&body=" +
        enc(body),
    );
  }
  if (!leads.length)
    return (
      <div className="panel">
        <Empty
          title="选一位客户，开始写开发信"
          info="请先添加可联系的客户。你可以在这里生成多语言邮件、LinkedIn 和 WhatsApp 消息。"
          icon={Mail}
        >
          <button className="btn primary" onClick={() => open("edit")}>
            新增客户
          </button>
          <button className="btn" onClick={() => go("discover")}>
            发现客户
          </button>
        </Empty>
      </div>
    );
  return (
    <div className="compose">
      <div className="panel block">
        <h3>写信设置</h3>
        <div className="vert">
          <Field
            label="收件客户"
            placeholder="输入公司名、国家或联系人筛选"
            value={q}
            set={query}
            type="search"
          />
          <select
            value={d.leadId}
            aria-label="选择收件客户"
            onChange={(e) => {
              if (e.target.value) reset(e.target.value);
            }}
          >
            {l && !options.some((v) => v.id === l.id) && (
              <option value={l.id}>{l.name}</option>
            )}
            {options.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          {q && (
            <small>
              {options.length
                ? "从上方列表中选择匹配客户"
                : "未找到可联系的匹配客户"}
            </small>
          )}
          <Field
            label="本次产品或服务"
            value={product}
            set={specify}
            placeholder="如 定制包装、汽配、家具"
          />
          <div className="form">
            {[
              ["channel", "沟通渠道", "邮件", "WhatsApp", "LinkedIn"],
              [
                "language",
                "输出语言",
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
              ],
              [
                "goal",
                "沟通目的",
                "首次介绍产品",
                "询问采购需求",
                "邀请查看目录",
                "跟进报价",
                "样品反馈",
                "重新建立联系",
              ],
              ["tone", "语气", "简洁专业", "友好自然", "正式商务", "轻松直接"],
            ].map(([k, t, ...opts]) => (
              <Field
                key={k}
                label={t}
                value={d[k]}
                set={(v) => set({ ...d, [k]: v })}
                options={opts}
                disabled={busy}
              />
            ))}
          </div>
          <Field
            label="补充信息（选填）"
            area
            value={d.extra}
            set={(v) => set({ ...d, extra: v })}
            placeholder="产品特点、已沟通内容，或希望对方回复的问题"
          />
          <button className="link" onClick={() => go("settings")}>
            <Settings2 />
            设置公司资料和签名
          </button>
          <button
            className="btn primary tall"
            disabled={busy || !product.trim() || !l}
            onClick={generate}
          >
            {busy ? <Spin /> : <Sparkles />}
            {busy
              ? "本地 AI 正在写作…"
              : d.text
                ? "重新生成新草稿"
                : "生成开发信"}
          </button>
          {error && <div className="error">{error}</div>}
        </div>
      </div>
      <div>
        <div className="panel block">
          {l && (
            <div className="row">
              <Company lead={l} sub={l.email || "暂无邮箱"} />
              <div className="grow" />
              <button className="link" onClick={() => open("detail", l.id)}>
                客户档案
              </button>
            </div>
          )}
          <textarea
            className="letter"
            aria-label="开发信正文"
            value={d.text}
            disabled={busy}
            placeholder="在左侧填入产品，点击「生成开发信」。也可以在这里直接撰写草稿。邮件的第一行可使用 Subject: 标题。"
            onChange={(e) => set({ ...d, text: e.target.value })}
            onBlur={() => {
              if (d.text.trim() && d.text !== saved?.text) save(d, true);
            }}
          />
          <small>
            请核对产品描述、事实和收件人。打开邮件应用后，由你确认发送。
          </small>
          <div className="row wrap mt">
            <button
              className="btn small"
              onClick={() => set(init(d.leadId))}
              disabled={busy}
            >
              <PencilLine />
              新建
            </button>
            <div className="grow" />
            <button
              className="btn small"
              onClick={() => save()}
              disabled={!d.text.trim() || !l || busy}
            >
              <Save />
              保存
            </button>
            <button
              className="btn small"
              onClick={() => copy(d.text)}
              disabled={!d.text.trim() || !l}
            >
              <Copy />
              复制
            </button>
            {d.channel === "邮件" && (
              <button
                className="btn small primary"
                onClick={mail}
                disabled={!l || !d.text.trim() || busy}
              >
                <Mail />
                打开邮件应用
              </button>
            )}
          </div>
        </div>
        {!!draftList.length && (
          <div className="panel block mt">
            <h3>该客户的历史草稿</h3>
            {draftList.map((x) => (
              <div className="line" key={x.id}>
                <button
                  className="cut grow left"
                  disabled={busy}
                  onClick={() => {
                    set(x);
                    warn("");
                  }}
                >
                  <strong>{x.text.split("\n")[0]}</strong>
                  <small>
                    {[x.date, x.channel, x.language, x.goal].join(" · ")}
                  </small>
                </button>
                <button
                  className="icon danger"
                  title="删除草稿"
                  onClick={() => {
                    if (confirm("删除这封本地草稿？")) {
                      change((o) => ({
                        ...o,
                        drafts: o.drafts.filter((a) => a.id !== x.id),
                      }));
                      if (d.id === x.id) set(init(d.leadId));
                    }
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
