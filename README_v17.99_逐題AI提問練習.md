# v17.99 逐題 AI 提問教學整合

## 替換檔案
- shared/film-prompt-adventure.html
- shared/educase-film.html（只更新 AI 頁版本網址與入口說明）

## 操作
1. 學生先在當題原本唯一的大框寫自己的想法。
2. 展開「AI 小教練」，選擇 AI 協助方向及拍攝限制。
3. 按「看看我的提問詞怎麼寫」，查看可修改的提問詞，再複製到教師允許的 AI 服務。此站不會自行呼叫任何 AI API。
4. 學生自行閱讀、判斷建議，再回到原來的答案框改寫。反思欄為選填。
5. 依原流程按「儲存目前企畫」，Firebase 回讀確認後才顯示成功；正式星星條件保持不變。

## 資料與安全
- 仍使用 filmPrep / FP_GUIDED 的 extra.guidedPlan；另加入 aiPractice 以保留每題提問詞及反思，不新增集合、不變更 Firebase 規則。
- 舊的企畫 fields 和 FP_PROMPT1～FP_PROMPT5 星星代碼不變。
- 沒有實際教師/學生帳號可在此驗證 Firebase；正式網站尚未部署。
- 不要在外部 AI 工具輸入同學真實姓名、帳號或聯絡資料。
