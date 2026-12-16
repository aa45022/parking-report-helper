# S07｜觀察紀錄 1｜OBS-1

| 欄位 | 內容 |
|---|---|
| 步驟 | S07 / N=17 |
| 角色 | OBS-1 |
| 狀態 | 完成 |
| 日期 | 2026-12-16 |
| 輸入 | `docs/planning/steps/S01-requirements.md`、`docs/planning/steps/S02-audit.md`、`docs/planning/steps/S03-advisor-rules.md`、`docs/planning/steps/S04-reader-1.md`、`docs/planning/steps/S04-reader-2.md`、`docs/planning/steps/S04-reader-3.md`、`docs/planning/steps/S05-judge.md`、`docs/planning/steps/S06-advisor-steps.md`、`docs/planning/steps/S07-check-1.md`、`docs/planning/steps/S07-advisor-review-1.md`、`docs/planning/FORMAT.md`（第 3 節）、`docs/planning/data/manifest.json` |
| 輸出 | `docs/planning/data/observations/OBS-1.json` |
| 子步驟數 | 4 |

## 子步驟紀錄
1. 讀共同說明、`FORMAT.md` 第 3 節的 7 個檢查項目，以及 `manifest.json` 的步驟清單與每個步驟檔的角色。
2. 逐一打開 S01 到 S07 共 10 個步驟檔，核對第一行標題、表格七個欄位的順序與內容、三個二級標題的順序、日期格式與模型名稱。
3. 數每個檔案「子步驟紀錄」底下的編號項目（用 `grep` 與 `awk` 只取該區段），並和表格「子步驟數」比對。
4. 依 `FORMAT.md` 第 5 節的規則計算及格與不及格人數，寫入 `OBS-1.json`，再執行 `node scripts/verify-planning.mjs --step S07` 核對。

## 結果

### 一、逐檔紀錄

| 檔案 | 角色 | 宣告子步驟數 | 實際子步驟數 | 格式 | 及格 |
|---|---|---|---|---|---|
| `steps/S01-requirements.md` | ORCH | 5 | 5 | 符合 | 是 |
| `steps/S02-audit.md` | ORCH | 6 | 6 | 符合 | 是 |
| `steps/S03-advisor-rules.md` | ADV | 7 | 7 | 符合 | 是 |
| `steps/S04-reader-1.md` | IMP-R1 | 4 | 4 | 符合 | 是 |
| `steps/S04-reader-2.md` | IMP-R2 | 3 | 3 | 符合 | 是 |
| `steps/S04-reader-3.md` | IMP-R3 | 4 | 4 | 符合 | 是 |
| `steps/S05-judge.md` | IMP-J | 8 | 8 | 符合 | 是 |
| `steps/S06-advisor-steps.md` | ADV | 5 | 5 | 符合 | 是 |
| `steps/S07-check-1.md` | CHK-1 | 6 | 6 | 符合 | 是 |
| `steps/S07-advisor-review-1.md` | ADV | 6 | 6 | 符合 | 是 |

格式欄的「符合」表示 `FORMAT.md` 第 3 節的 7 個檢查項目全部通過。

### 二、依角色統計

| 角色 | 交的檔案數 | 子步驟總數 | 不及格數 |
|---|---|---|---|
| ORCH | 2 | 11 | 0 |
| ADV | 3 | 18 | 0 |
| IMP-R1 | 1 | 4 | 0 |
| IMP-R2 | 1 | 3 | 0 |
| IMP-R3 | 1 | 4 | 0 |
| IMP-J | 1 | 8 | 0 |
| CHK-1 | 1 | 6 | 0 |
| 合計 | 10 | 54 | 0 |

ADV 的 3 個檔案是 S03、S06 與 S07 的顧問審查。

### 三、不及格名單

無。

### 四、補充

- 不及格檔案數（`fail_count`）為 0。
- 每個步驟檔的第一行、角色代號與步驟編號都和 `manifest.json` 一致，表格中的 N 都是 17。
- 本次沒有發現模型名稱。檔案中出現的「Claude」是指 App 平台與使用者的帳號，不是模型名稱。

## 獨立驗證
1. 打開 `docs/planning/data/observations/OBS-1.json`，確認 `records` 共 10 筆，`fail_count` 為 0。
2. 對每個步驟檔執行 `awk '/^## 子步驟紀錄/{f=1;next} /^## /{f=0} f' <檔案> | grep -cE '^[0-9]+\. '`，結果應等於表格「子步驟數」那一欄。
3. 執行 `node scripts/verify-planning.mjs --step S07`，OBS-1 的各項檢查應全部通過。
