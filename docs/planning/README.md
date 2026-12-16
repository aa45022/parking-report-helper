# 完整規劃（2026-12-16 接手）

這個資料夾是「接手專案並做最完整規劃」的全部紀錄。每一步都有自己的檔案，都可以單獨驗證。

## 結果

- **最終規劃**：[steps/S14-final-plan.md](steps/S14-final-plan.md)（14 個里程碑、75 個任務；資料在 [data/final-plan.json](data/final-plan.json)）。
- **最終分數**：92.14（達標門檻 75；7 個門檻全過；格式問題 0）。算法見 [steps/S16-format-review.md](steps/S16-format-review.md)。
- **開工前先處理**：[data/reviews/ADV-3.json](data/reviews/ADV-3.json) 的 `m1_start_items`（14 項，其中 2 項要在 T01 動工前改）。
- **最大的剩餘風險**：臺北、桃園官方網站還沒實測，要靠第一週的每週實測清單。
- **驗證**：562 項檢查全部通過（[steps/S17-verification.md](steps/S17-verification.md)）。

## 怎麼驗證

```bash
node scripts/verify-planning.mjs            # 檢查全部步驟
node scripts/verify-planning.mjs --step S05 # 只檢查一個步驟
```

驗證程式只用 Node 內建功能，不需要安裝套件。它會：

1. 重算步驟數 N，確認步驟清單、編號、角色人數都對。
2. 逐一檢查每個步驟檔的格式（標題、表格欄位、子步驟數與實際條數相符、二級標題、沒有寫模型名稱）。
3. 重算所有數字：權重、每個落差課題的選項總分、每一輪的總分與最弱項、最佳迭代、檢查是否達標、最終分數。
4. 重算 S02 盤點時每個檔案的雜湊值，核對觀察員數的子步驟數。

格式規格見 [FORMAT.md](FORMAT.md)，每位代理收到的共同說明見 [AGENT-BRIEF.md](AGENT-BRIEF.md)。

## 步驟數 N

`N = 迴圈前 7 + 迴圈 5 + 迴圈後 5 = 17`（記在 [data/manifest.json](data/manifest.json)）。

| 步驟 | 內容 | 角色 |
|---|---|---|
| S01 | 需求詢問（45 題，未回答的採建議值） | ORCH |
| S02 | 專案閱讀與盤點 | ORCH |
| S03 | 找規則（含 GitHub 規劃方法研究） | ADV |
| S04 | 讀規則（三位各自獨立） | IMP-R1、IMP-R2、IMP-R3 |
| S05 | 規則判斷：定案規則集、判斷標準、落差課題評分 | IMP-J |
| S06 | 延伸步驟建議 | ADV |
| S07 | CHECK-1：規則階段是否達標＋顧問審查＋觀察紀錄 | CHK-1、ADV、OBS-1 |
| S08–S12 | 迭代 1–5：執行一輪規劃，再評分、找最弱項 | IMP-E1～E5、IMP-J |
| S13 | CHECK-2：選出最佳迭代、確認達標＋顧問審查＋觀察紀錄 | CHK-2、ADV、OBS-2 |
| S14 | 最終規劃：把最佳迭代展開成里程碑與任務 | IMP-F |
| S15 | CHECK-3：最終規劃是否達標＋顧問審查＋觀察紀錄 | CHK-3、ADV、OBS-3 |
| S16 | 格式檢討與最終評分 | ADV |
| S17 | 驗證：N、格式、分數重算 | ORCH |

## 角色

| 代號 | 角色 | 人數 |
|---|---|---|
| ORCH | 統籌 | 1 |
| ADV | 顧問 | 1 |
| IMP | 實作（讀規則 3、判斷 1、執行 5、最終 1） | 10 |
| CHK | 檢查 | 3 |
| OBS | 觀察（風紀股長：記錄每位的步驟數與不及格） | 3 |

依系統規定，上傳到 GitHub 的檔案不寫模型名稱；每個角色用哪個模型，記在對話紀錄裡。
