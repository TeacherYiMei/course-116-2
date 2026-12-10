# v18.08｜組長線上送交教師：可上傳 GitHub 的更新檔

## 這個版本解決什麼
- 將真正的 Firebase 線上送審介面放到學生頁面的「最後一步」；下方不再只顯示 TXT 下載。
- TXT 下載移到送審前並註明「副本，不等於送審」。
- 組長送審按鈕會在成功讀取班級分組後出現；未登入、未分組、條件未齊均有提示。
- 送審以 Firebase 寫入並從伺服器回讀成功作為確認，不把下載檔案或本機暫存當交件。
- 三場景各預估至少 90 秒；未完成草稿仍可先保存。教師端可檢視送審快照，五等第評分與匯出。

## 一、上傳 GitHub（保留檔案路徑）
解壓縮後，將以下四個檔案上傳覆蓋到 TeacherYiMei/course-116-2 的同名路徑：
1. shared/educase-film.html
2. shared/film-group-student.js
3. shared/film-script-evaluation.js
4. teacher.html

不要把 ZIP 檔直接上傳當作網站更新；GitHub Pages 不會自行解壓縮。這是以 v18.07 為基礎的完整替換文件（含 v18.06 送審功能）。如果正式網站另有更新，請先對照差異再覆蓋。可先使用測試分支，驗收後再合併 main。

## 二、Firebase（必要，GitHub 更新不會部署 Firestore 規則）
`docs/firestore.rules_參考勿直接覆蓋.txt` 僅供核對，並非要整份直接覆蓋線上規則。
進 Firebase Console 專案 course115-python → Firestore Database → Rules，先備份現有規則。核對並安全合併以下規則後發布：
- filmGroups、filmSeatMemberships 及 contributions 的現有權限
- filmScriptSubmissions 由組長寫入、組員與授課教師可讀
- filmScriptGrades 由授課教師寫入、組員可讀

如果沒有部署這些規則，按送審可能出現 `permission-denied`。切勿開放公開寫入（例如 allow write: if true）。

## 三、現場驗收（使用一組正式帳號）
1. 組長登入：能看到三場景分工及劇本。
2. 未滿 90 秒的場景：仍能儲存草稿，但送審被阻擋並列出原因。
3. 三場每場 >= 90 秒，且導演、拍攝者、演員與場景內容齊備：送審按鈕開放。
4. 點「📤 組長線上送交教師」：Firebase 寫入且從伺服器讀回後，顯示「Firebase 已收件」。
5. 教師登入 teacher.html#filmScriptGradeTeacher：收到該組作品，查看三場景、評分並退回測試。
6. 組員登入：只看到送審狀態和教師回饋，不應擁有送審按鈕。
7. 重新登入、跨設備確認資料仍在。確認原有星星及劇本沒有減少。

## 已知限制
- 90 秒目前檢查的是導演填寫的「預估秒數」，不是影片實長。
- AI 90 分品質評分服務尚未部署；目前採結構完整度檢查 + 教師評分。
- 這份更新檔經過靜態語法與檔案完整性檢查，但尚未以真實 Firebase 教師/學生帳號端到端驗收，GitHub/Firebase 亦未代為部署。
