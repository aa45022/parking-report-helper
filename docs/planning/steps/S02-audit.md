# S02｜專案閱讀與盤點｜ORCH

| 欄位 | 內容 |
|---|---|
| 步驟 | S02 / N=17 |
| 角色 | ORCH |
| 狀態 | 完成 |
| 日期 | 2026-12-16 |
| 輸入 | repo 在 commit `46d13f8` 的全部 15 個檔案 |
| 輸出 | `docs/planning/data/audit.json` |
| 子步驟數 | 6 |

## 子步驟紀錄
1. 列出 commit `46d13f8` 的全部 15 個檔案，逐一計算 SHA-256 雜湊值與行數。
2. 讀完 `CLAUDE.md`、`README.md`、`docs/PLAN.md`、`docs/RESEARCH.md`、`docs/PROPOSAL-v0.2.md`、`prototype/README.md`。
3. 讀三份資料檔（縣市規格、違規規則、自動填表對照）並統計內容；讀 `prototype/index.html` 的 19 個區塊與 152 個函式。
4. 把 PLAN.md 的功能 F1–F23 和之後新增的功能 F24–F35，逐一對照程式裡的函式，判定完成、部分或未做。
5. 執行 `npm install` 與 `npm test`，記錄測試結果。
6. 列出缺口，依對「檢舉能不能成功、資料安不安全」的影響分成高、中、低。

## 結果

### 功能狀態：完成 20、部分 10、未做 5（共 35 項）

| 編號 | 功能 | 狀態 | 程式裡的證據 |
|---|---|---|---|
| F1 | 個人資料（只填一次、可加密、可不存身分證、可備份） | 完成 | persistProfile()、sealProfile()、meProfile() |
| F2 | 可檢舉判斷器（三題判斷） | 完成 | verdict()、step1()、data/violations.json |
| F3 | App 內相機 | 部分 | openCamera() 用 <input capture>；照片沒有定位 |
| F4 | 相簿匯入（讀時間與 GPS） | 完成 | readMeta()（ExifReader 4.46.0） |
| F5 | 3 分鐘計時器 | 完成 | timerCard()、startTimer() |
| F6 | 地點判讀 | 部分 | locateTown() 離線界線、applyLocText()、applyAi() 門牌；沒有路名查詢服務 |
| F7 | 管轄判斷 | 部分 | jurOf() 只到縣市；臺北中正、文山一區二區要使用者自選 |
| F8 | 車牌辨識 | 完成 | runAi()：用使用者自己的 Claude 判讀（取代原規劃的手機模型） |
| F9 | 證據檢查 | 完成 | evidenceAuto()、refreshTicket() |
| F10 | 違規事實說明產生 | 完成 | buildDesc() |
| F11 | 送出清單與一鍵複製、逐欄複製 | 完成 | submitFields()、copyRow()、focusMode() |
| F12 | 照片準備（JPEG、英數檔名） | 部分 | exportable()、photoFilename()；沒有依縣市檢查檔案大小上限 |
| F13 | 案件管理 | 完成 | renderRecords()、statusPill() |
| F14 | 重複檢舉防呆 | 完成 | duplicateWarning() |
| F15 | 行事曆提醒 | 部分 | Google 日曆連結；.ics 不在下載允許清單 |
| F16 | 自動填表 | 部分 | prototype/autofill.js 書籤＋autofillPayload()；只在模擬表單測過 |
| F17 | 全台 22 縣市規格 | 部分 | data/jurisdictions.json：2 縣市有欄位、20 縣市只有網址 |
| F18 | 批次模式 | 未做 | — |
| F19 | 身障車位、併排停車 | 未做 | — |
| F20 | 官方網站改版偵測 | 未做 | — |
| F21 | 原生 App | 未做 | — |
| F22 | 個人統計與熱點 | 部分 | monthStats()、hotspots()；沒有公開熱點地圖 |
| F23 | 動態違規（不停讓行人） | 未做 | — |
| F24 | 三種外觀切換 | 完成 | applySkin()、meSkin() |
| F25 | 照片存在 App 與雲端備份（ZIP） | 完成 | PhotoDB、makeZip()、savePhotosZip() |
| F26 | 自動上鎖時間可調 | 完成 | LOCK_OPTIONS、visibilitychange 事件 |
| F27 | 法規小幫手 | 完成 | meAsk() |
| F28 | 熱點陳情信 | 完成 | writeLetter() |
| F29 | 照片定位檢查與相簿位置提醒 | 完成 | gpsDiagnosis()、meTest() |
| F30 | 一鍵定位捷徑 | 部分 | meShortcut()、parsePasted()；捷徑建立步驟未經實機確認 |
| F31 | 門牌讀地址 | 部分 | SLOT_ROLES 的 landmark、applyAi() 的 county_text；未經實機確認 |
| F32 | Face ID 能力檢查 | 完成 | biometricCheck()（只讀取能力） |
| F33 | 備份、還原、全部清除 | 完成 | meBackup() |
| F34 | CSV 匯出 | 完成 | exportCsv() |
| F35 | 範例案件 | 完成 | loadSample() |

