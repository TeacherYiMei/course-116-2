116-2 v18.25 校園拍攝可行性（累計包含 v18.23 時間分析）
先閱讀 README-timing.txt 的部署及權限注意事項。
更新 shared/film-script-evaluation.js、shared/educase-film.html、teacher.html，部署 functions/index.js：
firebase deploy --only functions:reviewFilmScript,functions:submitReviewedFilmScript
本版 AI 配分 20/15/25/25/15；教師正式評分維持 25/20/25/30，保留舊成績。Excel 標示 AI 版本與逐幕地點、狀態、分數、原因及建議。
每幕可行性 5 分：地點2、動作道具2、安全1。指定地點可重複。其他或未明、需修改皆不能新送審；需確認允許送教師審閱但不代表獲准拍攝。舊AI結果保留，須以新版重新評審才能新送件。已送審紀錄不刪除。每日3次限制不變。
請確認實際校園環境、校方許可、入鏡同意。AI 不是現場勘查。
驗收：四個指定場地、重複場地、未指定地點、室內場景、不可行動作、需現場確認、舊 AI 分數、Excel 欄位、原有教師成績。未進行正式 Firebase/AI/瀏覽器驗收。

籃球場為第四個候選地點。無體育課且不干擾其他使用者，或經教師確認可於課餘拍攝。AI 一律至少標示需確認（明顯不適合則需修改）；待確認本身不扣分。需確認仍可送教師審閱，不代表獲准拍攝。既有 rubricVersion 3 與評分配分保留，舊評審仍可查看；先前因籃球場被拒的劇本須重評。驗收新增籃球場課餘、時段不明、干擾體育課三種情境。
