116-2 V18.29 整合修復／部署驗收
基礎：您最後上傳的 course-116-2-main(1).zip + V18.28；未使用正式網站或線上 Firebase 內容。不是已完成線上部署的版本。

1. 網站：將本 ZIP 解壓縮，把「網站根目錄」下 shared、11602、teacher.html、film-release-check.html 覆蓋至 GitHub Pages 實際發布的目錄。不要上傳 ZIP 檔或外層資料夾。請確認 Pages 的 branch 與 folder，及 Actions/Pages 的最新部署成功。根目錄應看到 film-release-check.html。
2. 請以原本學生實際使用的網址為準，把路徑改為該網站根目錄/film-release-check.html。此頁要顯示 9/9 個指定檔案完全一致（用 SHA-256 對照，不是只檢查頁面版本文字）。若 404 或不符，先修正部署，勿再反覆 AI 評分。此頁只驗證網站檔案，不驗證 Firebase。
3. 開啟 shared/educase-film.html?v=18.29#plan，五大任務下方應看到素材共享及獨立提示詞教材，以及 V18.29。點選提示詞直接顯示 18 組，原有劇本編寫區另開頁入口保留。素材庫由教師設定 Drive 連結與權限，網站不存影片。
4. Firebase：以本機真正部署使用的專案為準；此 ZIP 的 .firebaserc 預設 course115-python。先備份線上 Firestore 規則；完整規則基於最後 ZIP，包含原有規則、910 歷史別名、素材任務、上傳／評分／回饋、正式送審後端限定。不知道線上是否另有自訂規則，請先核對後才整份發布。將 firestore.rules、functions/index.js 覆蓋至本機 Firebase 專案根目錄的對應位置。保留現有 package.json、firebase.json；若不存在可用本包提供的設定。先部署後端再發布規則，以免舊前端不能正式送審：
 firebase deploy --project course115-python --only functions:reviewFilmScript,functions:submitReviewedFilmScript,functions:filmReviewHealth
 firebase deploy --project course115-python --only firestore:rules
 若尚未設定 OPENAI_API_KEY：firebase functions:secrets:set OPENAI_API_KEY --project course115-python （不要把金鑰貼到網站或聊天）。Functions 部署失敗請先看實際錯誤；金鑰存在不代表 API 可用或有額度。
5. 學生：以原先測試組長登入，先按「檢查 AI 連線（不耗評審次數）」。要顯示雲端版本 18.29、金鑰存在、草稿存在。再進行 AI 評審；成功回傳才顯示時間、五項評分及校園可行性。前端先檢查後端版本，避免舊版評審耗用次數。若仍錯誤：
 firebase functions:log --project course115-python --only reviewFilmScript
 並檢查 filmReviewHealth 日誌；分享前遮蔽姓名、劇本、金鑰等個資。僅 functions/internal 不足以確定根因。
6. 驗收：舊草稿及重新選 TXT 只顯示同一份不計分格式檢查；組長上傳、AI 評分、排演紀錄、正式送審、教師讀取及 Excel、原星星與其他課程皆需線上實測。AI 以台詞等效字數/3.5 秒、非重疊動作等估算；每幕90秒，總分90且可行才交件。籃球場須確認時段，不可行動作需修改。
7. 已完成本機 JavaScript 語法檢查、提示詞頁 Chromium 互動（18 組／切換分類）、入口 HTML 片段檢查、學生評審 UI 合成 Firebase 資料測試（既有草稿及選新檔仍一張檢查、雲端版本、五項評分與時間區）。完整瀏覽器網址被測試環境阻擋；未驗證正式 Pages、登入、規則編譯、Functions、AI API、Drive 或 Excel 線上流程。不可宣稱已修好正式網站。
