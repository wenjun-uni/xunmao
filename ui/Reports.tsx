import { QuoteStats } from "./quote";
import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Building2,
  ChartNoAxesCombined,
  Handshake,
  MailCheck,
  Target,
} from "lucide-react";
import { colors, day, stages, type DB, type Lead } from "./core";

type Props = {
  db: DB;
  filter: (kind: string, value: string) => void;
  go: (page: string) => void;
};
type Count = [string, number];
const number = (n: number) => n.toLocaleString("zh-CN");
const percent = (n: number, total: number) => {
  if (!n || !total) return "0%";
  const value = (n * 100) / total;
  if (value < 0.1) return "<0.1%";
  if (value < 100 && value > 99.9) return ">99.9%";
  return Number(value.toFixed(1)) + "%";
};
function tally(leads: Lead[], key: "stage" | "country" | "source" | "created") {
  const counts = new Map<string, number>();
  for (const l of leads) counts.set(l[key], (counts.get(l[key]) || 0) + 1);
  return counts;
}
const ranked = (data: Map<string, number>) =>
  [...data].sort((a, b) => b[1] - a[1]);
const prettyDate = (date: string) => date.slice(5).replace("-", "/");

function Growth({ byDate }: { byDate: Map<string, number> }) {
  const [period, setPeriod] = useState(14);
  const days = Array.from({ length: period }, (_, i) => {
    const date = day(i + 1 - period);
    return { date, value: byDate.get(date) || 0 };
  });
  const sum = days.reduce((total, d) => total + d.value, 0);
  const previous = days.reduce(
    (total, _, i) => total + (byDate.get(day(i + 1 - period * 2)) || 0),
    0,
  );
  const delta = sum - previous;
  const high = Math.max(...days.map((d) => d.value));
  const step = Math.max(1, Math.ceil(high / 4));
  const ymax = step * 4;
  return (
    <section className="panel xm-report-block">
      <div className="xm-report-head">
        <h3>新增客户</h3>
        <div className="xm-period" role="group" aria-label="新增客户统计周期">
          {[7, 14, 30].map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={n === period}
              onClick={() => setPeriod(n)}
            >
              {n} 天
            </button>
          ))}
        </div>
      </div>
      <div className="xm-growth-numbers">
        <strong>{number(sum)}</strong>
        <span>
          较前 {period} 天
          {delta
            ? (delta > 0 ? "增加" : "减少") +
              " " +
              number(Math.abs(delta)) +
              " 家"
            : "持平"}
        </span>
      </div>
      <div className="xm-growth" aria-label={`近 ${period} 天按创建日期统计`}>
        {[4, 3, 2, 1, 0].map((n) => (
          <div
            className="xm-growth-line"
            key={n}
            style={{ bottom: n * 25 + "%" }}
          >
            <span>{number(step * n)}</span>
          </div>
        ))}
        {days.map(({ date, value }, i) => {
          const label =
            period === 7 ||
            (period === 14 ? i % 3 === 0 && i < 12 : i % 6 === 0) ||
            i === period - 1;
          return (
            <div
              key={date}
              className="xm-growth-col"
              aria-label={`${date} 新增 ${value} 家`}
              role="img"
              data-side={
                i < period * 0.2 ? "start" : i >= period * 0.8 ? "end" : ""
              }
            >
              <div
                className={"xm-growth-bar" + (i === period - 1 ? " today" : "")}
                style={{
                  height: (value / ymax) * 100 + "%",
                  minHeight: value ? 3 : 0,
                }}
              />
              <span className="xm-growth-hint">
                {prettyDate(date)} · {number(value)} 家
              </span>
              {label && (
                <span className="xm-growth-day">
                  {i === period - 1 ? "今天" : prettyDate(date)}
                </span>
              )}
            </div>
          );
        })}
        {!sum && (
          <div className="xm-chart-none">近 {period} 天暂无新增客户</div>
        )}
      </div>
    </section>
  );
}

