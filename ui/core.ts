import type { Job, Sequence } from "./pipeline";
import type { Quote } from "./quote";
import { readSheet } from "read-excel-file/universal-single-thread";
export const stages = [
  "新线索",
  "已触达",
  "有意向",
  "已报价",
  "已成交",
  "暂缓",
];
export const colors = [
  "#386bff",
  "#0d9db4",
  "#8a5de0",
  "#dc8a22",
  "#06a476",
  "#8a96ac",
];
export const categories = {
  all: "全部行业",
  wholesale: "批发商与贸易公司",
  industrial: "工厂与仓储",
  construction: "建筑与装修",
  hardware: "五金与建材",
  furniture: "家具与家居",
  electronics: "电子与电器",
  auto: "汽车与配件",
  apparel: "服装与鞋包",
  grocery: "超市与食品",
  hospitality: "酒店与餐饮",
  health: "医疗与药房",
  beauty: "美妆与个护",
  sports: "运动与户外",
  office: "企业与办事处",
};
export const fields = {
  name: "公司名称",
  country: "国家/地区",
  city: "城市",
  industry: "行业",
  website: "官网",
  contact: "联系人",
  role: "职位",
  email: "邮箱",
  phone: "电话",
  address: "地址",
  source: "来源",
  sourceUrl: "来源链接",
  stage: "客户阶段",
  next: "跟进日期",
  task: "下一步",
  tags: "标签",
  notes: "备注",
  summary: "官网摘要",
  analysis: "AI 分析",
  created: "创建日期",
};
export const blank = Object.fromEntries(
  Object.keys(fields).map((k) => [k, ""]),
) as Record<keyof typeof fields, string>;
export type Lead = typeof blank & {
  id: string;
  events: { date: string; text: string }[];
  blocked: boolean;
  star: boolean;
  sequence?: Sequence;
};
export type Draft = {
  id: string;
  leadId: string;
  channel: string;
  language: string;
  goal: string;
  tone: string;
  extra: string;
  text: string;
  date: string;
};
export type Query = { city: string; category: string; keyword: string };
export const baseProfile = {
  company: "",
  product: "",
  advantages: "",
  sender: "",
  signature: "",
  buyer: "",
  market: "",
  model: "",
};
export type Profile = typeof baseProfile;
export type DB = {
  jobs?: Job[];
  quotes?: Quote[];
  version: number;
  profile: Profile;
  leads: Lead[];
  drafts: Draft[];
  history: Query[];
  last: string;
};
export const empty = (): DB => ({
  version: 1,
  profile: { ...baseProfile },
  leads: [],
  drafts: [],
  history: [],
  last: "discover",
});
export const uid = () => crypto.randomUUID();
export function day(n = 0) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function isDate(s: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    !isNaN(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
  );
}
export const now = () => day() + " " + new Date().toTimeString().slice(0, 5);
export const make = (p: Partial<Lead> = {}): Lead => ({
  ...blank,
  id: uid(),
  stage: stages[0],
  events: [],
  star: false,
  blocked: false,
  source: "手动录入",
  created: day(),
  ...p,
});
export const msg = (e: any) => String(e?.message || e);
export function address(u: string) {
  return /^(https?):\/\//i.test(u.trim()) ? u.trim() : "https://" + u.trim();
}
export function host(u: string) {
  try {
    return new URL(address(u)).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}
export function score(l: Lead, p: Profile) {
  const extra = [
      ...new Set(
        [p.market, p.buyer, p.product]
          .join(",")
          .toLowerCase()
          .split(/[,，、;；\n\s/]+/)
          .filter((w) => w.length > 1),
      ),
    ],
    data = [l.name, l.country, l.industry, l.city, l.tags, l.notes, l.summary]
      .join(" ")
      .toLowerCase();
  const hits = extra.filter((k) => data.includes(k));
  const items: [string, number][] = [
    ["联系邮箱", l.email ? 20 : 0],
    ["联系电话", l.phone ? 10 : 0],
    ["企业官网", l.website ? 10 : 0],
    ["已知联系人", l.contact ? 10 : 0],
    ["业务进展", [0, 5, 20, 25, 30, 0][stages.indexOf(l.stage)] || 0],
    [
      "画像关键词" + (hits.length ? " · " + hits.slice(0, 3).join("、") : ""),
      Math.min(20, hits.length * 10),
    ],
  ];
  return {
    value: l.blocked ? 0 : items.reduce((r, i) => r + i[1], 0),
    note: l.blocked
      ? "已标记为勿联系"
      : items.map((i) => i[0] + " +" + i[1]).join("\n"),
  };
}
// Shared hosting and social directory domains identify the platform, not a buyer.
function websiteKey(raw: string) {
  const domain = host(raw);
  if (!domain) return "";
  if (
    !/(^|\.)(facebook\.com|fb\.com|linkedin\.com|instagram\.com|youtube\.com|twitter\.com|x\.com|tiktok\.com|pinterest\.com|linktr\.ee|wa\.me|whatsapp\.com|etsy\.com|alibaba\.com|amazon\.com|google\.com|maps\.app\.goo\.gl|goo\.gl|yelp\.com|wordpress\.com|wixsite\.com)$/i.test(
      domain,
    )
  )
    return domain;
  const u = new URL(address(raw));
  const path = u.pathname.replace(/\/+$/, "");
  return path || u.search ? domain + path + u.search : "";
}
function entityKey(raw: string) {
  if (!raw) return "";
  try {
    const u = new URL(address(raw)),
      domain = u.hostname.toLowerCase().replace(/^www\./, "");
    if (domain === "explore.overturemaps.org") {
      const feature = u.searchParams.get("feature") || "";
      if (/^places\.place\.[\da-f-]{36}$/i.test(feature))
        return "overture:" + feature.toLowerCase();
    }
    if (domain === "wikidata.org" && /^\/wiki\/Q\d+\/?$/i.test(u.pathname))
      return "wikidata:" + u.pathname.split("/")[2].toUpperCase();
    if (
      domain === "openstreetmap.org" &&
      /^\/(?:node|way|relation)\/\d+\/?$/.test(u.pathname)
    )
      return "osm:" + u.pathname.replace(/\/$/, "");
  } catch {}
  return "";
}
export function identities(l: Lead) {
  const k = (s: string) =>
    s
      .normalize("NFKC")
      .toLowerCase()
      .trim()
      .replace(/\s+/g, "")
      .replace(/^(?:n\/?a|none|null|unknown|无|未知|暂无|[-—]+)$/, "");
  const email = k(l.email),
    website = k(l.website) && websiteKey(l.website),
    name = k(l.name),
    entity = entityKey(l.sourceUrl);
  return [
    email && "e:" + email,
    website && "w:" + website,
    name && "n:" + name + "|" + k(l.country) + "|" + k(l.city),
    entity && "s:" + entity,
  ].filter(Boolean);
}
export function uniqueRows(rows: Lead[], saved: Lead[]) {
  const seen = new Set<string>(),
    blocked = new Set<string>();
  for (const lead of saved)
    for (const key of identities(lead)) {
      seen.add(key);
      if (lead.blocked) blocked.add(key);
    }
  // Collect explicit opt-outs first, so a later duplicate can suppress the
  // first new row without mutating saved leads or changing duplicate flags.
  const keys = rows.map(identities);
  rows.forEach((l, i) => {
    if (l.blocked) keys[i].forEach((key) => blocked.add(key));
  });
  return rows.map((l, i) => {
    const dup = keys[i].some((k) => seen.has(k));
    if (!dup) keys[i].forEach((k) => seen.add(k));
    return {
      ...l,
      blocked: l.blocked || keys[i].some((k) => blocked.has(k)),
      dup,
    };
  });
}
export const filtered = (leads: Lead[], q: string) => {
  const key = q.toLowerCase().trim();
  return key
    ? leads.filter((l) =>
        [
          l.name,
          l.contact,
          l.email,
          l.phone,
          l.industry,
          l.city,
          l.country,
          l.website,
          l.tags,
          l.notes,
          l.source,
        ]
          .join(" ")
          .toLowerCase()
          .includes(key),
      )
    : leads;
};
let serial = 0;
const callbacks = new Map<
  number,
  { resolve: (r: any) => void; reject: (e: Error) => void }
>();
(window as any).__nativeReply = (id: number, result: any, error?: string) => {
  const entry = callbacks.get(id);
  callbacks.delete(id);
  if (entry) error ? entry.reject(new Error(error)) : entry.resolve(result);
};
export function call<T = any>(
  method: string,
  args: Record<string, any> = {},
): Promise<T> {
  return new Promise((resolve, reject) => {
    const handler = (window as any).webkit?.messageHandlers?.host;
    if (!handler) return reject(new Error("请在「寻贸」桌面应用中打开"));
    const id = ++serial;
    callbacks.set(id, { resolve, reject });
    try {
      handler.postMessage({ id, method, args });
    } catch (e) {
      callbacks.delete(id);
      reject(e);
    }
  });
}
export function encode(s: string) {
  const bytes = new TextEncoder().encode(s);
  let data = "";
  for (let i = 0; i < bytes.length; i += 8192)
    data += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(data);
}
export function decode(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
export function saveFile(name: string, s: string) {
  return call<boolean>("export", { name, base64: encode(s) });
}
export function csv(leads: Lead[], template = false) {
  const rows = [
    [...Object.values(fields), "勿联系", "重点客户", "跟进记录"],
    ...leads.map((l) => [
      ...Object.keys(fields).map((k) => String(l[k] ?? "")),
      l.blocked ? "是" : "否",
      l.star ? "是" : "否",
      l.events.map((ev) => ev.date + " " + ev.text).join("\n"),
    ]),
  ];
  return (
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map(
            (s) =>
              '"' +
              (/^[\s]*[=+@\-]/.test(s) ? "'" : "") +
              s.replace(/"/g, '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n")
  );
}
export function parseText(s: string) {
  s = s.replace(/^\uFEFF/, "").replace(/^[\r\n]+/, "");
  const separator = /^sep=([,;\t])(?:\r\n|\n|\r)/i.exec(s);
  if (separator) s = s.slice(separator[0].length);
  const rows: string[][] = [];
  let row: string[] = [],
    part = "",
    quoted = false;
  const line = s.split(/[\r\n]/, 1)[0].replace(/"[^"]*"/g, "");
  const delim =
    separator?.[1] ||
    (line.includes("\t")
      ? "\t"
      : line.includes(";") && !line.includes(",")
        ? ";"
        : ",");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' && (quoted || !part)) {
      if (quoted && s[i + 1] === '"') {
        part += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === delim || c === "\n" || c === "\r")) {
      row.push(part.trim());
      part = "";
      if (c !== delim) {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (c === "\r" && s[i + 1] === "\n") i++;
      }
    } else part += c;
  }
  if (quoted) throw new Error("引号未闭合，请检查表格格式");
  row.push(part.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
export async function readTable(file: { name: string; base64: string }) {
  const bytes = decode(file.base64);
  if (/\.xlsx$/i.test(file.name)) {
    const rows = await readSheet(new Blob([bytes]));
    return rows
      .map((r) =>
        r.map((c) =>
          c instanceof Date
            ? c.toISOString().slice(0, 10)
            : String(c ?? "").trim(),
        ),
      )
      .filter((r) => r.some(Boolean));
  }
  const utf16 =
    bytes[0] === 255 && bytes[1] === 254
      ? "utf-16le"
      : bytes[0] === 254 && bytes[1] === 255
        ? "utf-16be"
        : "";
  if (utf16) return parseText(new TextDecoder(utf16).decode(bytes));
  let s: string;
  try {
    s = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    s = new TextDecoder("gb18030").decode(bytes);
  }
  return parseText(s);
}
const synonyms = {
  name: "公司|客户名称|客户|名称|企业名称|company|companyname|organization|businessname",
  contact: "姓名|采购人|联系人姓名|contactname|person|fullname",
  country: "国家|地区|region|country/region",
  website: "网址|网站|域名|url|domain|web|websiteurl",
  email: "电子邮件|电子邮箱|mail|emailaddress|联系邮箱",
  phone:
    "电话号码|手机号|手机|联系电话|whatsapp|mobile|telephone|tel|phonenumber|mobilephone|whatsappnumber",
  role: "title|jobtitle|职务",
  notes: "备注信息|note|description",
  stage: "阶段|status",
  next: "下次跟进|下次跟进日期|下次跟进时间|跟进时间|followup|followupdate|nextfollowup|nextfollowupdate",
  created: "创建时间|createddate|createdat",
  tags: "tag",
  star: "重点客户",
  blocked:
    "勿联系|请勿联系|拒绝联系|退订|已退订|拒收|禁止联系|donotcontact|donotemail|dnc|optout|optedout|unsubscribed|unsubscribe|emailoptout",
  events: "跟进记录",
};
export function matchHeaders(heads: string[]) {
  const clean = (s: string) => s.trim().toLowerCase().replace(/[ _-]/g, "");
  return heads.map(
    (h) =>
      Object.keys({ ...fields, ...synonyms }).find((k) =>
        [k, fields[k], ...(synonyms[k] || "").split("|")]
          .filter(Boolean)
          .map(clean)
          .includes(clean(h)),
      ) || "",
  );
}
function tableDate(input: string) {
  const parts = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:[ T].*)?$/.exec(
    input,
  );
  if (!parts) return "";
  const date =
    parts[1] +
    "-" +
    parts[2].padStart(2, "0") +
    "-" +
    parts[3].padStart(2, "0");
  return isDate(date) ? date : "";
}
function tableEvents(input: string): Lead["events"] {
  const events: Lead["events"] = [];
  for (const line of input.split(/\r?\n/)) {
    const match = /^(\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2}(?::\d{2})?)?) (.*)$/.exec(
      line,
    );
    if (match && isDate(match[1].slice(0, 10)))
      events.push({ date: match[1], text: match[2] });
    else if (events.length) events[events.length - 1].text += "\n" + line;
    else events.push({ date: now(), text: line });
  }
  return events;
}
const optOut =
  /^(?:已?退订|(?:请)?勿联系|拒收|拒绝联系|禁止联系|blocked|unsubscribed|opt(?:ed)?[ _-]?out|do[ _-]?not[ _-]?(?:contact|email)|dnc)$/i;