### 缺口：高 3、中 8、低 4（共 15 項）

| 編號 | 缺口 | 影響 |
|---|---|---|
| A01 | App 完整流程的自動測試沒有放進 repo；上一個雲端環境重置後已遺失，現在只剩自動填表的 3 個測試。 | 高 |
| A02 | 自動填表與欄位規格沒有在臺北、桃園官方網站實際測過。 | 高 |
| A03 | 桃園第二步表單（違規內容、上傳限制）的欄位仍然未知。 | 高 |
| A04 | docs/PLAN.md 的架構（Cloudflare、PWA、monorepo）與「不用其他網站服務」的決定衝突，文件沒有更新。 | 中 |
| A05 | 法規與縣市規格最後查證日是 2026-10-17；依每季查核規則，2027-01-17 前要重新查證，第 56 條修正後的款次也待核對。 | 中 |
| A06 | 22 縣市中只有 2 個有欄位規格，其他 20 個只有網址。 | 中 |
| A07 | App 內相機、一鍵定位捷徑、門牌讀地址都還沒有實機回報結果。 | 中 |
| A08 | prototype/index.html 是 2,350 行的單一檔案；之前拆開的原始碼在舊環境已遺失，修改與測試不方便。 | 中 |
| A09 | 成案率等成效指標沒有資料，也沒有固定的回報流程。 | 中 |
| A10 | 臺北中正、文山的一區二區屬於分局轄區，App 只能提示使用者自己選。 | 中 |
| A11 | Claude App 內頁面資料的保存期限未知，目前只靠使用者手動備份。 | 中 |
| A12 | README 的狀態寫 v0.3，實際是 v0.3.4。 | 低 |
| A13 | 照片沒有依各縣市的檔案大小上限檢查（例如臺北 5 檔 80MB、雲林單檔 20MB）。 | 低 |
| A14 | 行事曆只能用 Google 日曆連結，外部連結在 Claude 頁面有時打不開。 | 低 |
| A15 | 無障礙（WCAG 2.2 AA）沒有做正式檢查，三種外觀的文字對比沒有量測。 | 低 |

### 其他事實

- 測試：`npm test`，3 項全部通過（2026-12-16）。
- App 會送給 Claude 的內容只有 3 處：判讀照片、陳情信（地點與日期）、法規小幫手。都不含個人資料。
- App 連到的外部主機：fonts.googleapis.com、fonts.gstatic.com、cdn.jsdelivr.net、maps.apple.com（連結）、www.google.com（連結）、calendar.google.com（連結）。
- 手機裡的儲存位置：localStorage（prh.profile.v1、prh.cases.v1、prh.places.v1、prh.settings.v1）與 IndexedDB（prh-photos）。
- 已發布的測試版：https://claude.ai/artifact/1etj4kg6yARfBafwF58MDA （v0.3.4）。

### 檔案雜湊值

| 檔案 | 行數 | SHA-256（前 16 碼） |
|---|---|---|
| `.gitignore` | 2 | `6c7d15d2ab1a0b51` |
| `CLAUDE.md` | 20 | `e57ce28fff4b2974` |
| `README.md` | 23 | `d50bc9c7f7e4615a` |
| `docs/PLAN.md` | 836 | `8bb867bc0e5dee7d` |
| `docs/PROPOSAL-v0.2.md` | 234 | `ba1887cbd1582af2` |
| `docs/RESEARCH.md` | 207 | `0a3823875a39b8c0` |
| `package.json` | 11 | `5700e7ed17b4f062` |
| `prototype/README.md` | 50 | `5db5d732a1bc062a` |
| `prototype/autofill.js` | 269 | `59ceabd31c5bea9e` |
| `prototype/data/autofill.json` | 24 | `c6c576a426ebca83` |
| `prototype/data/jurisdictions.json` | 135 | `b62980a367cb52b9` |
| `prototype/data/taiwan_towns.geojson` | 1 | `7514d70141520a40` |
| `prototype/data/violations.json` | 66 | `b4df494f2a5a8021` |
| `prototype/index.html` | 2350 | `3a93670312cb127b` |
| `prototype/tests/autofill.test.js` | 71 | `c5ce1af86ff533b2` |

## 獨立驗證

1. 執行 `git show 46d13f8:prototype/index.html | sha256sum`，結果的前 16 碼要和上表 `prototype/index.html` 那一列相同；其他檔案同理。
2. 打開 `prototype/index.html` 搜尋表中「程式裡的證據」列出的函式名稱，確認存在。
3. 執行 `npm install && npm test`，應該顯示 3 項全部通過。
4. 執行 `node scripts/verify-planning.mjs --step S02`，程式會自己重算 15 個檔案的雜湊值和行數，並核對功能統計。
