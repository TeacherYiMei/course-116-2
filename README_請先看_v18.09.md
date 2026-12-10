# v18.09｜正式上傳收件與四大面向分項初評

## 此次實際做到
- 組長可從網站下載「雲端三場景 TXT」，編輯並回到 **同一交件區**上傳 TXT。
- 上傳檔案會連同內容寫入 Firestore `filmScriptUploads/{groupId}`；教師可以在收件匣下載上傳的文字版本。
- 上傳草稿不需完整，正式送審才檢查 **三個場景都有至少 25 字劇本、導演／拍攝者／演員分工、每場預估 >=90 秒**。
- 上傳後提供「程式分項初評」：連貫性 25、分工 20、時間 25、內容品質的可量化線索 30，顯示得分與欠缺項目。此分數**不是 AI 語意品質評分**，不能視為原規劃的 AI >=90 分憑證。
- 正式送審會用 Firestore writeBatch 同步保存上傳檔狀態及 `filmScriptSubmissions` 送審快照；兩筆讀回成功才顯示「Firebase 已收件」。
- 教師端可查看學生原始 TXT、分項程式初評、正式送審快照、教師四面向五等第評分、個人參與等第、評語、退回及成績匯出。
- 舊星星與 `filmGroups` 原稿不刪除；僅新增獨立 `filmScriptUploads` 集合。

## 與「劇本評分系統規劃」的對照
| 面向 | 分值 | 此版能力 |
|---|---:|---|
| 三場景連貫性 | 25 | 由標題完整、連接語句、主題字數等估算；不能真正判斷劇情好壞 |
| 場景分工完整 | 20 | 讀取導演、攝影、演員，檢查動作與台詞欄位 |
| 時間與節奏 | 25 | 三場每場 >=90 秒；總計 270 秒，280 秒仍是成片目標 |
| 劇本內容品質 | 30 | 字數、場景差異、對話標記與拍攝地點等程式指標；尚非 AI 語意評分 |
| 90 分 AI 門檻 | — | **尚未完成**：須部署安全的伺服器端 AI 評分服務，不能讓學生在瀏覽器自評或偽造 90 分 |
| 教師五等第 | 100 | 四項依 25/20/25/30 分值，A/B/C/D/E 對應 100%/80%/60%/40%/20%；小組 80% + 個人 20% |

## GitHub 部署（只上傳三個網站程式檔）
1. 先備份 GitHub `TeacherYiMei/course-116-2` 中既有版本。
2. 解壓縮後將 `shared/educase-film.html`、`shared/film-script-evaluation.js`、`teacher.html` 覆蓋到相同路徑。
3. `shared/film-group-student.js` 本次未修改；保持現有 v18.08（或相容的新版本），**不要使用舊檔覆蓋**。
4. `docs/Firestore_僅新增此段_請勿覆蓋原規則.txt` 是規則片段，**不要上傳當作網站檔，也不要整份覆蓋 Firebase Rules**。

## Firebase 必做：權限（否則一定可能 permission-denied）
1. 打開 https://console.firebase.google.com/project/course115-python/firestore/rules ，**先備份**線上整份規則。
2. 確認線上已有 `filmGroups`、`filmSeatMemberships`、`filmScriptSubmissions`、`filmScriptGrades` 的規則及函式 `filmGroupLeader(groupId)`。GitHub 有規則，不代表已部署。
3. 將 `docs/Firestore_僅新增此段_請勿覆蓋原規則.txt` 的 `match /filmScriptUploads/{groupId}` 加在 service/cloud.firestore 的 documents match 範圍內；若已存在同名規則要合併，不可重複貼。
4. 點 Firebase Rules「發布」。無法發布或語法錯誤時保留舊規則、回報錯誤訊息。不要放寬成 `allow write: if true`。
5. 只有做完第 1–4 點，GitHub 網站的 TXT 上傳與教師閱讀才可能正常；規則未發布時，介面會清楚指出存取錯誤。

## 現場驗收（至少兩個學生帳號、一個教師帳號）
- A. 組長登入能看到小組編號、下載 TXT、上傳 TXT，畫面列出分項得分和理由；未完成也能儲存草稿。
- B. 缺場景、缺分工、低於 90 秒時，正式送審被阻擋，但草稿仍可改。
- C. 三場完整時，組長送審成功並看到 **Firebase 已收件**。
- D. 同組一般組員不可上傳或正式送審，但可以查看狀態與教師回饋。
- E. 教師端在 `teacher.html#filmScriptGradeTeacher` 能看見新送審、下載學生 TXT、查看初評、正式評分並匯出 CSV/XLSX。
- F. 跨電腦重新登入後仍能讀回上傳紀錄；原有星星、分組和個人劇本未變。
- G. 若 `filmGroups` 或 `filmScriptGrades` 拒絕讀取，其他部分應獨立顯示錯誤，不能錯報「已收件」。

## 尚未支持與注意
- 上傳格式目前為 **TXT**（最大 250KB 且純文字不超過 75,000 字）；Word/PDF 請先轉為 TXT，避免需要尚未部署的 Storage 權限。
- TXT 原文存在 Firestore，老師可下載等同文字內容；不是原始 DOCX/PDF 二進位檔案的備份服務。
- 程式初評在瀏覽器執行、不能防作弊，也無法取代安全的後端 AI 評分。教師會重新計算初評並另外給正式分數。
- **尚未部署** GitHub/Firebase、未進行正式學生與教師帳號的端到端連線驗收。不得宣稱「已在正式網站完成上傳」。
