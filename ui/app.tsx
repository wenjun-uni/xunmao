import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Compass,
  UsersRound,
  Mail,
  CalendarCheck2,
  ChartColumn,
  Settings2,
  Search,
  Plus,
  PanelLeft,
  CheckCircle2,
  CircleAlert,
  Cpu,
  HardDrive,
  ArrowRight,
  FileUp,
  BookOpen,
  CircleHelp,
  Zap,
} from "lucide-react";
import { DB, call, day, empty, validateDB, msg, Lead } from "./core";
import { aiPrompt } from "../ai";
import { C, API, Layer, Find, Spin } from "./shared";
import { Discover, Keywords, Inspect } from "./discover";
import { Leads, Detail, Edit, Follow, RecordEvent } from "./leads";
import { Importer, Settings, Help } from "./io";
import { Composer } from "./composer";
import Reports from "./Reports";
import { Workflow, TargetView } from "./workflow";
import { Quotation } from "./quote";
import { ReceiptText, Workflow as AutoIcon } from "lucide-react";
const pages = {
  auto: ["自动获客", AutoIcon],
  quote: ["询盘与报价", ReceiptText],
  discover: ["发现客户", Compass],
  leads: ["客户库", UsersRound],
  compose: ["AI 开发信", Mail],
  follow: ["跟进计划", CalendarCheck2],
  reports: ["获客看板", ChartColumn],
  settings: ["系统设置", Settings2],
} as const;
function Main({ initial }: { initial: DB }) {
  const [db, set] = useState(initial),
    latest = useRef(initial);
  const [version, bump] = useState(0);
  const [page, navigate] = useState("auto"),
    [arg, args] = useState<any>({}),
    [layers, stack] = useState<Layer[]>([]),
    [toastInfo, show] = useState({ text: "", bad: false }),
    timer = useRef<any>(0);
  const [mini, toggle] = useState(false),
    [models, modelsSet] = useState<string[]>([]),
    [saveError, warn] = useState(""),
    stamp = useRef(0),
    [refreshDay, redraw] = useState(day());
  function toast(text: string, bad = false) {
    show({ text, bad });
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => show({ text: "", bad: false }),
      bad ? 6500 : 2600,
    );
  }
  const change: API["change"] = (fn) => {
    const next = fn(latest.current);
    latest.current = next;
    set(next);
    const n = ++stamp.current;
    call("save", { data: next })
      .then(() => {
        if (n === stamp.current) warn("");
      })
      .catch((e) => warn(msg(e)));
  };
  const patch: API["patch"] = (id, data) =>
    change((old) => ({
      ...old,
      leads: old.leads.map((l) => (l.id === id ? { ...l, ...data } : l)),
    }));
  function open(kind: string, id?: string, arg?: any) {
    stack((s) => [...s, { kind, id, arg }]);
  }
  function close() {
    stack((s) => s.slice(0, -1));
  }
  function go(p: string, a: any = {}) {
    stack([]);
    navigate(p);
    args(a);
    document.querySelector("main")?.scrollTo(0, 0);
  }
  const refresh = () =>
    call<string[]>("models")
      .then(modelsSet)
      .catch(() => modelsSet([]));
  useEffect(() => {
    refresh();
    const interval = setInterval(() => {
      redraw(day());
      refresh();
    }, 60000);
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        stack((prev) =>
          prev.at(-1)?.kind === "find" ? prev : [...prev, { kind: "find" }],
        );
      }
      if (e.key === "Escape") close();
    }
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      clearInterval(interval);
    };
  }, []);
  const model = models.includes(db.profile.model)
    ? db.profile.model
    : models[0] || "";
  const api: API = {
    resetUI: () => {
      bump((v) => v + 1);
      go("auto");
    },
    current: () => latest.current,
    db,
    change,
    patch,
    go,
    open,
    close,
    toast,
    models,
    refresh,
    ai: (task, input) =>
      call("chat", {
        ...aiPrompt(task, { profile: db.profile, ...input }),
        model,
      }),
    link: (url) =>
      call("openExternal", { url }).catch((e) => toast(msg(e), true)),
    copy: (text) =>
      call("copy", { text })
        .then(() => toast("已复制到剪贴板"))
        .catch((e) => toast(msg(e), true)),
  };
  const due = db.leads.filter(
    (l) => !l.blocked && l.next && l.next <= day(),
  ).length;
  const nav = (p: string) => {
    const [title, Icon] = pages[p];
    return (
      <button
        title={title}
        key={p}
        className={"nav " + (page === p ? "active" : "")}
        onClick={() => go(p)}
      >
        <Icon />
        <span>{title}</span>
        {p === "follow" && !!due && <em>{due}</em>}
      </button>
    );
  };
  return (
    <C.Provider value={api}>
      <div className={"shell " + (mini ? "collapsed" : "")}>
        <aside inert={!!layers.length}>
          <div className="brand">
            <img src="./art/brand.svg" />
            <b>寻贸</b>
            <span>AI</span>
          </div>
          <div className="navlabel">获客工作区</div>
          {[
            "auto",
            "discover",
            "leads",
            "compose",
            "follow",
            "quote",
            "reports",
          ].map(nav)}
          <div className="grow" />
          <button
            className="model"
            title={model || "检测本地模型"}
            onClick={() => go("settings")}
          >
            <div>
              <i className={model ? "dot" : "dot gray"} />
              <strong>本地 AI {model ? "已连接" : "未连接"}</strong>
            </div>
            <small>{model || "检查 Ollama 设置"}</small>
          </button>
          <div className="navbottom">
            {nav("settings")}
            <button
              className="nav"
              title="使用指南"
              onClick={() => open("help")}
            >
              <CircleHelp />
              <span>使用指南</span>
            </button>
          </div>
        </aside>
        <div className="workspace" inert={!!layers.length}>
          <header>
            <button
              className="icon"
              onClick={() => toggle(!mini)}
              title="切换侧边栏"
            >
              <PanelLeft />
            </button>
            <i className="divider" />
            <h2>{pages[page][0]}</h2>
            <div className="grow" />
            <button className="finder" onClick={() => open("find")}>
              <Search />
              搜索客户<kbd>⌘ K</kbd>
            </button>
            <button className="btn" onClick={() => open("import")}>
              <FileUp />
              导入名单
            </button>
            <button className="btn primary" onClick={() => open("edit")}>
              <Plus />
              新增客户
            </button>
          </header>
          {saveError && (
            <div className="error">
              本地保存失败，请先导出备份。{saveError}{" "}
              <button
                className="link"
                onClick={() => change((o) => ({ ...o }))}
              >
                重试
              </button>
            </div>
          )}
          <main key={version}>
            <div className="content">
              <div hidden={page !== "auto"}>
                <Workflow arg={page === "auto" ? arg : null} />
              </div>
              <div hidden={page !== "quote"}>
                <Quotation arg={page === "quote" ? arg : null} />
              </div>
              <div hidden={page !== "discover"}>
                <Discover />
              </div>
              {page === "leads" && (
                <Leads key={JSON.stringify(arg)} arg={arg} />
              )}
              <div hidden={page !== "compose"}>
                <Composer arg={page === "compose" ? arg : null} />
              </div>
              {page === "follow" && <Follow />}
              {page === "reports" && (
                <Reports
                  db={db}
                  filter={(kind, value) => go("leads", { kind, value })}
                  go={go}
                />
              )}
              {page === "settings" && <Settings />}
            </div>
          </main>
        </div>
        {layers.map(({ kind, id, arg }, i) => {
          const lead = db.leads.find((l) => l.id === id);
          const elm =
            kind === "target" ? (
              <TargetView id={id} jobId={arg} />
            ) : kind === "find" ? (
              <Find />
            ) : kind === "edit" ? (
              <Edit lead={lead} arg={arg} />
            ) : kind === "detail" && lead ? (
              <Detail lead={lead} />
            ) : kind === "event" && lead ? (
              <RecordEvent lead={lead} />
            ) : kind === "inspect" ? (
              <Inspect lead={lead} arg={arg} />
            ) : kind === "keywords" ? (
              <Keywords />
            ) : kind === "import" ? (
              <Importer />
            ) : kind === "help" ? (
              <Help />
            ) : null;
          return (
            <React.Fragment key={i + kind + (id || "")}>{elm}</React.Fragment>
          );
        })}
        {toastInfo.text && (
          <div
            role="status"
            className={"toast " + (toastInfo.bad ? "bad" : "")}
          >
            {toastInfo.bad ? <CircleAlert /> : <CheckCircle2 />}
            {toastInfo.text}
          </div>
        )}
      </div>
    </C.Provider>
  );
}
const root = createRoot(document.getElementById("root")!);
root.render(
  <div className="loading">
    <Spin />
    正在打开本地客户库…
  </div>,
);
call("load")
  .then((data) => {
    const db = data ? validateDB(data) : empty();
    root.render(<Main initial={db} />);
  })
  .catch((e) =>
    root.render(
      <div className="empty">
        <h2>无法读取客户库</h2>
        <p>{msg(e)}</p>
        <button className="btn" onClick={() => call("dataFolder")}>
          查看数据文件夹
        </button>
      </div>,
    ),
  );
