import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const p = await browser.newPage({ viewport: { width: 1270, height: 796 } });
p.setDefaultTimeout(2800);
p.on("dialog", (d) => d.accept());
p.on("pageerror", (e) => console.log("UI ERROR", e));
await p.addInitScript(() => {
  window.webkit = {
    messageHandlers: {
      host: {
        postMessage: async ({ id, method, args }) => {
          let res = null,
            e = null;
          switch (method) {
            case "load":
              res = JSON.parse(localStorage.getItem("db"));
              break;
            case "models":
              res = ["qwen3:4b"];
              break;
            case "save":
              localStorage.setItem("db", JSON.stringify(args.data));
              break;
            case "scan":
              res = {
                city: args.city,
                country: "英国",
                areas: 3,
                scanned: 1000,
                warnings: [],
                rows: [1, 2, 3].map((i) => ({
                  name: "Example Trade " + i,
                  country: "英国",
                  city: "London",
                  industry: "Furniture",
                  email: "contact@demo" + i + ".invalid",
                  website: "https://demo" + i + ".invalid",
                  source: "fixture",
                  matched: "furniture",
                })),
              };
              break;
            case "chat":
              if (args.system.includes("Extract a single"))
                res = JSON.stringify({
                  product: "office chairs",
                  unit: "pcs",
                  quantity: "500",
                  terms: "FOB Shanghai",
                  specs: "grey mesh",
                  buyer: "Example Trade 1",
                  questions: "交期、付款方式待确认",
                });
              else e = "模拟离线";
              break;
            case "research":
              await new Promise((r) => setTimeout(r, 500));
              e = "网站不允许读取";
              break;
            case "quotation":
              window.pdf = args;
              res = "1234";
              break;
            case "export":
              res = true;
              break;
          }
          setTimeout(() => window.__nativeReply(id, res, e), 15);
        },
      },
    },
  };
});
const file = pathToFileURL(resolve("dist/index.html")).href;
const bt = async (n) =>
  p.getByRole("button", { name: n, exact: true }).last().click();
const db = async () => {
  await p.waitForTimeout(100);
  return await p.evaluate(() => JSON.parse(localStorage.getItem("db")));
};
const label = (s) => p.getByLabel(s, { exact: true }).last();
const shot = async (s) => {
  await p.waitForTimeout(180);
  await p.screenshot({ path: "v2qa/" + s + ".png" });
};
try {
  await p.goto(file);
  await p.getByText("自动获客工作台").waitFor();
  await shot("home");
  await label("产品或服务").fill("办公家具");
  await label("目标市场").fill("德国、英国");
  await bt("开始自动获客");
  await p.getByText("官网背调", { exact: true }).waitFor();
  await bt("暂停任务");
  await p.reload();
  await p.locator(".historyJobs .jobLine .left").click();
  await bt("继续任务");
  await p.getByText("任务完成", { exact: true }).first().waitFor();
  const j = (await db()).jobs[0];
  assert.equal(j.targets.length, 3);
  assert.equal(j.scans.length, 4);
  assert.equal(j.duplicates, 9);
  await shot("result");
  await bt("收录方案与草稿 3");
  let o = await db();
  assert.equal(o.leads.length, 3);
  assert.equal(o.drafts.length, 6);
  await p.locator("aside button.nav").filter({ hasText: "跟进计划" }).click();
  await p.locator(".followline .icon").first().click();
  o = await db();
  assert.equal(o.leads[0].sequence.index, 1);
  await p.locator(".followline").last().getByTitle("查看对应草稿").click();
  await p.waitForTimeout(200);
  assert.ok((await p.locator(".letter").inputValue()).includes("Subject:"));
  await bt("询盘与报价");
  await p
    .locator(".quotes textarea")
    .first()
    .fill(
      "We are Example Trade 1. 500 pcs office chairs, grey mesh, FOB Shanghai.",
    );
  await bt("提取需求");
  await p.waitForTimeout(200);
  assert.equal(await label("数量").inputValue(), "500");
  await label("卖方公司").fill("Exemple");
  await label("单位成本").fill("20");
  await label("整单其他费用").fill("500");
  await label("目标毛利率 (%)").fill("25");
  await bt("采用 28.00");
  await shot("quote");
  await bt("导出客户版 PDF");
  const pdf = await p.evaluate(() => window.pdf);
  assert.equal(pdf.total, "14,000.00");
  assert.ok(!("cost" in pdf) && !("expenses" in pdf));
  await bt("标记已报价");
  assert.equal((await db()).quotes[0].status, "已报价");
  await bt("记录真实订单");
  assert.equal((await db()).quotes[0].status, "已成交");
  await p.reload();
  await bt("获客看板");
  await shot("report");
  assert.ok((await p.locator(".statsQuote").innerText()).includes("3,500.00"));
  await p.setViewportSize({ width: 1020, height: 670 });
  await bt("自动获客");
  await shot("small");
  console.log(
    "Pause, restart, scoring, dedup, drafts, followup schedule, quote totals, margin, PDF input isolation, confirmed orders and backup reload OK",
  );
} finally {
  await browser.close();
}
