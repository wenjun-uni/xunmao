import fs from "node:fs";
const names = new Intl.DisplayNames(["zh-CN"], { type: "region" });
const en = new Intl.DisplayNames(["en"], { type: "region" });
const cities = {};
for (const line of fs
  .readFileSync("discovery-test/cities.tsv", "utf8")
  .split("\n")) {
  const [code, lat, lon, id, text] = line.split("\t");
  if (!text || !code.match(/^[A-Z]{2}$/)) continue;
  const [name] = text.split(",");
  if (!cities[code]) cities[code] = [];
  if (cities[code].length < 3 && !cities[code].includes(name))
    cities[code].push(name);
}
const regions = Object.keys(cities).map((code) => [
  code,
  code === "AE" ? "阿联酋" : names.of(code),
  en.of(code),
  ...cities[code],
]);
fs.writeFileSync(
  "ui/regions.ts",
  "// Derived from GeoNames cities15000, CC BY 4.0. See cities.tsv for attribution.\nexport const regions:string[][]=" +
    JSON.stringify(regions),
);
console.log(
  regions.length,
  regions.filter((r) =>
    ["GB", "US", "AE", "DE", "MX", "HK", "SG", "PH", "NL"].includes(r[0]),
  ),
);
