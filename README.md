# 違停檢舉輔助系統（parking-report-helper）

在人行道或斑馬線上看到違停的汽車，拍完照之後 1 分鐘內就能把檢舉準備好，最後由本人在官方網站送出。

> 狀態：**私人測試中（v0.3.5）**。測試版說明見 [prototype/README.md](prototype/README.md)；每一版改了什麼見 [CHANGELOG.md](CHANGELOG.md)（發布紀錄）。

## 文件

| 文件 | 內容 |
|---|---|
| [docs/planning/](docs/planning/README.md) | **最新完整規劃（2026-12-16）**：需求詢問、專案盤點、多組規則、判斷標準、五輪迭代、最終規劃（75 項任務），每一步都能用 `node scripts/verify-planning.mjs` 驗證 |
| [docs/PLAN.md](docs/PLAN.md) | 最初的規劃設計書（部分已被 docs/planning 取代） |
| [docs/RESEARCH.md](docs/RESEARCH.md) | 研究彙整：法規、各縣市檢舉系統、競品、技術選項，附來源 |
| [docs/PROPOSAL-v0.2.md](docs/PROPOSAL-v0.2.md) | 第二版改善提案：測試回饋、定位問題的兩條路、新介面設計、完整功能清單 |

## 核心原則

- **最後由本人送出**：不代送、不繞過驗證碼、不自動點認證信。
- **隱私優先**：個人資料和照片只存在使用者手機，伺服器不保存。
- **有效檢舉**：只引導可以檢舉的違規，送出前先檢查證據夠不夠。

## 致謝

各縣市檢舉網站規格參考 [iroowu/traffic-violation-reporter](https://github.com/iroowu/traffic-violation-reporter)（MIT 授權）。
