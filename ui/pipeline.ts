import {
  call,
  day,
  now,
  msg,
  DB,
  Lead,
  Profile,
  uid,
  make,
  identities,
  uniqueRows,
  host,
} from "./core";
import {
  expandQuery,
  assess,
  buildPlan,
  type StrategyInput,
  type StrategyLead,
  type Research,
  type Assessment,
  type Plan,
  type Chat,
} from "./strategy";
import { regions } from "./regions";
export type Spec = {
  product: string;
  market: string;
  buyer: string;
  language: string;
  category: string;
  extra: string;
  wide: boolean;
  limit: number;
  local: boolean;
  keywords: string;
};
export type Target = {
  lead: StrategyLead;
  rank: Assessment;
  report?: Research;
  issue?: string;
  plan?: Plan;
  chosen?: boolean;
  linked?: string;
  fromCRM?: boolean;
};
type Scan = {
  city: string;
  country: string;
  request: string;
  scanned: number;
  areas: number;
  areaNames?: string[];
  warnings: string[];
  count: number;
  error?: boolean;
};
export type Job = {
  id: string;
  created: string;
  spec: Spec;
  markets: string[];
  queries?: { terms: string[]; roles: string[]; fallback: boolean };
  scans: Scan[];
  targets: Target[];
  status: string;
  error?: string;
  duplicates: number;
  localIds?: string[];
  stage: number;
};
export type Sequence = {
  product: string;
  steps: { day: number; action: string }[];
  index: number;
  start: string;
  drafts: string[];
};
export function places(text: string) {
  const loc: string[] = [];
  const keys: string[] = [];
  for (const raw of text.split(/[、;；\n/]+/)) {
    const bits = raw
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (
      bits.length === 2 &&
      /^[a-z]{2,3}$/i.test(bits[1]) &&
      !regions.some((r) =>
        r.slice(0, 3).some((s) => s.toLowerCase() === bits[0].toLowerCase()),
      ) &&
      !/^(UK|UAE|USA)$/i.test(bits[0])
    )
      keys.push(bits.join(", "));
    else keys.push(...bits);
  }
  const alias = {
    uk: "gb",
    usa: "us",
    uae: "ae",
    英格兰: "gb",
    中国香港: "hk",
    阿拉伯联合酋长国: "ae",
    韩国: "kr",
  };
  const named = ["新加坡", "香港", "澳门", "Singapore", "Hong Kong", "Macau"];
  for (const k of keys) {
    const lower = k.toLowerCase(),
      r = regions.find((a) =>
        a.slice(0, 3).some((v) => v.toLowerCase() === (alias[lower] || lower)),
      );
    if (r)
      loc.push(
        ...r.slice(3, named.includes(k) ? 4 : 5).map((v) => v + ", " + r[0]),
      );
    else loc.push(k);
  }
  return [...new Set(loc)];
}
export const daysFrom = (start: string, days: number) => {
  const d = new Date(start + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
export function scheduled(l: Lead, doneIndex: number) {
  const s = l.sequence!;
  const start = s.start || day(),
    index = doneIndex + 1,
    step = s.steps[index];
  return {
    sequence: { ...s, index, start },
    next: step ? daysFrom(start, step.day) : "",
    task: step?.action || "",
    stage: l.stage === "新线索" ? "已触达" : l.stage,
    events: [{ date: now(), text: "已完成 · " + l.task }, ...l.events],
  };
}
export function chatFor(profile: Profile): Chat {
  return (args) =>
    call<string>("chat", { ...args, model: profile.model || "" });
}
export const allJobs = (o: DB) => o.jobs || [];
export const stopped = (t: Target, db: DB) => {
  const keys = new Set(identities(t.lead));
  return db.leads.some(
    (l) =>
      l.blocked &&
      (l.id === t.lead.id || identities(l).some((k) => keys.has(k))),
  );
};
export const unlisted = (t: Target, db: DB) =>
  !t.linked && !t.fromCRM && !uniqueRows([t.lead], db.leads)[0].dup;
export function promote(db: DB, jobId: string, ids: string[]): DB {
  const job = allJobs(db).find((j) => j.id === jobId);
  if (!job) return db;
  const leads = [...db.leads],
    drafts = [...db.drafts];
  const targets = job.targets.map((t) => {
    if (t.linked || !t.plan || !ids.includes(t.lead.id) || stopped(t, db))
      return t;
    const plan = t.plan;
    const pos = leads.findIndex((x) => x.id === t.lead.id);
    if (t.fromCRM ? pos === -1 : uniqueRows([t.lead], leads)[0].dup) return t;
    const prev = pos < 0 ? t.lead : leads[pos];
    if (prev.blocked) return t;
    const l = {
      ...prev,
      email: prev.email || t.lead.email,
      phone: prev.phone || t.lead.phone,
      summary: prev.summary || t.lead.summary,
    };
    const subject = plan.subject.replace(/[\r\n]+/g, " ").trim();
    const docs = [
      ["首次介绍产品", "Subject: " + subject + "\n\n" + plan.body],
      ["跟进需求", "Subject: " + subject + "\n\n" + plan.followup],
    ]
      .filter((a) => a[1].trim())
      .map(([goal, text]) => ({
        id: uid(),
        leadId: l.id,
        channel: "邮件",
        language: job.spec.language,
        goal,
        tone: "简洁专业",
        extra: job.spec.extra,
        text,
        date: now(),
      }));
    drafts.unshift(...docs);
    const steps = plan.steps.slice().sort((a, b) => a.day - b.day);
    if (!steps.length || steps[0].day !== 0)
      steps.unshift({ day: 0, action: "核对收件人和内容，确认首次联系" });
    const bundle =
      "【" +
      job.spec.product +
      "】" +
      plan.summary +
      "\n切入点 · " +
      plan.angle +
      "\n待确认 · " +
      plan.question +
      "\n" +
      steps.map((s) => "第 " + s.day + " 天 · " + s.action).join("\n");
    const event = {
      date: now(),
      text: "已保存开发方案与两封草稿，尚未发送。\n" + bundle,
    };
    const withPlan = {
      ...l,
      analysis: l.analysis || bundle,
      events: [event, ...l.events],
    };
    if (!l.next && !l.task) {
      withPlan.next = day();
      withPlan.task = steps[0].action;
      withPlan.sequence = {
        steps,
        index: 0,
        start: "",
        drafts: docs.map((x) => x.id),
        product: job.spec.product,
      };
    }
    if (pos < 0) leads.unshift(withPlan);
    else leads[pos] = withPlan;
    return { ...t, linked: l.id };
  });
  return {
    ...db,
    leads,
    drafts,
    jobs: allJobs(db).map((j) => (j.id === jobId ? { ...j, targets } : j)),
  };
}
export const byRank = (a: Target, b: Target) =>
  b.rank.score - a.rank.score || b.rank.fit - a.rank.fit;
function buildInput(job: Job, profile: Profile): StrategyInput {
  return {
    ...job.spec,
    profile,
    markets: job.markets,
    terms: job.queries?.terms || [],
    roles: job.queries?.roles || [],
  };
}
const initialPriority = (x: Target) =>
  x.rank.fit * 1.2 + x.rank.score + (x.lead.website ? 15 : 0);
const fresh = (obj: Job): Job => ({
  ...obj,
  targets: [...obj.targets],
  scans: [...obj.scans],
});
export function newJob(spec: Spec, db: DB, ids?: string[]): Job {
  const keep = spec.local
    ? ids?.length
      ? ids
      : db.leads
          .filter(
            (l) => !l.blocked && l.stage !== "已成交" && l.stage !== "暂缓",
          )
          .map((x) => x.id)
    : undefined;
  return {
    id: uid(),
    spec,
    created: now(),
    markets: spec.local ? [] : places(spec.market),
    status: "等待开始",
    stage: 0,
    scans: [],
    targets: [],
    duplicates: 0,
    localIds: keep,
  };
}
export async function runPipeline(
  start: Job,
  latest: () => DB,
  valid: () => boolean,
  emit: (j: Job) => void,
) {
  let j = { ...fresh(start), error: "" };
  const spec = j.spec;
  const profile = latest().profile;
  const chat = chatFor(profile);
  const update = (stage: number, status: string) => {
    j = { ...j, stage, status };
    if (valid()) emit(fresh(j));
  };
  try {
    if (!j.queries) {
      update(0, "正在扩展产品词和买家类型");
      const q = await expandQuery(buildInput(j, profile), chat);
      if (!valid()) return;
      const custom = spec.keywords
        .split(/[,，、;；\n]/)
        .map((s) => s.trim())
        .filter(Boolean);
      j.queries = { ...q, terms: custom.length ? custom : q.terms };
    }
    const input = buildInput(j, profile);
    if (!spec.local && !j.queries.terms.length)
      throw new Error(
        "未能生成检索词，请在高级选项中填写英文或当地语言关键词。",
      );
    if (j.stage <= 1) {
      const done = new Set(
        j.scans.filter((s) => !s.error).map((s) => s.request),
      );
      const batch = spec.local ? ["客户库"] : j.markets;
      j.scans = j.scans.filter((s) => !s.error);
      for (const city of batch) {
        if (!valid()) return;
        if (done.has(city)) continue;
        update(
          1,
          "筛选 " + city + " · " + (j.scans.length + 1) + " / " + batch.length,
        );
        try {
          const existing = latest().leads;
          const ids = new Set(j.localIds);
          const response = spec.local
            ? {
                rows: existing.filter((l) => !l.blocked && ids.has(l.id)),
                country: "",
                city: "客户库",
                areas: 0,
                scanned: ids.size,
                warnings: [],
              }
            : await call("scan", {
                city,
                category: spec.category,
                terms: j.queries.terms,
                roles: j.queries.roles,
                wide: spec.wide,
                limit: 50,
              });
          if (!valid()) return;
          const candidates: StrategyLead[] = response.rows.map((r: any) =>
            make(r),
          );
          const indexed = uniqueRows(candidates, [
            ...(spec.local
              ? latest().leads.filter((l) => l.blocked)
              : latest().leads),
            ...j.targets.map((t) => t.lead),
          ]);
          const keep: Target[] = [];
          candidates.forEach((lead, i) => {
            if (indexed[i].dup || indexed[i].blocked) {
              j.duplicates++;
              return;
            }
            keep.push({ lead, rank: assess(input, lead), fromCRM: spec.local });
          });
          keep.sort(byRank);
          if (spec.local && keep.length > 150) {
            keep.sort((a, b) => initialPriority(b) - initialPriority(a));
            keep.splice(150);
            response.warnings.push("客户库模式仅展示初筛排名前 150 的档案。");
          }
          j.targets = [...j.targets, ...keep].sort(byRank);
          j.scans.push({
            request: city,
            city: response.city || city,
            country: response.country,
            areas: response.areas,
            areaNames: response.areaNames || [],
            scanned: response.scanned,
            count: keep.length,
            warnings: response.warnings || [],
          });
        } catch (e) {
          j.scans.push({
            request: city,
            city,
            country: "",
            areas: 0,
            scanned: 0,
            count: 0,
            error: true,
            warnings: [msg(e)],
          });
        }
      }
      if (!valid()) return;
      if (j.scans.every((x) => x.error)) {
        update(1, "查询未完成，可重试");
        return;
      }
      if (!j.targets.length) {
        update(4, "没有新的匹配对象");
        return;
      }
      const ordered = [...j.targets].sort(
        (a, b) => initialPriority(b) - initialPriority(a),
      );
      const chosen = new Set(
        ordered.slice(0, spec.limit).map((t) => t.lead.id),
      );
      j.targets = j.targets.map((t) => ({
        ...t,
        chosen: chosen.has(t.lead.id),
      }));
    }
    const items = j.targets.filter((t) => t.chosen && !t.linked);
    const revise = (t: Target) => {
      j.targets = j.targets.map((r) => (r.lead.id === t.lead.id ? t : r));
    };
    if (j.stage <= 2) {
      let cursor = 0,
        n = items.filter((t) => t.report || t.issue).length;
      async function worker() {
        while (cursor < items.length && valid()) {
          const t = items[cursor++];
          if (t.report || t.issue) continue;
          update(
            2,
            "核对企业官网 · " + n + " / " + items.length + "　" + t.lead.name,
          );
          let next = { ...t };
          if (stopped(t, latest())) next.issue = "勿联系，已跳过";
          else if (!t.lead.website)
            next.issue = "公开资料没有官网，仅按现有信息生成方案";
          else
            try {
              const r = await call<Research>("research", {
                url: t.lead.website,
                terms: j.queries!.terms,
              });
              if (!valid()) return;
              const lead = {
                ...t.lead,
                email: t.lead.email || r.email,
                phone: t.lead.phone || r.phone,
                summary: t.lead.summary || r.summary,
                address: t.lead.address || r.address,
              };
              next = { ...t, lead, report: r, rank: assess(input, lead, r) };
            } catch (e) {
              next.issue = msg(e);
            }
          if (!valid()) return;
          n++;
          revise(next);
          update(2, "官网核对进度 · " + n + " / " + items.length);
        }
      }
      await Promise.all([worker(), worker()]);
      if (!valid()) return;
      // Keep the failed site visible. Inspect up to two extra sites, and never
      // exceed the requested number of actual outreach plans.
      if (!spec.local) {
        const unavailable = j.targets.filter((t) => t.chosen && t.issue).length;
        const extraCap = Math.min(2, unavailable);
        const previous = Math.max(0, items.length - spec.limit);
        const reserve = j.targets
          .filter(
            (t) =>
              !t.chosen &&
              t.lead.website &&
              !t.issue &&
              !t.report &&
              t.rank.fit > 0,
          )
          .sort((a, b) => initialPriority(b) - initialPriority(a))
          .slice(0, Math.max(0, extraCap - previous));
        for (const t of reserve) {
          const next = { ...t, chosen: true };
          revise(next);
          items.push(next);
        }
        if (reserve.length) await Promise.all([worker(), worker()]);
        if (!valid()) return;
        const reviewed = j.targets.filter((t) => t.chosen);
        const order = (t: Target) =>
          t.rank.score + t.rank.fit * 0.55 + (t.report?.pages.length ? 20 : 0);
        const chosen = new Set(
          reviewed
            .sort((a, b) => order(b) - order(a))
            .slice(0, spec.limit)
            .map((t) => t.lead.id),
        );
        j.targets = j.targets.map((t) => ({
          ...t,
          chosen: chosen.has(t.lead.id),
        }));
      }
    }
    if (!valid()) return;
    let shortlist = j.targets.filter((t) => t.chosen && !t.linked).sort(byRank);
    for (let i = 0; i < shortlist.length; i++) {
      const t = shortlist[i];
      if (
        t.plan ||
        stopped(t, latest()) ||
        (t.fromCRM && !latest().leads.some((l) => l.id === t.lead.id))
      )
        continue;
      if (!valid()) return;
      update(
        3,
        "生成跟进方案 · " +
          (i + 1) +
          " / " +
          shortlist.length +
          "　" +
          t.lead.name,
      );
      const plan = await buildPlan(input, t.lead, t.report, chat);
      if (!valid()) return;
      revise({ ...t, plan });
    }
    j.targets = [...j.targets].sort(
      (a, b) => Number(!!b.plan) - Number(!!a.plan) || byRank(a, b),
    );
    update(4, "任务完成");
  } catch (e) {
    j.error = msg(e);
    update(j.stage, "任务中断，可继续");
  }
}
