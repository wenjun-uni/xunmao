# 寻贸 2.0 · 外贸获客与英文报价 · 开发指南

[使用说明](README.md) · [English](README.en.md)

## 运行路径

```mermaid
flowchart TD
    A["React 客户与跟进界面"] --> B["WebKit 消息桥"] --> C["本机 JSON 存储"]
    B --> D["Discovery.swift 企业检索"]
    B --> E["AI.swift 本地模型"]
    B --> F["Quotation.swift 英文 PDF"]
```

`ui/discover.tsx` 负责获客交互，`ui/quote.tsx` 处理报价界面。`native/main.swift` 管理窗口、消息桥与存储。在调整报价金额格式时，同时检查界面预览和 `native/Quotation.swift` 的 PDF 排版。城市表更新应保留原有来源和署名。

## 怎样验证改动

1. 在 Apple 芯片 Mac 上执行 `npm ci`，使用 `npm run build:ui` 检查前端，再用 `npm test` 运行两套依赖 Chrome 的界面测试。
2. 原生改动需另跑 `npm run build`，打开生成的应用。用虚构询盘检查币种、数量、附加费用和 PDF 换行。
3. 模拟桥接测试不能验证真实企业检索或模型服务。需要联调时仅用获准联网的测试关键词，避免把客户信息写进日志。

## 后续计划

- 为多币种报价补充小数精度与 PDF 排版对照样例。
- 在导入客户记录前展示重复项与合并结果。
