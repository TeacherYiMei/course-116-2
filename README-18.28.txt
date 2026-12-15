V18.28 累計修復版（包含 V18.27 的 10 個網站／後端檔）
一、已定位：原版讀取雲端 TXT 和選取新 TXT 各自 renderEstimate，造成兩份不同分數。新版學生僅有一份不計分的格式／分工檢查；AI 評分在上傳後、排演及正式送審前。以單一容器隔離重複載入。教師原有正式成績不改動。
二、先在 GitHub 專案根目錄覆蓋 ZIP 中對應 shared/、11602/、teacher.html。不要把 ZIP 或外層資料夾當成網頁。GitHub Pages 完成後，Ctrl+F5；微電影入口兩張額外主題卡下方應看到「網站教材版本 V18.28」，評分區應看到「評分介面 V18.28」。若未看到，檢查 Pages 發布分支／目錄與實際使用網址。提示詞獨立頁面 shared/film-prompt-workshop.html，#bank 直接呈現 18 組；素材共享頁面 shared/film-materials.html。
三、AI 後端必須另外部署：將 functions/index.js 覆蓋本機 Firebase 專案，保留現有 package.json 及 firebase.json。原 ZIP .firebaserc 預設 course115-python，先確認實際專案相符。於專案根目錄：
 firebase deploy --project course115-python --only functions:reviewFilmScript,functions:submitReviewedFilmScript
 若尚未配置 OPENAI_API_KEY，使用 firebase functions:secrets:set OPENAI_API_KEY --project course115-python；不要把金鑰貼到聊天、GitHub 或網頁。部署後再測試一次，不要反覆耗用每日三次額度。
 若仍失敗，執行 firebase functions:log --project course115-python --only reviewFilmScript，或 Firebase Console > Functions > reviewFilmScript > Logs。查看相應時間的錯誤，分享前遮蔽學生資料及金鑰。functions/internal 本身不能確定根因。新版會顯示失敗階段或上游 HTTP 狀態（不公開金鑰、劇本或完整錯誤堆疊）。成功回傳 backendVersion 18.28；舊後端會提示部署新版。
 四、Firestore 規則不要用舊 ZIP 全部覆蓋。核對現行 filmScriptUploads、filmScriptAIReviews、filmScriptFeedback、filmScriptSubmissions、filmScriptGrades、materialChecks；參閱 README-timing.txt、README-materials.txt。新版送審只允許後端寫入，AI 評分不得由學生直接寫入。若線上權限不同，須以現行完整規則合併。此次不修改 rules 或學生資料。
 五、驗收：902 第6組既有草稿可讀、選新 TXT 不再出現兩張初評、不填預估秒數不顯示零分；儲存後 AI 成功才顯示逐幕時間、場地與動作。確認教師 Excel、正式送審、原星星。素材庫實際上傳需要教師設定 Drive 權限。
 六、已做三個 JS 語法、HTML 入口與版本引用檢查、後端純評分邏輯合成資料測試（90秒、過短、騎馬類不切實際動作、籃球場）。未連線部署、未真實呼叫 AI、未測試正式學生登入與瀏覽器互動，不能宣稱已修好線上 functions/internal。