export function rowLead(row: string[], mapping: string[]) {
  const p = make({ source: "名单导入" }),
    seen = new Set<string>(),
    extra: string[] = [];
  mapping.forEach((key, i) => {
    const s = row[i]?.trim().replace(/^'(?=[+\-=@])/, "");
    if (!key || !s) return;
    if (key === "blocked" || key === "star") {
      const truthy = /^(?:是|有|yes|y|true|1|✓|✔|√)$/i.test(s);
      if (key === "blocked") p.blocked ||= truthy || optOut.test(s);
      else p.star ||= truthy;
      return;
    }
    if (key === "events") {
      p.events.push(...tableEvents(s));
      return;
    }
    if (!Object.hasOwn(fields, key)) return;
    const k = key as keyof typeof fields;
    if (k === "stage" && optOut.test(s)) p.blocked = true;
    const value =
      k === "created" || k === "next"
        ? tableDate(s)
        : k === "stage" && !stages.includes(s)
          ? ""
          : s;
    if (!value) {
      extra.push(fields[k] + "（原值） " + s);
      return;
    }
    if (seen.has(k)) {
      if (value !== p[k])
        extra.push(k === "notes" ? value : "其他" + fields[k] + " " + value);
      return;
    }
    p[k] = value;
    seen.add(k);
  });
  p.notes = [p.notes, ...extra].filter(Boolean).join("\n");
  if (!p.name)
    p.name = (p.website && websiteKey(p.website)) || p.contact || p.email;
  return p;
}
export function validateDB(o: any): DB {
  const valid =
    typeof o === "object" &&
    o !== null &&
    o.version === 1 &&
    ["leads", "drafts", "history"].every((k) => Array.isArray(o[k])) &&
    o.profile &&
    typeof o.profile === "object" &&
    Object.keys(baseProfile).every((k) => typeof o.profile[k] === "string") &&
    o.leads.every(
      (l) =>
        l &&
        typeof l.id === "string" &&
        l.id &&
        Object.keys(blank).every((k) => typeof l[k] === "string") &&
        l.name &&
        stages.includes(l.stage) &&
        typeof l.blocked === "boolean" &&
        typeof l.star === "boolean" &&
        Array.isArray(l.events) &&
        l.events.every(
          (e) => e && typeof e.text === "string" && typeof e.date === "string",
        ),
    ) &&
    o.history.every(
      (q) =>
        q &&
        typeof q.city === "string" &&
        Object.hasOwn(categories, q.category) &&
        typeof q.keyword === "string",
    ) &&
    o.drafts.every(
      (d) =>
        d &&
        [
          "id",
          "leadId",
          "channel",
          "language",
          "goal",
          "tone",
          "extra",
          "text",
          "date",
        ].every((k) => typeof d[k] === "string"),
    ) &&
    new Set(o.leads.map((l) => l.id)).size === o.leads.length;
  if (!valid || !validateExtras(o))
    throw new Error("文件结构不完整或版本不兼容，请使用寻贸导出的 JSON 备份");
  return o;
}
function validateExtras(db: any) {
  const arr = (x: any) => Array.isArray(x);
  const str = (x: any, ...keys: string[]) =>
    x && keys.every((k) => typeof x[k] === "string");
  const texts = (x: any) =>
    arr(x) && x.every((s: any) => typeof s === "string");
  const steps = (x: any) =>
    arr(x) &&
    x.every(
      (i: any) =>
        i &&
        Number.isInteger(i.day) &&
        i.day >= 0 &&
        i.day <= 3650 &&
        str(i, "action"),
    );
  const validTarget = (t: any) =>
    t &&
    t.lead &&
    str(t.lead, ...Object.keys(blank), "id") &&
    arr(t.lead.events) &&
    t.lead.events.every((e) => str(e, "date", "text")) &&
    t.rank &&
    Number.isFinite(t.rank.score) &&
    texts(t.rank.reasons) &&
    texts(t.rank.risks) &&
    str(t.rank, "recommend") &&
    (!t.plan ||
      (str(
        t.plan,
        "summary",
        "subject",
        "body",
        "angle",
        "question",
        "followup",
      ) &&
        steps(t.plan.steps))) &&
    (!t.report ||
      (texts(t.report.warnings) &&
        texts(t.report.evidence) &&
        arr(t.report.pages) &&
        t.report.pages.every((p) => str(p, "url", "title", "snippet"))));
  if (
    db.leads.some(
      (l: any) =>
        l.sequence &&
        (!steps(l.sequence.steps) ||
          !texts(l.sequence.drafts) ||
          !Number.isInteger(l.sequence.index) ||
          typeof l.sequence.start !== "string" ||
          (l.sequence.start && !isDate(l.sequence.start))),
    )
  )
    return false;
  if (
    db.jobs != null &&
    (!arr(db.jobs) ||
      !db.jobs.every(
        (j: any) =>
          str(j, "id", "created", "status") &&
          str(
            j.spec,
            "market",
            "product",
            "buyer",
            "language",
            "keywords",
            "extra",
            "category",
          ) &&
          texts(j.markets) &&
          Number.isInteger(j.spec.limit) &&
          j.spec.limit > 0 &&
          j.spec.limit <= 20 &&
          j.markets.length <= 12 &&
          (!j.localIds || texts(j.localIds)) &&
          (!j.queries || (texts(j.queries.terms) && texts(j.queries.roles))) &&
          arr(j.targets) &&
          j.targets.every(validTarget) &&
          arr(j.scans) &&
          j.scans.every(
            (s) =>
              str(s, "request", "city") &&
              texts(s.warnings) &&
              (!s.areaNames || texts(s.areaNames)),
          ),
      ))
  )
    return false;
  return (
    db.quotes == null ||
    (arr(db.quotes) &&
      db.quotes.every(
        (q: any) =>
          str(
            q,
            ..."id number date company seller buyer product quantity unit price cost expenses target specs currency terms delivery payment validity notes inquiry leadId status reply questions".split(
              " ",
            ),
          ) && ["草稿", "已报价", "已成交"].includes(q.status),
      ))
  );
}