function Bars({
  data,
  total,
  kind,
  filter,
}: {
  data: Count[];
  total: number;
  kind: "stage" | "country";
  filter: Props["filter"];
}) {
  const [expanded, setExpanded] = useState(false);
  const stage = kind === "stage";
  const maxRows = stage ? stages.length : 5;
  const visible = expanded ? data : data.slice(0, maxRows);
  return (
    <section className="panel xm-report-block">
      <div className="xm-report-head">
        <h3>{stage ? "客户阶段" : "市场分布"}</h3>
        {data.length > maxRows ? (
          <button
            className="xm-report-more"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "收起" : "查看全部 (" + number(data.length) + ")"}
          </button>
        ) : (
          <span>{stage ? "当前阶段占比" : "按国家 / 地区"}</span>
        )}
      </div>
      <div
        className={
          "xm-bars " +
          (stage ? "xm-stages" : "xm-markets") +
          (expanded ? " expanded" : "")
        }
      >
        {visible.map(([name, count], i) => {
          const label = name || "未填写";
          const share = percent(count, total);
          return (
            <button
              key={name}
              disabled={!count || !name}
              title={
                name && count ? `查看${label}的 ${number(count)} 家客户` : label
              }
              className="xm-report-row"
              onClick={() => filter(kind, name)}
            >
              <span className="xm-report-name">
                {stage ? (
                  <i style={{ background: colors[i] }} />
                ) : (
                  <small>{String(i + 1).padStart(2, "0")}</small>
                )}
                <span>{label}</span>
              </span>
              <span className="xm-track">
                <span
                  style={{
                    background: stage ? colors[i] : undefined,
                    width: (count * 100) / total + "%",
                    minWidth: count ? 3 : 0,
                  }}
                />
              </span>
              <b>{number(count)}</b>
              <span className="xm-report-pct">{share}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const sourceColors = [
  "#326bf0",
  "#16b6a4",
  "#8a71e6",
  "#f3ab4d",
  "#51a9e9",
  "#c3cddf",
];
function Sources({
  data,
  total,
  filter,
}: {
  data: Count[];
  total: number;
  filter: Props["filter"];
}) {
  const [expanded, setExpanded] = useState(false);
  const [hover, setHover] = useState(-1);
  const short = data.length > 5;
  const visible: Count[] =
    short && !expanded
      ? [
          ...data.slice(0, 4),
          ["其余来源", data.slice(4).reduce((n, [, count]) => n + count, 0)],
        ]
      : data;
  const color = (i: number) =>
    short && !expanded && i === 4
      ? sourceColors[5]
      : sourceColors[i % sourceColors.length];
  let offset = 0;
  return (
    <section className="panel xm-report-block">
      <div className="xm-report-head">
        <h3>客户来源</h3>
        {short ? (
          <button
            className="xm-report-more"
            onClick={() => {
              setExpanded(!expanded);
              setHover(-1);
            }}
          >
            {expanded ? "收起" : "查看全部 (" + number(data.length) + ")"}
          </button>
        ) : (
          <span>按渠道统计</span>
        )}
      </div>
      <div className="xm-sources">
        <div className="xm-source-wheel" aria-hidden="true">
          <svg viewBox="0 0 120 120">
            {visible.map(([, count], i) => {
              const length = (count / total) * 100;
              const gap = visible.length > 1 ? Math.min(0.55, length / 5) : 0;
              const start = offset;
              offset += length;
              return (
                <circle
                  key={i}
                  cx="60"
                  cy="60"
                  r="50"
                  pathLength="100"
                  stroke={color(i)}
                  fill="none"
                  strokeWidth={hover === i ? 15 : 12}
                  opacity={hover === -1 || hover === i ? 1 : 0.37}
                  strokeDasharray={`${length - gap} ${100 - length + gap}`}
                  strokeDashoffset={-start}
                  transform="rotate(-90 60 60)"
                />
              );
            })}
          </svg>
          <div>
            <b>{number(visible[hover]?.[1] ?? total)}</b>
            <span>
              {hover >= 0 && visible[hover]
                ? percent(visible[hover][1], total)
                : "全部客户"}
            </span>
          </div>
        </div>
        <div className={"xm-source-list" + (expanded ? " expanded" : "")}>
          {visible.map(([name, count], i) => {
            const other = short && !expanded && i === 4;
            return (
              <button
                key={i}
                className="xm-report-row"
                disabled={!name}
                title={other ? "展开全部来源" : name || "未填写"}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(-1)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(-1)}
                onClick={() => {
                  setHover(-1);
                  if (other) setExpanded(true);
                  else filter("source", name);
                }}
              >
                <span className="xm-report-name">
                  <i style={{ background: color(i) }} />
                  <span>{name || "未填写"}</span>
                </span>
                <b>{number(count)}</b>
                <span className="xm-report-pct">{percent(count, total)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function Reports({ db, filter, go }: Props) {
  const leads = db.leads;
  const total = leads.length;
  const data = useMemo(() => {
    const byStage = tally(leads, "stage");
    const markets = tally(leads, "country");
    return {
      markets: ranked(markets),
      sources: ranked(tally(leads, "source")),
      byDate: tally(leads, "created"),
      marketsCount: markets.size - (markets.has("") ? 1 : 0),
      byStage: stages.map((s) => [s, byStage.get(s) || 0] as Count),
      reachable: leads.filter((l) => !l.blocked && (l.email || l.phone)).length,
      active: (byStage.get("有意向") || 0) + (byStage.get("已报价") || 0),
      won: byStage.get("已成交") || 0,
    };
  }, [leads]);
  if (!total)
    return (
      <>
        <QuoteStats db={db} />
        <div className="panel xm-report-empty">
          <div>
            <ChartNoAxesCombined size={36} strokeWidth={1.8} />
          </div>
          <h3>从第一家客户开始</h3>
          <p>
            把客户加入客户库后，就能在这里查看新增趋势、客户阶段和市场分布。
          </p>
          <button className="btn primary" onClick={() => go("discover")}>
            去发现客户 <ArrowRight size={16} />
          </button>
        </div>
      </>
    );
  const metrics = [
    {
      name: "客户总数",
      value: total,
      icon: Building2,
      text: `覆盖 ${number(data.marketsCount)} 个国家和地区`,
      color: "#2764ed",
      tint: "#edf3ff",
    },
    {
      name: "有邮箱或电话",
      value: data.reachable,
      icon: MailCheck,
      text: "已排除勿联系客户",
      color: "#07998c",
      tint: "#e6f8f5",
    },
    {
      name: "有意向或已报价",
      value: data.active,
      icon: Target,
      text: `占全部客户 ${percent(data.active, total)}`,
      color: "#8458d5",
      tint: "#f3edff",
    },
    {
      name: "已成交",
      value: data.won,
      icon: Handshake,
      text: `占全部客户 ${percent(data.won, total)}`,
      color: "#c97a12",
      tint: "#fff4e2",
    },
  ];
  return (
    <>
      <QuoteStats db={db} />
      <div className="xm-reports">
        <section className="panel xm-report-metrics" aria-label="客户概览">
          {metrics.map(({ name, value, text, icon: Icon, color, tint }) => (
            <div className="xm-report-metric" key={name}>
              <div
                className="xm-metric-icon"
                style={{ color, background: tint }}
              >
                <Icon size={20} strokeWidth={1.85} />
              </div>
              <div>
                <span>{name}</span>
                <strong>{number(value)}</strong>
                <small>{text}</small>
              </div>
            </div>
          ))}
        </section>
        <Growth byDate={data.byDate} />
        <Bars data={data.byStage} kind="stage" filter={filter} total={total} />
        <Bars
          data={data.markets}
          kind="country"
          filter={filter}
          total={total}
        />
        <Sources data={data.sources} filter={filter} total={total} />
      </div>
    </>
  );
}
