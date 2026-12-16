# S15｜觀察紀錄 3｜OBS-3

| 欄位 | 內容 |
|---|---|
| 步驟 | S15 / N=17 |
| 角色 | OBS-3 |
| 狀態 | 完成 |
| 日期 | 2026-12-16 |
| 輸入 | `docs/planning/AGENT-BRIEF.md`、`docs/planning/FORMAT.md`（第 3 節）、`docs/planning/data/manifest.json`、`docs/planning/steps/S07-observation-1.md` 與 `docs/planning/steps/S13-observation-2.md`（寫法參考）、以及 S01 到 S15 的 27 個步驟檔（`docs/planning/steps/S01-requirements.md` 至 `docs/planning/steps/S15-advisor-review-3.md`） |
| 輸出 | `docs/planning/data/observations/OBS-3.json` |
| 子步驟數 | 4 |

## 子步驟紀錄
1. 讀共同說明、`FORMAT.md` 第 3 節的 7 個檢查項目，以及 `manifest.json` 的步驟清單與每個步驟檔的角色，並參考 OBS-1、OBS-2 的寫法。
2. 逐一打開 27 個步驟檔，依 7 個檢查項目核對：第一行標題與角色、表格七個欄位的順序與內容、步驟欄的 N、狀態與日期、子步驟編號是否連號、二級標題的順序、有沒有模型名稱。
3. 用 `awk` 只取「子步驟紀錄」區段，用 `grep` 數編號項目，和表格「子步驟數」逐檔比對；再和 OBS-1、OBS-2 的紀錄比對有沒有變化。
4. 結果寫入 `OBS-3.json`，執行 `node scripts/verify-planning.mjs --step S15` 核對。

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
| `steps/S07-observation-1.md` | OBS-1 | 4 | 4 | 符合 | 是 |
| `steps/S08-iteration-1.md` | IMP-E1 | 6 | 6 | 符合 | 是 |
| `steps/S08-score-1.md` | IMP-J | 6 | 6 | 符合 | 是 |
| `steps/S09-iteration-2.md` | IMP-E2 | 6 | 6 | 符合 | 是 |
| `steps/S09-score-2.md` | IMP-J | 7 | 7 | 符合 | 是 |
| `steps/S10-iteration-3.md` | IMP-E3 | 6 | 6 | 符合 | 是 |
| `steps/S10-score-3.md` | IMP-J | 7 | 7 | 符合 | 是 |
| `steps/S11-iteration-4.md` | IMP-E4 | 6 | 6 | 符合 | 是 |
| `steps/S11-score-4.md` | IMP-J | 7 | 7 | 符合 | 是 |
| `steps/S12-iteration-5.md` | IMP-E5 | 6 | 6 | 符合 | 是 |
| `steps/S12-score-5.md` | IMP-J | 7 | 7 | 符合 | 是 |
| `steps/S13-check-2.md` | CHK-2 | 7 | 7 | 符合 | 是 |
| `steps/S13-advisor-review-2.md` | ADV | 6 | 6 | 符合 | 是 |
| `steps/S13-observation-2.md` | OBS-2 | 4 | 4 | 符合 | 是 |
| `steps/S14-final-plan.md` | IMP-F | 8 | 8 | 符合 | 是 |
| `steps/S15-check-3.md` | CHK-3 | 8 | 8 | 符合 | 是 |
| `steps/S15-advisor-review-3.md` | ADV | 6 | 6 | 符合 | 是 |

格式欄的「符合」表示 `FORMAT.md` 第 3 節的 7 個檢查項目全部通過。27 個檔案都及格。本檔（`steps/S15-observation-3.md`）不在這 27 個之內，由本人另外記錄，見「二、依角色統計」的 OBS-3 列。

### 二、依角色統計

| 角色 | 交的檔案數 | 子步驟總數 | 不及格數 |
|---|---|---|---|
| ORCH | 2 | 11 | 0 |
| ADV | 5 | 30 | 0 |
| IMP-R1 | 1 | 4 | 0 |
| IMP-R2 | 1 | 3 | 0 |
| IMP-R3 | 1 | 4 | 0 |
| IMP-J | 6 | 42 | 0 |
| IMP-E1 | 1 | 6 | 0 |
| IMP-E2 | 1 | 6 | 0 |
| IMP-E3 | 1 | 6 | 0 |
| IMP-E4 | 1 | 6 | 0 |
| IMP-E5 | 1 | 6 | 0 |
| IMP-F | 1 | 8 | 0 |
| CHK-1 | 1 | 6 | 0 |
| CHK-2 | 1 | 7 | 0 |
| CHK-3 | 1 | 8 | 0 |
| OBS-1 | 1 | 4 | 0 |
| OBS-2 | 1 | 4 | 0 |
| 合計（27 個檔案） | 27 | 161 | 0 |
| OBS-3（本檔，不在 27 個之內） | 1 | 4 | 0 |

ADV 的 5 個檔案是 S03、S06、S07 的顧問審查、S13 的顧問審查與 S15 的顧問審查。IMP-J 的 6 個檔案是 S05 的規則判斷，以及 S08 到 S12 的每輪評分。

全體子步驟總數：27 個檔案為 161；連同本檔的 4 個子步驟，S01 到 S15 共 28 個步驟檔為 165。

### 三、三次觀察的比較

| 項目 | OBS-1（S07） | OBS-2（S13） | OBS-3（S15） |
|---|---|---|---|
| 檔案數 | 10 | 23 | 27 |
| 子步驟總數 | 54 | 135 | 161 |
| 不及格數 | 0 | 0 | 0 |

- **已記錄的檔案，子步驟數沒有變化。** OBS-1 的 10 筆、OBS-2 的 23 筆中，每個檔案的宣告數、實際數和及格判定，在這次重數後都和前面的紀錄相同。
- **OBS-1 到 OBS-2 新增的 13 個檔案**：`S07-observation-1.md`、S08 到 S12 的迭代與評分各 2 個（共 10 個），以及 `S13-check-2.md`、`S13-advisor-review-2.md`。
- **OBS-2 到 OBS-3 新增的 4 個檔案**：`S13-observation-2.md`（OBS-2 寫的，OBS-2 沒有記錄自己）、`S14-final-plan.md`、`S15-check-3.md`、`S15-advisor-review-3.md`。
- **角色統計的變化**：ADV 從 OBS-1 時的 3 個檔案、18 個子步驟，到 OBS-2 的 4 個、24 個，再到本次的 5 個、30 個。IMP-J 從 1 個檔案、8 個子步驟，變成本次的 6 個、42 個。

### 四、不及格名單

無。

## 獨立驗證
1. 打開 `docs/planning/data/observations/OBS-3.json`，確認 `records` 共 27 筆（不含本檔），`fail_count` 為 0。
2. 對每個步驟檔執行 `awk '/^## 子步驟紀錄/{f=1;next} /^## /{f=0} f' <檔案> | grep -cE '^[0-9]+\. '`，結果應等於表格「子步驟數」那一欄；例如 `steps/S09-score-2.md` 應為 7，`steps/S15-check-3.md` 應為 8。
3. 執行 `node scripts/verify-planning.mjs --step S15`，OBS-3 的各項檢查應全部通過。其中「OBS-3 數的子步驟數和實際相符」與「不及格人數 = 紀錄裡不及格的數量」兩項是驗證程式對 `OBS-3.json` 的主要核對。
4. 驗證程式的「沒有出現模型名稱」一項（對每個步驟檔逐一檢查）應全部通過；這一項的禁用詞表寫在 `scripts/verify-planning.mjs` 的 `FORBIDDEN`。
