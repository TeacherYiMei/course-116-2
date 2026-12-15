116-2 劇本 AI 時間分析 v18.23（增量更新）
基礎：course-116-2-main (5).zip + 素材共享更新 + 獨立提示詞整合版；不含取消的內嵌提示詞版。
1. 在 GitHub 專案根目錄覆蓋 shared/film-script-evaluation.js、shared/educase-film.html、teacher.html；前兩次更新須已安裝。
2. 將 functions/index.js 覆蓋到本機 Firebase 專案。先核對 firebase use 指向正確專案，已有 OPENAI_API_KEY 的情況下執行：
   firebase deploy --only functions:reviewFilmScript,functions:submitReviewedFilmScript
   如尚未設定金鑰，先執行 firebase functions:secrets:set OPENAI_API_KEY。不要把金鑰放到 GitHub。
3. Firebase Rules：不要直接用原 ZIP 的舊 rules 覆蓋線上版。請在現行 filmScriptSubmissions match 區塊，把原有 allow create, update 的整條條件換成 allow create, update: if false; 保留 get/list/delete。新版送審由 Admin SDK 的 callable 執行，無需開放學生直接寫入。也應核對其他 wildcard 規則沒有允許學生寫入該集合。請保留現行 filmScriptUploads、filmScriptAIReviews、filmScriptFeedback、filmScriptGrades 規則；AIReviews 必須禁止學生直接寫入。若線上缺少這些規則，先不要開放正式交件，需依線上完整規則合併。原 ZIP 只找到 submissions/grades，不能據此假定線上規則完整。
4. 建議先部署後端、核對規則、再上傳前端，並選一組測試。舊評審資料不刪除，但需新版重新評審才可新送審；舊收件不刪除。每組每日仍最多三次 AI 評審。
5. AI 等效台詞字數為模型估算，後端以3.5字/秒換算；動作、情緒、停頓與轉場由模型估算且不應重疊。時間25分：每幕 floor(6*min(90,秒數)/90)，合計18分，台詞動作4分，節奏3分。正式送審條件：AI >=90、三幕各>=90秒、無刻意拖長、三幕排演回報各>=90秒、分工與內容完整；排演回報並非系統實測。教師正式評分不變。
6. 教師展開小組顯示時間細項與排演回報；Excel 小組與個人分頁新增逐幕時間欄位。歷史AI評分仍可看，缺時間細項顯示舊版提示。AI 分數是建議而非教師正式成績。
7. 驗收：短台詞但填90秒不得自動達標；長台詞／無台詞畫面敘事；修改TXT後舊評審不得交件；未滿90分、任一幕不足90秒、未填排演、非組長均不得送件；確認教師匯出欄位、原劇本與星星仍正常。瀏覽器及實際AI/Firebase 未測試；需要上線驗收。
