V18.29b 前端修正（雲端後端版本仍為18.29）

此包只更新畫面、教材與自我檢查；沒有修改 Firebase Rules、Functions 或資料。
先備份 GitHub 現有檔案。依照目錄上傳，勿整包放進 shared。
1. shared 內 6 個檔案上傳到 GitHub 的 shared 資料夾。
2. teacher.html、film-release-check.html 放根目錄。
3. 開啟 film-release-check.html，確認9/9。若不一致，核對 V18.29 原更新包尚未部署的其他檔案。
4. 點擊「檢查 AI 連線（不耗評審次數）」。應顯示雲端版本18.29、金鑰存在、草稿存在。此檢查不代表 API 可用。
5. 若仍失敗，先查 filmReviewHealth 與 reviewFilmScript 的雲端日誌，不要重複修改 Firestore Rules。
   firebase functions:log --project course115-python --only filmReviewHealth
   firebase functions:log --project course115-python --only reviewFilmScript

本機以 Chromium 注入完整獨立教材 HTML 測試：18組卡片、分類切換、重新點寶庫恢復18組、選擇籃球場、產生提示詞。
評分頁待評審區以實際渲染函式隔離測試（不是正式 Firebase 帳號測試）。正式 URL、Firebase、AI API 尚未驗證。
