# v18.06｜線上交給老師／收件匣整合修正

## 本次修復
- v18.05 只有入口更新，卻未附上必需的 `film-script-evaluation.js`，造成頁面有說明卻不一定出現送審功能。此次把 v18.04 的送審與教師評分程式一併打包。
- 將上學期第 ③ 步改為醒目的 **「線上繳交給老師（組長操作）」**，學生在同一頁按送審按鈕；第 ④ 步僅供下載 TXT 留存副本，不需再到第三方平台上傳。
- 組長送審後多做一次 Firestore 回讀，確定由同一帳號寫入才提示「Firebase 已收件」。
- 教師端入口改為「三場景劇本收件匣與教師評分」，教師檢視三場景送審快照、四項等第、個人參與、退回、Excel/CSV 匯出及列印。

## 安裝順序與必要檔案
1. 先備份正式 GitHub 網站與 Firebase Console 現正使用的 Firestore Rules。
2. 上傳 ZIP 內的 `shared/educase-film.html`、`shared/film-group-student.js`、`shared/film-script-evaluation.js`、`shared/film-group-teacher.js`、`teacher.html` 至相同路徑。注意：不可只上傳 HTML。
3. **不要直接以整份 firestore.rules 覆蓋線上規則**：請比較後僅合併 `filmScriptSubmissions` 與 `filmScriptGrades` 兩個 match 區塊及 `filmGroupLeader` 函式；在 Firebase Rules Playground 測試再發布。
4. 組長登入 `shared/educase-film.html`，完成三場景導演／拍攝者／演員及至少 25 字的共享劇本文字，在第 ③ 步按「組長線上送交教師」。
5. 看到「✅ Firebase 已收件！」才算成功；教師開 `teacher.html#filmScriptGradeTeacher`，重新讀取收件匣進行評分與退回。
6. 使用另一位組員測試其只能查看送審狀態；再測試教師評分讀回及 Excel 匯出。測試完成後再開放學生使用。

## 與原始「劇本評分系統規劃」的差距（請務必知悉）
- 原討論參考 URL：`https://github.com/su-yung-sheng/course_116/tree/main/ad_studio/script_gate`。
- 原規劃 AI 品質評分滿分 100、達 90 分且三場景與分工及各幕 120 秒合格才顯示「繳交給老師」。**本版尚未串接安全的伺服器端 AI 品質評分；只做三場景結構檢查並提供正式教師評分。不可宣稱已達 AI 90 分門檻。**
- 三幕各 120 秒共至少 360 秒，和目前 280 秒微電影長度不一致。因此本次沒有自動套用這個矛盾的時間門檻；未經調整不得宣稱完整符合原條件。
- 此更新未由我直接部署 GitHub／Firebase，也尚未使用線上學生、教師帳號驗收，正式能否送審須以 Firebase 回讀和教師收件匣實測為準。
- 使用者的原有星星、分組及劇本資料未在更新程式中執行刪除；請先做好備份。
