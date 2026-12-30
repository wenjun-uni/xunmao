# 寻贸 2.0 · 外贸获客与英文报价

![Xunmao](showcase/cover.svg)

[English](README.en.md) · [架构、开发与路线图](DEVELOPMENT.md) · [自动测试](https://github.com/wenjun-uni/xunmao/actions/workflows/checks.yml) · [操作动图](showcase/demo.gif) · [发布版本](https://github.com/wenjun-uni/xunmao/releases)

一款面向个人外贸工作流的 macOS 应用。可以按市场和产品整理企业线索、记录沟通、起草跟进计划，将询盘整理成英文 PDF 报价单。原生部分使用 Swift、AppKit 和 WebKit，界面使用 React 与 TypeScript。

![Xunmao · 示例画面](showcase/preview.png)

<details>
<summary>展开查看实际操作</summary>

用虚构询盘和本机测试接口演示报价与利润试算。

![展开查看实际操作](showcase/demo.gif)

</details>

## 环境与安装

- Apple 芯片 Mac，macOS 13 或更高版本。
- Xcode Command Line Tools、Node.js 22 与 npm。
- 可选安装本地 Ollama 和支持聊天的模型，例如 `qwen3:4b`。不使用模型也能手工录入、整理和报价。

进入仓库根目录。建议在本机普通目录构建，云盘同步可能给应用包附加影响签名的文件属性。

```sh
npm ci
npm run build
open "build/寻贸.app"
```

构建会生成应用图标、编译界面与原生代码，再进行本机临时签名。构建结果仅面向本机使用，未经过 Apple 公证。

## 第一次使用

1. 在“系统设置”中填写常用产品与签名，也可暂时留空。
2. 在“自动获客”中预览家具示例。确认产品和目标市场后再启动搜索。在线搜索与企业官网核对需要联网。
3. 复核企业名称、信息来源和匹配依据，按实际联系情况更新跟进状态。已拒绝联系的对象请标为“勿联系”。
4. 在报价页输入一条虚构询盘，核对数量、单价、币种、额外费用和目标毛利率，再预览英文 PDF。

客户匹配分只是筛选依据。应用不代发邮件、收款或确认订单。对外使用前请人工核查资料、成本与报价条款。

## 隐私与数据

客户、草稿、任务和报价默认以未加密 JSON 存储在 `~/Library/Application Support/XunMao/`。使用系统设置中的备份功能迁移数据，请勿把客户库或导出的文件放入公开仓库。本地模型接口使用 `127.0.0.1:11434`。外部商家搜索和官网查询可能向第三方发送查询关键词。

## 开发与测试

```sh
npm run build:ui
npm test
```

测试需要安装 Google Chrome。两套浏览器测试通过模拟原生接口覆盖任务暂停和恢复、企业去重、草稿、跟进日程、报价及备份回读。实际的网络检索质量、本地模型推理与邮件发送不在测试范围内。

- `native/` 实现桌面窗口、存储、企业检索、本地模型和 PDF 排版。
- `ui/` 实现客户库、获客流程、跟进任务和报价工作台。
- `makeRegions.mjs` 可根据城市数据重新生成 `ui/regions.ts`。

## 数据来源与许可

城市表 `discovery-test/cities.tsv` 由 [GeoNames cities15000](https://www.geonames.org/) 整理，选取坐标与别名、增加部分别名，并按人口排序，依照 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 提供。界面中的地图基于 Natural Earth。在线企业信息来自 Overture Maps 与 Wikidata，具体归属和数据说明可在应用指南中查看。依赖许可列于 [ThirdPartyNotices.txt](ThirdPartyNotices.txt)。

## 相关项目

[CatalogLink](https://github.com/wenjun-uni/cataloglink) · [GoodJob CRM Tools](https://github.com/wenjun-uni/goodjob-crm-tools) · [作品目录](https://github.com/wenjun-uni/wenjun-uni)

## 许可范围

本项目的原创代码采用 [MIT 许可](LICENSE)。上游代码、第三方数据、素材和商标分别遵循原有条款。原先以 ISC 许可发布的部分仍保留原有授权。
