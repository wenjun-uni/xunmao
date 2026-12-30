import React, { useContext, createContext, useEffect, useState } from "react";
import {
  X,
  LoaderCircle,
  Building2,
  Check,
  Search,
  ArrowUpRight,
  Plus,
  ChevronDown,
  ChevronRight,
  Globe2,
} from "lucide-react";
import { DB, Lead, call, Profile, colors, stages, host, address } from "./core";
export type Layer = { kind: string; id?: string; arg?: any };
export type API = {
  resetUI: () => void;
  current: () => DB;
  db: DB;
  change: (fn: (old: DB) => DB) => void;
  patch: (id: string, data: Partial<Lead>) => void;
  go: (p: string, args?: any) => void;
  open: (kind: string, id?: string, arg?: any) => void;
  close: () => void;
  toast: (s: string, bad?: boolean) => void;
  models: string[];
  refresh: () => void;
  ai: (task: string, input: any) => Promise<string>;
  link: (url: string) => void;
  copy: (text: string) => void;
};
export const C = createContext<API>(null!);
export const useApp = () => useContext(C);
export const Spin = () => <LoaderCircle className="spin" />;
export function Modal({
  title,
  wide = false,
  children,
  footer = null,
  drawer = false,
}: any) {
  const { close } = useApp();
  return (
    <div
      className={"scrim " + (drawer ? "drawer" : "")}
      onMouseDown={(e) => {
        if (
          e.target === e.currentTarget &&
          !drawer &&
          !document.querySelector(".modal .form")
        )
          close();
      }}
    >
      <section
        role="dialog"
        aria-label={title}
        className={"modal " + (wide ? "wide" : "")}
      >
        <div className="mh">
          <h2>{title}</h2>
          <button className="icon" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        <div className="mc">{children}</div>
        {footer && <div className="mf">{footer}</div>}
      </section>
    </div>
  );
}
export function Field({
  label,
  value,
  set,
  options,
  placeholder = "",
  area = false,
  span = false,
  ...rest
}: any) {
  const p = {
    value: value ?? "",
    placeholder,
    onChange: (e: any) => set(e.target.value),
    ...rest,
  };
  return (
    <label className={"field " + (span ? "span" : "")}>
      <span>{label}</span>
      {options ? (
        <select {...p}>
          {options.map((v: any) =>
            Array.isArray(v) ? (
              <option key={v[0]} value={v[0]}>
                {v[1]}
              </option>
            ) : (
              <option key={v} value={v}>
                {v}
              </option>
            ),
          )}
        </select>
      ) : area ? (
        <textarea rows={3} {...p} />
      ) : (
        <input {...p} />
      )}
    </label>
  );
}
export const Stage = ({ l }: { l: Lead }) => {
  const color = l.blocked ? "#b85555" : colors[stages.indexOf(l.stage)];
  return (
    <span className="stage" style={{ color, background: color + "13" }}>
      {l.blocked ? "勿联系" : l.stage}
    </span>
  );
};
export function Company({
  lead: l,
  sub = "",
  small = false,
}: {
  lead: Lead;
  sub?: string;
  small?: boolean;
}) {
  const c = colors[(l.name.charCodeAt(0) + l.name.length) % 5];
  return (
    <div className={"company " + (small ? "mini" : "")}>
      <div className="avatar" style={{ color: c, background: c + "12" }}>
        {l.name.slice(0, 1).toUpperCase() || <Building2 />}
      </div>
      <div className="cut">
        <strong title={l.name}>{l.name}</strong>
        <small>
          {sub ||
            [l.country, l.city].filter(Boolean).join(" · ") ||
            host(l.website) ||
            l.industry ||
            "未填写地区"}
        </small>
      </div>
    </div>
  );
}
export function Empty({ title, info, children, icon: Icon = Building2 }: any) {
  return (
    <div className="empty">
      <div className="emptylogo">
        <Icon />
      </div>
      <h3>{title}</h3>
      <p>{info}</p>
      <div className="row center">{children}</div>
    </div>
  );
}
export function WebLink({ url, text }: any) {
  const { link } = useApp();
  return url ? (
    <button
      className="link weblink"
      title={url}
      onClick={(e) => {
        e.stopPropagation();
        link(address(url));
      }}
    >
      {text || host(url) || "官网"}
      <ArrowUpRight />
    </button>
  ) : null;
}
export function Find() {
  const { db, open, go, close } = useApp(),
    [q, set] = useState("");
  const found = db.leads
    .filter((l) =>
      [
        l.name,
        l.contact,
        l.email,
        l.phone,
        l.city,
        l.country,
        l.tags,
        l.website,
        l.industry,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
    )
    .slice(0, 30);
  const jump = (id: string) => {
    close();
    open("detail", id);
  };
  return (
    <Modal title="搜索客户">
      <div className="searchbox">
        <Search />
        <input
          autoFocus
          placeholder="公司、联系人、国家、行业或联系方式"
          value={q}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && found.length) jump(found[0].id);
          }}
        />
      </div>
      <div className="list">
        {found.map((l) => (
          <button className="line" key={l.id} onClick={() => jump(l.id)}>
            <Company lead={l} />
            <Stage l={l} />
            <ChevronRight />
          </button>
        ))}
      </div>
      {!found.length && (
        <Empty
          title="没有匹配的客户"
          info="可以调整关键词，或从公开商家库中搜索。"
        >
          <button className="btn" onClick={() => go("discover")}>
            发现客户
          </button>
        </Empty>
      )}
    </Modal>
  );
}
