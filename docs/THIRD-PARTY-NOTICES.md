# 第三方授權與出處（THIRD-PARTY NOTICES）

本專案用到別人的資料或程式時，在這裡寫明出處與授權。新增任何外部資料或程式前，先在這裡加一筆（不使用 AGPL 授權的東西）。

最後整理：2026-12-16（T55 公開前檢查）

## 一、跟 App 一起發布的資料

| 檔案 | 來源 | 授權 | 我們怎麼用 |
|---|---|---|---|
| `prototype/data/jurisdictions.json` | iroowu/traffic-violation-reporter 的 `references/counties.json`（作者查證日 2026-09-26），再加上本專案 2026-12-16 的查證 | MIT（全文見下方） | 改寫成本專案的欄位格式，加上 site_test、steps、例外路段 |
| `docs/research/iroowu-counties-2026-09-26.json` | iroowu/traffic-violation-reporter 的 `references/counties.json` 原檔（未修改） | MIT（全文見下方） | `scripts/build-counties.mjs` 的輸入 |
| `prototype/data/counties-trial.json` | 由 `scripts/build-counties.mjs` 從上一列與 `channels.json` 產生：18 縣市的網址、欄位、選單原文、提醒 | MIT（衍生自 iroowu） | 18 縣市試用自動填表 |
| `prototype/data/taiwan_towns.geojson` | 內政部國土測繪中心「鄉(鎮、市、區)界線(TWD97經緯度)」1140318 版，取自政府資料開放平臺 https://data.gov.tw/dataset/7441 ；本專案取自 iroowu/traffic-violation-reporter 的簡化版 | 政府資料開放授權條款－第 1 版（需標示出處）；簡化檔來自 MIT 專案 | 從 GPS 離線判斷縣市與鄉鎮市區 |
| `prototype/data/violations.json` | 全國法規資料庫「道路交通管理處罰條例」第 3、7-1、55、56 條（2026-12-16 查證） | 法律條文不受著作權保護（著作權法第 9 條） | 可檢舉判斷、7 天期限、6 分鐘規則 |
| `prototype/data/glossary.json` | 本專案撰寫；法規名詞以全國法規資料庫為準 | 本專案 | App 內名詞表 |
| `prototype/data/channels.json` | 本專案 2026-12-16 讀各縣市官方網站、官方 App 商店頁整理（每筆來源在 `docs/research/official-channels-2026-12-16.json`） | 官方公開資訊的事實整理 | 各縣市本人步驟 |
| `prototype/data/autofill.json`、`copy-only-fields.json` | 本專案撰寫 | 本專案 | 自動填表欄位對照 |

## 二、App 執行時載入的程式與字型（使用者手機上載入，不經本專案的伺服器）

| 項目 | 從哪裡載入 | 授權 |
|---|---|---|
| ExifReader 4.46.0（讀照片拍攝時間與位置） | cdn.jsdelivr.net | MPL-2.0（未修改，直接載入） |
| Noto Sans TC、Overpass、Overpass Mono、Huninn（畫面字型） | fonts.googleapis.com、fonts.gstatic.com | SIL Open Font License 1.1 |

## 三、只在開發電腦上用的工具（不屬於 App、不發布）

| 項目 | 用途 | 授權 |
|---|---|---|
| jsdom 24.1.3 | 自動測試裡模擬瀏覽器 | MIT |
| fake-indexeddb 6.0.0 | 自動測試裡模擬照片資料庫 | Apache-2.0 |
| exifreader 4.46.0（npm） | 自動測試讀照片資訊 | MPL-2.0 |
| Playwright（開發環境已安裝，不在 package.json） | 可讀性量測 `npm run a11y` | Apache-2.0 |

## 四、MIT 授權全文（iroowu/traffic-violation-reporter）

```
MIT License

Copyright (c) 2026 iroowu

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
