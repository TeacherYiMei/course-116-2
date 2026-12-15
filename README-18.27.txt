V18.27 累計修復包（以 2026-12-15 上傳的 course-116-2-main(1).zip 為基礎）
將 ZIP 內目錄對應上傳至 GitHub 專案根目錄；不要把外層資料夾當作新網站。此包已包含素材共享、獨立提示詞及 V18.26 AI 功能，不用再安裝舊包。保留原有學生資料、星星及其他單元。
1. 先部署 functions/index.js 至正確 Firebase 專案：firebase deploy --only functions:reviewFilmScript,functions:submitReviewedFilmScript
2. 核對線上 Firestore 規則：參閱 README-timing.txt。上傳 ZIP 內原始 rules 缺 filmScriptUploads、filmScriptAIReviews、filmScriptFeedback，且舊 submissions 規則允許直接寫入。請勿直接部署舊 rules；需先核對正式規則並禁止學生直接寫入 submissions/AIReviews，再開放新送審。素材權限亦需核對 README-materials.txt。此包刻意不覆蓋規則。
3. 上傳本包前端檔案，等 GitHub Pages 部署成功，再 Ctrl+F5。上學期微電影入口五大任務下可直接看到素材共享及提示詞，場景編輯旁另有教學連結；下學期地圖工作站亦新增素材共享。
4. 素材庫由教師設定每組 Drive 權限及連結，不直接上傳至網站。獨立教材不計正式星星。
5. 檢查 AI 顯示逐幕時間與可行性，測試籃球場需確認、騎馬需修改、修改稿後舊分不能交件。原有評分歷史保留。
靜態檢查通過不代表正式 Firebase 或瀏覽器驗收通過。