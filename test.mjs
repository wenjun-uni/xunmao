import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({
  viewport: { width: 1120, height: 715 },
  deviceScaleFactor: 1,
});
page.setDefaultTimeout(4500);
page.on("pageerror", (e) => console.error("ERROR", e));
page.on("dialog", (d) => d.accept());
await page.addInitScript(() => {
  window.webkit = {
    messageHandlers: {
      host: {
        postMessage: ({ id, method, args }) => {
          let res = true;
          switch (method) {
            case "load":
              res = window.db ?? null;
              break;
            case "save":
              window.db = structuredClone(args.data);
              break;
            case "models":
              res = ["qwen3:4b"];
              break;
            case "search":
              res = Array.from({ length: 48 }, (_, i) => ({
                name: "Test Company Furniture London Test furniture " + (i + 1),
                source: "Overture Maps",
                city: "London",
                country: "英国",
                industry: "家具与家居",
                phone: "+44 000000000",
                website: "https://www.test" + i + ".example",
                email: "exampletest" + i + "@examplewebsite.example",
              }));
              break;
            case "chat":
              res =
                "Subject: Introduction\n\nHello!\n\nThis is a test.\nThanks,\nTest Name";
              break;
            case "export":
              window.file = structuredClone(args);
              break;
            case "import":
              res = window.file;
              break;
          }
          setTimeout(() => window.__nativeReply(id, res, null), 10);
        },
      },
    },
  };
});
await page.goto(pathToFileURL(resolve("dist/index.html")).href);
const bt = (name) =>
  page.getByRole("button", { name, exact: true }).last().click();
const wait = () => page.waitForTimeout(160);
const snap = async (name) => {
  await wait();
  await page.screenshot({ path: "test-" + name + ".png" });
};
const data = async () => {
  await wait();
  return await page.evaluate(() => window.db);
};
try {
  await page.getByText("自动获客工作台").waitFor();
  await bt("发现客户");
  await snap("home");
  await bt("伦敦 · 家具与家居");
  await page.getByText("48 家").waitFor();
  await snap("results");
  await page.locator("th input").first().check();
  await bt("加入客户库 (48)");
  assert.equal((await data()).leads.length, 48);
  await bt("客户库");
  await snap("leads");
  await page.locator("tbody tr.clickable").first().click();
  await snap("detail");
  await bt("写开发信");
  await page.getByPlaceholder("如 定制包装、汽配、家具").fill("办公桌椅");
  await bt("生成开发信");
  assert.equal((await data()).drafts.length, 1);
  await snap("draft");
  await bt("系统设置");
  await snap("settings");
  await bt("导出完整备份");
  await wait();
  await page.getByPlaceholder("可用英文公司名").fill("TestTrade");
  await page.getByText("保存设置").first().click();
  assert.equal((await data()).profile.company, "TestTrade");
  await bt("从备份恢复");
  assert.equal((await data()).profile.company, "");
  await bt("新增客户");
  await snap("new");
  await page.getByPlaceholder("输入客户的公司名称").fill("示例");
  await bt("保存客户");
  assert.equal((await data()).leads.length, 49);
  await bt("记录跟进");
  await bt("3 天后");
  await bt("保存跟进");
  await page.keyboard.press("Escape");
  await bt("跟进计划");
  await snap("follow");
  await bt("获客看板");
  await snap("report");
  await bt("导入名单");
  await page
    .getByPlaceholder("公司名称,国家,邮箱,行业")
    .fill(
      "公司名称,国家,邮箱,行业,勿联系\nExample,英国,exampletest1@examplewebsite.example,家具,是\nOther,英国,other@example.example,家具,否",
    );
  await bt("预览粘贴内容");
  await snap("import");
  await bt("确认导入 1 家");
  assert.equal((await data()).leads.length, 50);
  assert.equal((await data()).leads.filter((l) => l.blocked).length, 1);
  console.log("All interaction + backup/restore checks passed");
} finally {
  await browser.close();
}
