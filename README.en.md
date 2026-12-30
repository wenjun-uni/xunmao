# XunMao · Export sales workspace for macOS

![Xunmao](showcase/cover.svg)

[简体中文](README.md) · [Architecture & roadmap · 中文](DEVELOPMENT.md) · [Checks](https://github.com/wenjun-uni/xunmao/actions/workflows/checks.yml) · [Watch demo](showcase/demo.gif) · [Releases](https://github.com/wenjun-uni/xunmao/releases)

Organize company leads, record conversations and turn an inquiry into an English PDF quotation. A Swift and WebKit shell hosts a React and TypeScript interface.

![Xunmao · Sample session](showcase/preview.png)

<details>
<summary>View the walkthrough</summary>

Estimate a quote and its margin using a fictional inquiry and a local test bridge.

![View the walkthrough](showcase/demo.gif)

</details>

## Build on your Mac

Use an Apple silicon Mac running macOS 13 or later, Xcode Command Line Tools, Node.js 22 and npm. Work in a local folder outside cloud sync.

```sh
npm ci
npm run build
open "build/寻贸.app"
```

The build is signed locally and has no Apple notarization. Manual entry and quoting work without a model. Optional local chat uses Ollama at `127.0.0.1:11434` with a model such as `qwen3:4b`.

## Try a quote

Preview the furniture example, then enter a fictional inquiry. Check quantity, unit price, currency, extra charges and target margin before previewing the PDF. Review company matches yourself and honor do-not-contact flags. The app does not send emails, take payments or confirm orders.

Customer records and drafts are unencrypted JSON in `$HOME/Library/Application Support/XunMao/`. Keep that directory and exports private. Online discovery may send search terms to external providers. Use `npm test` with Google Chrome installed to exercise the UI against simulated native services.

## Sources

The adapted [GeoNames cities15000](https://www.geonames.org/) table uses [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The map uses Natural Earth. Discovery uses Overture Maps and Wikidata. See [third-party notices](ThirdPartyNotices.txt) and the in-app guide.

## Related projects

[CatalogLink](https://github.com/wenjun-uni/cataloglink) · [GoodJob CRM Tools](https://github.com/wenjun-uni/goodjob-crm-tools) · [All projects](https://github.com/wenjun-uni/wenjun-uni)

## License

[MIT](LICENSE) applies to the original code contributed here. Upstream code, third-party data, assets and trademarks retain their own terms. The earlier ISC grant remains in effect for the code it covered.
