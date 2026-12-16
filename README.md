# 違停檢舉輔助系統（parking-report-helper）

在人行道或斑馬線上看到違停的汽車，拍完照之後 1 分鐘內就能把檢舉準備好，最後由本人在官方網站送出。

> 狀態：**私人測試中（v0.10.0）**。測試版說明見 [prototype/README.md](prototype/README.md)；每一版改了什麼見 [CHANGELOG.md](CHANGELOG.md)（發布紀錄）。

## 文件

| 文件 | 內容 |
|---|---|
| [docs/planning/](docs/planning/README.md) | **最新完整規劃（2026-12-16）**：需求詢問、專案盤點、多組規則、判斷標準、五輪迭代、最終規劃（75 項任務），每一步都能用 `node scripts/verify-planning.mjs` 驗證 |
| [docs/OFFICIAL-CHANNELS.md](docs/OFFICIAL-CHANNELS.md) | **各縣市官方檢舉管道**：怎樣做到最少步驟、哪些事一定要本人做、哪些縣市最省事（2026-12-16 研究，附來源） |
| [docs/WEEKLY-TESTS.md](docs/WEEKLY-TESTS.md) | **每週實測清單**（W01～W12）：要在 iPhone 實際操作才能確認的事、固定回報格式、情境目標表 SC1～SC7；沒空就跳過，不擋任何發布 |
| [docs/FEATURES.md](docs/FEATURES.md) | 功能清單（F1～F62），每項標「實機確認日期」或「未實機確認」 |
| [docs/PRINCIPLES-CHECK.md](docs/PRINCIPLES-CHECK.md) | 原則檢查紀錄：每個里程碑開始前、結束後逐條對照 CLAUDE.md 的 15 條原則 |
| [CHANGELOG.md](CHANGELOG.md) | 發布紀錄：每一版改了什麼（白話說明） |
| [docs/A11Y-AUDIT.md](docs/A11Y-AUDIT.md) | 三種外觀可讀性量測紀錄（`npm run a11y`）：對比、按鈕大小、只靠顏色、標籤、200% 放大 |
| [docs/PUBLIC-READINESS.md](docs/PUBLIC-READINESS.md) | 公開前檢查清單：隱私說明與連線、資料授權、沒有真實個資與金鑰、資料各在自己手機、每人自己的 Claude 帳號 |
| [docs/SHARING.md](docs/SHARING.md) | 分享方式與分享條件（成案率 ≥ 80% 且至少 10 件才分享；目前不分享） |
| [docs/lists/](docs/lists/) | 五份清單：不做的事、假設、未解問題、風險、名詞表 |
| [docs/THIRD-PARTY-NOTICES.md](docs/THIRD-PARTY-NOTICES.md) | 第三方資料與程式的出處與授權（含 iroowu 的 MIT 全文） |
| [docs/COUNTY-ROLLOUT.md](docs/COUNTY-ROLLOUT.md) | 其他 20 縣市的開放順序（10 批，確認一個、開一個） |
| [docs/EXTENSIONS.md](docs/EXTENSIONS.md) | 擴充需求：身障車位、併排停車（先不做，需要資料才能做） |
| [docs/PLAN.md](docs/PLAN.md) | 最初的規劃設計書；Cloudflare、PWA、monorepo 的段落都已標「已被 Q18 決定取代」（只加註、不刪除） |
| [docs/RESEARCH.md](docs/RESEARCH.md) | 研究彙整：法規、各縣市檢舉系統、競品、技術選項，附來源 |
| [docs/PROPOSAL-v0.2.md](docs/PROPOSAL-v0.2.md) | 第二版改善提案：測試回饋、定位問題的兩條路、新介面設計、完整功能清單 |

## 核心原則

- **最後由本人送出**：不代送、不繞過驗證碼、不自動點認證信。
- **隱私優先**：個人資料和照片只存在使用者手機，伺服器不保存。
- **有效檢舉**：只引導可以檢舉的違規，送出前先檢查證據夠不夠。

## 致謝

各縣市檢舉網站規格參考 [iroowu/traffic-violation-reporter](https://github.com/iroowu/traffic-violation-reporter)（MIT 授權）。
