import React, { useMemo, useState } from "react";
import {
  FileUp,
  FileSpreadsheet,
  Download,
  ArchiveRestore,
  FolderOpen,
  RefreshCw,
  ShieldCheck,
  HardDrive,
  Cpu,
  Wand2,
  ArrowUpRight,
  Save,
  Check,
  Plus,
  CircleHelp,
  Building2,
} from "lucide-react";
import { Field, Company, Modal, useApp, Spin } from "./shared";
import {
  fields,
  baseProfile,
  call,
  decode,
  csv,
  saveFile,
  rowLead,
  matchHeaders,
  parseText,
  readTable,
  uniqueRows,
  identities,
  day,
  validateDB,
  msg,
} from "./core";
export function Importer() {
  const { db, change, toast, close, go } = useApp(),
    [paste, set] = useState(""),
    [table, show] = useState<string[][]>([]),
    [mapping, map] = useState<string[]>([]),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  function preview(rows: string[][]) {
    if (rows.length < 2) return warn("请提供表头和至少一行数据");
    if (rows.length > 10001 || rows[0].length > 150)
      return warn("单次最多导入 1 万行、150 列，请拆分后再试");
    map(matchHeaders(rows[0]));
    show(rows);
    warn("");
  }
  async function pick() {
    wait(true);
    warn("");
    try {
      const f = await call("import", {
        extensions: ["xlsx", "csv", "tsv", "txt"],
      });
      if (f) preview(await readTable(f));
    } catch (e) {
      warn("无法读取表格。" + msg(e));
    } finally {
      wait(false);
    }
  }
  const data = useMemo(() => {
    const rows = table
      .slice(1)
      .map((row) => rowLead(row, mapping))
      .filter((l) => l.name.trim());
    const list = uniqueRows(rows, db.leads);
    const valid = list
        .filter((l) => !l.dup)
        .map(({ dup, ...l }) => (l.blocked ? { ...l, next: "", task: "" } : l)),
      blockedKeys = new Set(rows.filter((l) => l.blocked).flatMap(identities));
    const stop = db.leads
      .filter(
        (l) => !l.blocked && identities(l).some((k) => blockedKeys.has(k)),
      )
      .map((l) => l.id);
    return {
      valid,
      repeated: list.length - valid.length,
      skipped: table.length - 1 - list.length,
      stop,
    };
  }, [table, mapping, db.leads]);
  function submit() {
    if (
      data.stop.length &&
      !confirm(
        "导入中有 " +
          data.stop.length +
          " 家已有客户被标注为「勿联系」，继续将同时禁用其开发信并清除跟进计划。",
      )
    )
      return;
    const stop = new Set(data.stop);
    change((o) => ({
      ...o,
      leads: [
        ...data.valid,
        ...o.leads.map((l) =>
          stop.has(l.id) ? { ...l, blocked: true, next: "", task: "" } : l,
        ),
      ],
    }));
    go("leads");
    toast(
      "已导入 " +
        data.valid.length +
        " 家客户，跳过 " +
        data.repeated +
        " 条重复项",
    );
  }
  return (
    <Modal
      title="导入客户名单"
      wide
      footer={
        <>
          <button
            className="btn"
            onClick={table.length ? () => show([]) : close}
          >
            {table.length ? "上一步" : "取消"}
          </button>
          {table.length ? (
            <button
              className="btn primary"
              onClick={submit}
              disabled={!data.valid.length && !data.stop.length}
            >
              确认导入 {data.valid.length} 家
            </button>
          ) : (
            <button
              disabled={!paste.trim()}
              className="btn primary"
              onClick={() => {
                try {
                  preview(parseText(paste));
                } catch (e) {
                  warn(msg(e));
                }
              }}
            >
              预览粘贴内容
            </button>
          )}
        </>
      }
    >
      {error && <p className="error">{error}</p>}
      {!table.length ? (
        <>
          <button className="importzone" onClick={pick} disabled={busy}>
            {busy ? <Spin /> : <FileSpreadsheet />}
            <h3>从本机选择名单</h3>
            <small>支持 .xlsx 首张工作表、CSV、TSV，首行需为列名</small>
          </button>
          <div className="row mt">
            <h3>或从表格直接粘贴</h3>
            <div className="grow" />
            <button
              className="link"
              onClick={() =>
                saveFile("寻贸导入模板.csv", csv([])).catch((e) =>
                  toast(msg(e), true),
                )
              }
            >
              <Download />
              下载 CSV 模板
            </button>
          </div>
          <textarea
            className="mt"
            value={paste}
            onChange={(e) => set(e.target.value)}
            rows={6}
            placeholder={
              "公司名称,国家,邮箱,行业\nExample Co.,加拿大,buyer@example.com,家居"
            }
          />
          <small>支持中英文列名，单次最多 1 万行。导入前可手动修改映射。</small>
        </>
      ) : (
        <>
          <div className="notice">
            可新增 {data.valid.length} 家 · 重复 {data.repeated} 条 ·
            缺少识别信息 {data.skipped} 条
            {data.stop.length
              ? " · 更新勿联系 " + data.stop.length + " 家"
              : ""}
          </div>
          <p className="hint">
            请核对字段。相同邮箱、企业域名或同一地区的同名公司等会被跳过。尽量填写公司名称。
          </p>
          <div className="scroll map">
            <table>
              <thead>
                <tr>
                  <th>原列名</th>
                  <th>对应客户字段</th>
                  <th>第一行样例</th>
                </tr>
              </thead>
              <tbody>
                {table[0].map((h, i) => (
                  <tr key={i}>
                    <td>{h || "列 " + (i + 1)}</td>
                    <td>
                      <select
                        className="compact"
                        value={mapping[i]}
                        onChange={(e) =>
                          map(
                            mapping.map((k, n) =>
                              n === i ? e.target.value : k,
                            ),
                          )
                        }
                      >
                        <option value="">不导入</option>
                        {Object.entries({
                          ...fields,
                          star: "重点客户",
                          blocked: "勿联系",
                          events: "跟进记录",
                        }).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="cell">{table[1][i]}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data.valid.length && !data.stop.length && (
            <p className="hint">没有可新增的客户，请检查重复项或列名映射。</p>
          )}
        </>
      )}
    </Modal>
  );
}
export function Settings() {
  const { db, change, toast, models, refresh, link, open, resetUI } = useApp(),
    [p, set] = useState(db.profile),
    [busy, wait] = useState(false);
  function save() {
    change((o) => ({ ...o, profile: p }));
    toast("设置已保存");
  }
  async function backup() {
    try {
      if (await saveFile("寻贸备份_" + day() + ".json", JSON.stringify(db)))
        toast("备份已保存");
    } catch (e) {
      toast(msg(e), true);
    }
  }
  async function restore() {
    try {
      const f = await call("import", { extensions: ["json"] });
      if (!f) return;
      const next = validateDB(
        JSON.parse(new TextDecoder().decode(decode(f.base64))),
      );
      if (
        !confirm(
          "将用备份中的 " +
            next.leads.length +
            " 家客户、" +
            next.drafts.length +
            " 封草稿，以及自动获客任务、报价和设置替换现有数据。未备份的修改会丢失，确定继续吗？",
        )
      )
        return;
      change(() => next);
      set(next.profile);
      resetUI();
      toast("已从备份恢复");
    } catch (e) {
      toast("未恢复，" + msg(e), true);
    }
  }
  return (
    <div className="settings">
      <div className="panel block">
        <div className="row">
          <Building2 />
          <h3>公司与产品资料</h3>
        </div>
        <p className="hint">
          所有字段都可留空。填写后，本地 AI 会用于匹配分析、搜索词和开发信。
        </p>
        <div className="form">
          {[
            ["company", "公司名称", "可用英文公司名"],
            ["sender", "发件人", "英文名或业务名"],
            ["product", "主营产品或服务", "可填写多个品类，用逗号分隔"],
            ["advantages", "产品优势", "工艺、交期或服务，限真实可提供的内容"],
            ["buyer", "目标买家类型", "如 分销商、品牌商"],
            ["market", "目标市场", "如 德国、加拿大"],
            ["signature", "邮件签名", "姓名、职位、业务联系方式"],
          ].map(([k, label, placeholder]) => (
            <Field
              key={k}
              label={label}
              set={(v) => set({ ...p, [k]: v })}
              value={p[k]}
              span={["advantages", "signature", "product"].includes(k)}
              area={["advantages", "signature"].includes(k)}
              placeholder={placeholder}
            />
          ))}
        </div>
        <button className="btn primary mt" onClick={save}>
          <Save />
          保存设置
        </button>
      </div>
      <div>
        <div className="panel block">
          <div className="row">
            <Cpu />
            <h3>本地 AI</h3>
            <div className="grow" />
            <button
              className="icon"
              onClick={async () => {
                wait(true);
                await refresh();
                wait(false);
              }}
              title="重新检测"
            >
              {busy ? <Spin /> : <RefreshCw />}
            </button>
          </div>
          <p className="hint">
            {models.length
              ? "已连接本机 Ollama。分析与写信均在本机执行。"
              : "请启动本机 Ollama 并准备聊天模型，再点击重新检测。其他功能可继续使用。"}
          </p>
          <Field
            label="默认模型"
            value={models.includes(p.model) ? p.model : ""}
            set={(v) => set({ ...p, model: v })}
            options={[
              ["", models.length ? "自动 · " + models[0] : "自动选择本地模型"],
              ...models,
            ]}
          />
          <button className="btn small mt" onClick={save}>
            保存设置
          </button>
        </div>
        <div className="panel block mt">
          <div className="row">
            <HardDrive />
            <h3>本机数据</h3>
          </div>
          <p className="hint">
            任务、报价、客户、跟进、草稿及设置保存在此 Mac。数据文件与 JSON
            备份均为明文，请妥善保管。
          </p>
          <div className="vert">
            <button className="btn" onClick={backup}>
              <Download />
              导出完整备份
            </button>
            <button className="btn" onClick={restore}>
              <ArchiveRestore />
              从备份恢复
            </button>
            <button
              className="btn"
              onClick={() =>
                call("dataFolder").catch((e) => toast(msg(e), true))
              }
            >
              <FolderOpen />
              打开数据文件夹
            </button>
          </div>
          <button className="link mt" onClick={() => open("help")}>
            使用指南与数据来源 <ArrowUpRight />
          </button>
        </div>
      </div>
    </div>
  );
}
export function Help() {
  const { link, close } = useApp();
  return (
    <Modal
      wide
      title="寻贸使用指南"
      footer={
        <button className="btn primary" onClick={close}>
          知道了
        </button>
      }
    >
      <div className="guide">
        <h3>自动获客与跟进</h3>
        <p>
          填写产品与目标市场，可用顿号分隔国家和城市。国家会展开到代表城市，在启动前可核对。基础搜索查中心区域，扩展搜索抽样中心和周边。每城最多取
          50 家匹配企业。也可以在客户库勾选名单，直接运行背调。
        </p>
        <p>
          每批为最多 20
          家企业生成方案。每家最多读取三个公开页面。遇到失败会加查最多两家备选企业，展示来源、风险和待核实的问题。未获得官网证据的结果会标明。规则评分用于安排优先顺序，不能证明对方有购买意向。请保持应用运行。暂停后当前网络请求可能仍在执行，重开应用可继续任务。
        </p>
        <p>
          审核方案后收录，草稿保存在「AI
          开发信」。打开跟进计划，实际完成联系后再勾选完成，软件会为有后续步骤的客户安排下一次待办。客户如已回复可修改计划或进入报价。已有计划会优先保留。
        </p>
        <h3>询盘与报价</h3>
        <p>
          粘贴单个产品的询盘，核对 AI
          提取的需求。用同一币种填写单价和成本，核对付款条件、交期和有效期后导出
          PDF。成本及内部估算不会作为报价字段发送给客户。多个产品请分开报价。只有收到真实订单后才标记成交。
        </p>
        <h3>1　从一个城市开始</h3>
        <p>
          在「发现客户」输入伦敦、Dubai 或 Hamburg,
          DE，再选行业。重名城市可加英文国家或两位国家代码。名称关键词建议先留空，再用当地语言缩小范围。点击城市卡片会联网查询。
        </p>
        <p>
          城市商家搜索从 Overture Maps 读取市中心附近部分公开地点，可能回退到
          Wikidata。它不覆盖全部企业，也不能证明采购需求。单次最多显示 60
          家。来源信息可能过时，使用前请在官网核实。
        </p>
        <h3>2　补充与筛选线索</h3>
        <p>
          选择结果加入客户库，或从 Excel、CSV
          导入。点击公司进入档案，可用「官网提取」联网读取公开联系方式，只补空白字段。未展示联系方式时请自行核对官网。你也可以用「AI
          搜索词」生成外部搜索条件。
        </p>
        <p>
          优先分是本地规则分。邮箱 20 分，电话、官网、联系人各 10
          分，当前业务阶段最高 30 分，画像关键词最高 20
          分。将鼠标停在分数上可查看明细。AI 分析单独生成。
        </p>
        <h3>3　写信与跟进</h3>
        <p>
          在系统设置中填入常用产品和签名，或仅在写信时输入产品。本机 Ollama
          负责生成内容，未启动时仍可编辑客户和手写草稿。AI
          结果请复核。软件不会自动发送邮件，也不会自动读取收件箱。手动更新阶段和跟进日期，待办会显示在「跟进计划」。
        </p>
        <p>
          请使用有权处理的业务资料，尊重收件人意愿。将拒绝联系的客户标记为「勿联系」，会停用其写信入口并取消待办。
        </p>
        <h3>4　备份和网络范围</h3>
        <p>
          在系统设置导出 JSON 可保留全部记录。CSV
          适合交换名单。联网搜索会请求城市附近的公开数据，官网提取会访问指定网址，外部搜索词会提交给你选择的网站。客户库不会自动上传到云端。
        </p>
        <h3>数据与致谢</h3>
        <p>
          城市索引由 GeoNames cities15000 筛选、整理并补充别名。装饰地图使用
          Natural Earth。应用版本 2.0。
        </p>
        <div className="row wrap">
          {[
            [
              "© OpenStreetMap contributors",
              "https://www.openstreetmap.org/copyright",
            ],
            [
              "© Overture Maps Foundation",
              "https://docs.overturemaps.org/attribution/",
            ],
            ["Wikidata", "https://www.wikidata.org/"],
            ["GeoNames", "https://www.geonames.org/"],
            ["CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"],
            ["Natural Earth", "https://www.naturalearthdata.com/"],
          ].map(([title, url]) => (
            <button className="link" key={title} onClick={() => link(url)}>
              {title}
              <ArrowUpRight />
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
