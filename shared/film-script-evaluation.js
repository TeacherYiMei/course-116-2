/* v18.18 AI review integration. Teacher remains official grader. */
/* v18.15: 顯示組長座號、非組長操作提示與送審步驟；維持原權限。 */
/* v18.17 student-friendly feedback; retains original score and upload logic. */
/* v18.13 integration: TXT upload, procedural preview and Firebase submit; semantic AI scorer not installed. */
/* v18.04 - 微電影三場景送審與教師評分；不變動原有星星與原稿。 */
(async()=>{'use strict';
const studentHost=document.getElementById('filmScriptReview');
const teacherHost=document.getElementById('filmScriptGradeTeacher');
if(!studentHost&&!teacherHost)return;
const make=(tag,parent,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent.appendChild(e);return e};
const button=(parent,text,fn)=>{const b=make('button',parent,text);b.type='button';b.style.cssText='margin:6px;padding:10px 15px;border-radius:9px';b.addEventListener('click',fn);return b};
const notice=(parent,text)=>{const p=make('p',parent,text);p.setAttribute('role','status');return p};
const gradeScale={A:1,B:.8,C:.6,D:.4,E:.2};
const maxScore={continuity:25,assignment:20,timing:25,quality:30};
const gradeValue=(key,level)=>Math.round((maxScore[key]||0)*(gradeScale[level]||0));
const criteria=[['continuity','連貫性：結構、因果、主題（25 分）'],['assignment','場景分工與可執行內容（20 分）'],['timing','三場各至少 90 秒、整體節奏（25 分）'],['quality','主題、創意、台詞、可拍攝性（30 分）']];
const escapeCSV=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
const download=(name,content,mime)=>{const blob=new Blob(['\ufeff',content],{type:mime||'text/plain;charset=utf-8'}),a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000)};
let cfg=window.COURSE115_FIREBASE_CONFIG;if(!cfg?.enabled){(studentHost||teacherHost).textContent='無法連接 Firebase：尚未設定';return;}
let db,auth,fs,authApi;
try{const [app,au,f]=await Promise.all([import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js')]);const a=app.getApps().length?app.getApp():app.initializeApp(cfg);db=f.getFirestore(a);auth=au.getAuth(a);authApi=au;fs=f;}catch(e){(studentHost||teacherHost).textContent='Firebase 載入失敗：'+e.message;return;}
const normalizeScenes=g=>[0,1,2].map(i=>({number:i+1,script:String(g.finalizedScenes?.[i]?.content||g.scenes?.[i]?.content||''),dialogue:String(g.scenes?.[i]?.dialogue||''),director:String(g.scenes?.[i]?.directorSeatNo||''),camera:String(g.scenes?.[i]?.cameraSeatNo||''),actors:Array.isArray(g.scenes?.[i]?.actors)?g.scenes[i].actors:[],durationSeconds:g.scenes?.[i]?.durationSeconds==null?null:Number(g.scenes[i].durationSeconds)}));
function checkGroup(g){const scenes=normalizeScenes(g);const issues=[];scenes.forEach((s,i)=>{if(s.script.trim().length<25)issues.push('場景 '+(i+1)+' 的共享劇本不足 25 字');if(!s.director||!s.camera||!s.actors.length)issues.push('場景 '+(i+1)+' 尚未完成導演、拍攝者與演員分工');if(!Number.isFinite(s.durationSeconds)||s.durationSeconds<90)issues.push('場景 '+(i+1)+' 預估 '+(s.durationSeconds??'未填')+' 秒，須至少 90 秒');});return{scenes,issues,ready:!issues.length};}
function docScript(g){const check=checkGroup(g);return ['微電影三場景劇本','班級：'+g.className+'｜第 '+g.groupLabel+' 組','組長：'+String(g.leaderSeatNo||''),...(g.members||[]).map(m=>'組員：'+m.seatNo+(m.name?' '+m.name:'')),...check.scenes.flatMap((s,i)=>['\n場景 '+(i+1),'導演：'+s.director+'；拍攝者：'+s.camera,'演員：'+s.actors.map(a=>a.seatNo+'（'+a.character+'）').join('、'),'預估時間：'+(s.durationSeconds??'未填')+' 秒','劇本：\n'+s.script,'台詞：\n'+s.dialogue])].join('\n');}

async function contributionExport(gid, label){
 const snap=await fs.getDocs(fs.collection(db,'filmGroups',gid,'contributions'));
 const lines=[];const items=[];
 for(const doc of snap.docs){const d=doc.data();const tasks=Array.isArray(d.tasks)&&d.tasks.length?d.tasks:[d];for(const t of tasks){const body=String(t.content||[t.plot,t.dialogue,t.shots].filter(Boolean).join('\n'));if(body.trim())items.push({scene:String(t.scene||d.scene||''),seat:String(d.seatNo||''),body});}}
 items.sort((a,b)=>a.scene.localeCompare(b.scene,'zh-TW',{numeric:true})||a.seat.localeCompare(b.seat,'zh-TW',{numeric:true}));
 for(const item of items){const m=item.scene.match(/[123一二三]/);lines.push('場景 '+(m?m[0]:item.scene||'未標明'),'組員：'+item.seat+' 號',item.body,'');}
 if(!lines.length)throw Error('尚無組員已存的個人劇本');return {text:lines.join('\n'),label};
}
/* v18.20 unified read-only script export and independent feedback */
function roleSections(text){
 const roles=new Map();let scene='未標明場景',previous='',cue=[];
 for(const line of text.replace(/\r/g,'').split('\n')){
  if(/^\s*(?:場景\s*[123一二三]|第[123一二三][幕場])(?:\s|[：:]|$)/.test(line)){scene=line.trim();previous='';cue=[];continue;}
  const m=line.match(/^\s*([^：:\n]{1,30})[：:]\s*(.+)$/);
  if(!m||/^(班級|組長|組員|導演|拍攝者|演員|預估|時間|劇本|台詞|地點|場景|動作|鏡頭|旁白提示|主題|片名|接話提示|音效|備註|內容|分工|畫面|角色|來源)/.test(m[1].trim())){if(line.trim())cue.push(line);continue;}
  const name=m[1].trim();if(!roles.has(name))roles.set(name,[]);
  roles.get(name).push([scene,previous?'接話提示：'+previous:'',...cue,line].filter(Boolean).join('\n'));previous=line;cue=[];
 }
 return roles;
}
async function loadCombined(gid){
 const snap=await fs.getDocFromServer(fs.doc(db,'filmGroups',gid));if(!snap.exists())throw Error('找不到小組');const g=snap.data();
 const parts=[],warnings=[];const add=(label,text)=>{if(String(text||'').trim()&&!parts.some(p=>p.text.trim()===String(text).trim()))parts.push({label,text:String(text)});};
 if(normalizeScenes(g).some(x=>x.script.trim()||x.dialogue.trim()))add('小組共同劇本',docScript(g));
 if(String(g.sourceText||'').trim())add('小組討論原稿',g.sourceText);
 // Retain scene drafts even when the finalized version differs.
 (g.scenes||[]).forEach((x,i)=>{if(String(x.content||'').trim()&&g.finalizedScenes?.[i]?.content&&x.content!==g.finalizedScenes[i].content)add('場景原稿 '+(i+1),'場景 '+(i+1)+'\n'+x.content);});
 await Promise.all([ (async()=>{try{const u=await fs.getDocFromServer(fs.doc(db,'filmScriptUploads',gid));if(u.exists())add('小組上傳的劇本',u.data().fileText);}catch(e){warnings.push('上傳劇本讀取失敗');}})(), (async()=>{try{const c=await fs.getDocsFromServer(fs.collection(db,'filmGroups',gid,'contributions'));const items=[];for(const d of c.docs){const v=d.data();for(const t of Array.isArray(v.tasks)&&v.tasks.length?v.tasks:[v]){const body=String(t.content||[t.plot,t.dialogue,t.shots].filter(Boolean).join('\n'));if(body.trim())items.push({scene:String(t.scene||v.scene||''),seat:String(v.seatNo||''),body});}}items.sort((a,b)=>a.scene.localeCompare(b.scene,'zh-TW',{numeric:true})||a.seat.localeCompare(b.seat,'zh-TW',{numeric:true}));if(items.length)add('組員編寫內容',items.map(x=>'場景 '+(x.scene.match(/[123一二三]/)?.[0]||'未標明')+'\n組員：'+x.seat+' 號\n'+x.body).join('\n\n'));}catch(e){warnings.push('組員存檔讀取失敗');}})() ]);
 const order=['小組共同劇本','小組討論原稿','小組上傳的劇本','組員編寫內容'];parts.sort((a,b)=>(order.indexOf(a.label)+1||5)-(order.indexOf(b.label)+1||5));
 const label=g.className+'班 第'+g.groupLabel+'組';
 const roles=new Map();for(const part of parts)for(const [name,lines] of roleSections(part.text)){if(!roles.has(name))roles.set(name,[]);roles.get(name).push('【'+part.label+'】\n'+lines.join('\n\n'));}
 const text=[label+'｜完整及角色劇本','依現有存檔整理，不代表已正式送審；不同原稿可能有重複或不同版本。',...warnings,'\n第一部分：完整劇本',...parts.map(x=>'\n【'+x.label+'】\n'+x.text),'\n第二部分：角色劇本（自動辨識，請核對）',...([...roles].map(([name,lines])=>'\n【角色：'+name+'】\n'+lines.join('\n\n'))),...(!roles.size?['尚無可辨識的「角色：台詞」；原稿仍完整保留。']:[])].join('\n');
 return {label,text,has:parts.length>0,warnings};
}
function unifiedScript(parent,gid){
 const status=notice(parent,'');const pre=make('pre',parent);pre.hidden=true;pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;background:#fff;padding:12px;border:1px solid #d4e1eb;border-radius:8px';
 const run=async(action)=>{if(view.disabled)return;view.disabled=save.disabled=print.disabled=true;status.textContent='讀取最新存檔中…';try{const data=await loadCombined(gid);status.textContent=data.warnings.join('；');if(!data.has){status.textContent+=(status.textContent?'；':'')+'目前沒有可讀取的劇本文字';pre.hidden=true;pre.textContent='';return;}if(action==='view'){pre.textContent=data.text;pre.hidden=false;}else if(action==='save'){download(data.label.replace(/[\\/:*?"<>|]/g,'_')+'_完整及角色劇本.txt',data.text);}else{pre.textContent=data.text;pre.hidden=false;const frame=document.createElement('iframe');frame.style.cssText='position:fixed;width:1px;height:1px;opacity:0';document.body.append(frame);const d=frame.contentDocument;d.title='劇本';const st=d.createElement('style');st.textContent='@page{size:A4;margin:15mm}pre{font:14px/1.6 sans-serif;white-space:pre-wrap;overflow-wrap:anywhere}';d.head.append(st);const body=d.createElement('pre');body.textContent=data.text;d.body.append(body);frame.contentWindow.addEventListener('afterprint',()=>frame.remove(),{once:true});frame.contentWindow.focus();frame.contentWindow.print();} }catch(e){status.textContent='讀取失敗：'+(e.code||e.message);}finally{view.disabled=save.disabled=print.disabled=false;}};
 const controls=make('div',parent);parent.insertBefore(controls,status);
 const view=button(controls,'📖 觀看劇本',()=>{if(!pre.hidden){pre.hidden=true;return;}run('view');});const save=button(controls,'📥 下載完整劇本（含角色）',()=>run('save'));const print=button(controls,'列印／PDF',()=>run('print'));
}
let studentFeedbackStop=null;
function feedbackPanel(parent,gid,teacher){
 const box=make('section',parent);box.style.cssText='background:#fff8e8;border:1px solid #e5d1a2;border-radius:12px;padding:12px;margin:12px 0';make('h3',box,'💬 教師回饋');const msg=notice(box,'讀取回饋中…');const ref=fs.doc(db,'filmScriptFeedback',gid);
 const render=d=>{msg.textContent=d?d.status+'｜'+(d.updatedAt?.toDate?.()?.toLocaleString('zh-TW')||'')+'\n'+d.feedback:'目前沒有教師回饋';msg.style.whiteSpace='pre-wrap';};
 if(!teacher){studentFeedbackStop?.();studentFeedbackStop=fs.onSnapshot(ref,s=>{if(box.isConnected)render(s.exists()?s.data():null);},e=>{if(box.isConnected)msg.textContent='暫時無法讀取教師回饋';});return;}
 const select=make('select',box);for(const t of ['需要修改','可以排演','可以拍攝'])make('option',select,t);const input=make('textarea',box);input.rows=4;input.maxLength=4000;input.placeholder='給全組的修改建議…';input.style.cssText='display:block;width:100%;box-sizing:border-box;margin-top:8px';const result=notice(box,'');const save=button(box,'儲存並傳送回饋',async()=>{if(!input.value.trim()){result.textContent='請輸入回饋內容';return;}save.disabled=true;try{const value={groupId:gid,status:select.value,feedback:input.value.trim(),updatedBy:auth.currentUser.uid,updatedAt:fs.serverTimestamp()};await fs.setDoc(ref,value);const check=await fs.getDocFromServer(ref);if(!check.exists()||check.data().feedback!==value.feedback||check.data().status!==value.status)throw Error('回讀未確認');render(check.data());result.textContent='已儲存，全組可查看。';}catch(e){result.textContent='尚未儲存：'+(e.code||e.message);}finally{save.disabled=false;}});save.disabled=true;
 fs.getDocFromServer(ref).then(s=>{const d=s.exists()?s.data():null;render(d);if(d){input.value=d.feedback;select.value=d.status;}save.disabled=false;}).catch(e=>{msg.textContent='無法讀取回饋；請確認已發布新增權限。';});
}

// v18.09：下載 TXT → 上傳同一網站 → 可稽核的初評（非 AI） → 組長正式送審。
const uploadFields=['groupId','className','groupLabel','fileName','fileText','uploadedBy','uploadedAt','status','estimate'];
const roman={'一':1,'二':2,'三':3};
const htmlSafe=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\"':'&quot;'}[c]));
function parseUploadedText(raw){
 const text=String(raw||'').replace(/\r/g,'');
 const parts=text.split(/(?:^|\n)\s*場景\s*([123一二三])(?=\s|[：:]|$)/m);
 const scenes=[0,1,2].map(i=>({number:i+1,script:'',dialogue:'',durationSeconds:null}));
 for(let i=1;i+1<parts.length;i+=2){
  const ix=roman[parts[i]]||Number(parts[i]);if(![1,2,3].includes(ix))continue;
  const block=parts[i+1].trim();
  const matchTime=block.match(/(?:預估時間|預估秒數|時間)\s*[：:]\s*(\d+(?:\.\d+)?)\s*秒?/);
  const matchScript=block.match(/劇本\s*[：:]\s*([\s\S]*?)(?=\n\s*(?:台詞|場景)\s*[：:]|$)/);
  const matchDialogue=block.match(/台詞\s*[：:]\s*([\s\S]*)/);
  scenes[ix-1]={number:ix,script:(matchScript?matchScript[1]:block).trim().slice(0,20000),dialogue:(matchDialogue?matchDialogue[1]:'').trim().slice(0,10000),durationSeconds:matchTime?Number(matchTime[1]):null};
 }
 return {scenes,found:scenes.filter(s=>s.script).length};
}
const countMatches=(text,pattern)=>(String(text||'').match(pattern)||[]).length;
function estimateUploadedScript(g,uploaded){
 const parsed=parseUploadedText(uploaded);
 const groupScenes=normalizeScenes(g);
 const scenes=parsed.scenes;
 const findings=[];
 // 四大類依原始劇本評分規劃；所有分數均為可重現的「程式初步估計」，非 AI 語意品質評分。
 const complete=scenes.filter(s=>s.script.length>=25).length;
 const continuityStructure=complete===3?10:Math.round(10*complete/3);
 const joined=scenes.map(s=>s.script).join('\n');
 const transition=countMatches(joined,/因此|所以|接著|後來|最後|結果|卻|但是|於是|發現|決定|為了|因為/g);
 const cause=Math.min(10,transition*2);
 const theme=joined.length>120?5:joined.length>50?3:0;
 const continuity=continuityStructure+cause+theme;
 const director=groupScenes.filter(s=>s.director).length;
 const camera=groupScenes.filter(s=>s.camera).length;
 const actor=groupScenes.filter(s=>s.actors.length).length;
 const roles=director+camera+actor;
 const rolePoints=roles; // 3場*3職 = 9
 const actionPoints=Math.min(9,scenes.reduce((a,s)=>a+(s.script.length>=25?1:0)+(s.dialogue.length>=10?1:0)+(s.script.length>=75?1:0),0));
 const location=countMatches(joined,/教室|走廊|校園|操場|圖書館|樓梯|門口|禮堂|公園|地點|場景|會議室/g);
 const locationPoints=Math.min(2,location);
 const assignment=rolePoints+actionPoints+locationPoints;
 const durationPoints=groupScenes.reduce((sum,s,i)=>{const v=scenes[i].durationSeconds??s.durationSeconds;return sum+(Number.isFinite(v)?Math.round(Math.min(90,Math.max(0,v))/90*8):0);},0);
 const totalDuration=groupScenes.reduce((sum,s,i)=>sum+(scenes[i].durationSeconds??(Number.isFinite(s.durationSeconds)?s.durationSeconds:0)),0);
 const pacing=totalDuration>=270&&totalDuration<=360?1:0;
 const timing=durationPoints+pacing;
 const themeQuality=Math.min(8,Math.floor(joined.length/45));
 const uniqueScenes=new Set(scenes.map(s=>s.script.trim().slice(0,50)).filter(Boolean)).size;
 const originality=Math.min(8,uniqueScenes*2+Math.min(2,transition));
 const dialogueQuality=Math.min(8,countMatches(joined+scenes.map(s=>s.dialogue).join('\n'),/[「」：「:]|說|回答|詢問/g));
 const feasibility=Math.min(6,Math.floor(complete*1.5)+(location?2:0));
 const quality=themeQuality+originality+dialogueQuality+feasibility;
 for(const s of scenes)if(s.script.trim().length<25)findings.push(`場景 ${s.number} 劇本文字不足 25 字`);
 for(let i=0;i<3;i++){
  const s=groupScenes[i],v=scenes[i].durationSeconds??s.durationSeconds;
  if(!s.director||!s.camera||!s.actors.length)findings.push(`場景 ${i+1} 缺少導演／拍攝者／演員分工`);
  if(!Number.isFinite(v)||v<90)findings.push(`場景 ${i+1} 預估秒數不足 90 秒`);
 }
 if(parsed.found!==3)findings.unshift('上傳檔案沒有辨識出完整三個「場景 1／2／3」段落，請使用網站下載的三場景 TXT。');
 const details={continuity:{score:continuity,max:25,parts:{structure:continuityStructure,causality:cause,theme}},assignment:{score:assignment,max:20,parts:{roles:rolePoints,actions:actionPoints,location:locationPoints}},timing:{score:timing,max:25,parts:{scenes:durationPoints,pacing}},quality:{score:quality,max:30,parts:{theme:themeQuality,originality,dialogue:dialogueQuality,feasibility}}};
 const score=continuity+assignment+timing+quality;
 return {score,details,findings,ready:findings.length===0,scenes,uploadScenesFound:parsed.found};
}
function renderEstimate(parent,estimate,mode='student'){
 const box=make('section',parent);
 box.style.cssText='padding:18px;border:2px solid #b8d7f5;border-radius:18px;margin:14px 0;background:linear-gradient(135deg,#f0f7ff,#faf7ff);color:#314361';
 if(mode==='teacher'){
  make('h4',box,'📊 程式結構初評 '+estimate.score+'/100（非 AI 語意評分）');
  for(const [k,label] of [['continuity','三場景連貫性'],['assignment','分工完整'],['timing','時間安排'],['quality','內容品質文字指標']])
   make('p',box,label+'：'+estimate.details[k].score+'/'+estimate.details[k].max);
  make('p',box,'提醒：這是規則式文字及欄位檢查，不等於 AI 已審核內容品質；仍須由教師評閱。');
  estimate.findings.forEach(issue=>make('p',box,'⚠️ '+issue));
  return box;
 }
 make('h3',box,'🎬 我的劇本挑戰回饋');
 const headline=make('div',box);
 headline.style.cssText='display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:10px 0 16px';
 const score=make('strong',headline,estimate.score+' / 100');
 score.style.cssText='font-size:34px;color:#514da1';
 const state=make('span',headline,estimate.ready?'🎉 三場景必要項目已完成！':'🌱 劇本正在進步中，還有 '+estimate.findings.length+' 項可以加強');
 state.style.cssText='font-weight:750;color:#42627c';
 make('p',box,'這是「劇本完成度」參考分數，會幫你找出還缺少的內容；故事是否精彩，仍要由老師閱讀後評分。');
 const labels=[['continuity','📖 故事連貫','三場景是否有開端、發展與結尾'],['assignment','🎥 分工與細節','導演、攝影、演員及畫面是否清楚'],['timing','⏱️ 演出時間','每一幕至少 90 秒'],['quality','✨ 故事表達','劇情、台詞與拍攝內容是否充實']];
 const grid=make('div',box);grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px';
 labels.forEach(([key,title,desc])=>{
  const d=estimate.details[key];const tile=make('div',grid);
  tile.style.cssText='background:white;border:1px solid #dbe5f5;border-radius:13px;padding:12px';
  const line=make('div',tile);line.style.cssText='display:flex;justify-content:space-between;gap:8px;align-items:center';
  make('strong',line,title);make('strong',line,d.score+' / '+d.max);
  const bar=make('div',tile);bar.style.cssText='height:9px;background:#e8eef9;border-radius:9px;overflow:hidden;margin:8px 0';
  const fill=make('div',bar);fill.style.cssText='height:100%;border-radius:9px;background:#7974c9;width:'+Math.max(0,Math.min(100,d.score/d.max*100))+'%';
  const p=make('p',tile,desc);p.style.cssText='font-size:13px;color:#63718b;margin:0';
 });
 const todo=make('div',box);todo.style.cssText='background:#fffdf3;border:1px solid #f0e1b8;border-radius:13px;padding:12px;margin-top:14px';
 make('h4',todo,estimate.findings.length?'🧩 下一步：先完成這些小任務':'✅ 必要項目都完成了！');
 const friendly=issue=>{
  const n=(issue.match(/場景\s*([123])/)||[])[1];
  if(issue.includes('不足 25 字'))return '第 '+n+' 幕：再補充人物做了什麼、發生什麼事，讓劇情更完整。';
  if(issue.includes('缺少導演'))return '第 '+n+' 幕：請小組確認導演、攝影與演員的分工。';
  if(issue.includes('不足 90 秒'))return '第 '+n+' 幕：和組員試著排演，補上動作或對話，並填入至少 90 秒的預估時間。';
  if(issue.includes('沒有辨識出完整三個'))return '請使用網站下載的三場景 TXT 範本，保留「場景 1、2、3」標題，再填入劇本。';
  return issue;
 };
 if(estimate.findings.length){
  const list=make('ol',todo);list.style.cssText='padding-left:22px;margin:6px 0';
  estimate.findings.forEach(issue=>{const li=make('li',list,friendly(issue));li.style.margin='8px 0';});
 } else make('p',todo,'可以請組長確認上傳的是最新劇本，再按「正式送交教師」。');
 const tip=make('p',box,'💾 還沒寫完也可以先上傳並儲存草稿；完成以上任務後，再請組長正式送交老師。');
 tip.style.cssText='font-weight:700;color:#286d65;margin:12px 0 0';
 const note=make('p',box,'※ 這是系統依文字與填寫情況產生的學習提醒，並非 AI 對創意或台詞的正式評分。');
 note.style.cssText='font-size:12px;color:#6f7893;margin:8px 0 0';
 return box;
}

async function startStudent(groupId){
 studentFeedbackStop?.();studentFeedbackStop=null;
 studentHost.replaceChildren();make('h3',studentHost,'📤 劇本上傳與評分｜下載 TXT 後直接在這裡交件');
 const state=notice(studentHost,'正在核對登入及小組資料…');
 const user=auth.currentUser;if(!user){state.textContent='🔐 請從闖關地圖使用學生帳號登入。';return;}
 let g;
 try{
  const snap=await fs.getDocFromServer(fs.doc(db,'filmGroups',groupId));
  if(!snap.exists())throw Error('教師尚未建立小組');g=snap.data();
  if(!(g.memberEmails||[]).includes(String(user.email||'').toLowerCase()))throw Error('登入帳號不屬於這個小組');
 }catch(e){state.textContent='❌ 無法讀取小組資料：'+(e.code||e.message)+'。請先確認分組及 Firebase 規則。';return;}
 const email=String(user.email||'').toLowerCase();
 const leader=email==='python1151-'+g.className+'-'+String(g.leaderSeatNo).padStart(2,'0')+'@student.course115.local';
 const leaderSeat=String(g.leaderSeatNo||'').padStart(2,'0');
 const title=make('p',studentHost,'班級 '+g.className+'｜第 '+g.groupLabel+' 組｜組長 '+leaderSeat+' 號｜'+(leader?'✅ 目前登入的是組長，可上傳與送審。':'🔒 目前登入的是組員；只有組長 '+leaderSeat+' 號可上傳及送審。'));
 title.style.cssText='font-weight:700;background:'+(leader?'#e4f8ed':'#fff3d9')+';border-radius:12px;padding:12px;color:#3e465d';
 const intro=make('div',studentHost);intro.style.cssText='background:#e8f7ff;padding:13px;border-radius:10px;margin:10px 0';
 make('p',intro,leader?'① 下載三場景 TXT → ② 選取 TXT → ③ 按「上傳並儲存草稿」→ ④ 完成必要內容後按「正式送交教師」。未完成也能儲存草稿。':'本頁可下載劇本並查看小組進度；請由 '+leaderSeat+' 號組長登入後，在此頁選取 TXT、上傳並正式送審。尚待完成項目不影響儲存草稿。');
 const check=checkGroup(g);
 if(check.issues.length){const d=make('details',studentHost);make('summary',d,'目前共享劇本尚待完成 '+check.issues.length+' 項（點開查看）');check.issues.forEach(x=>make('p',d,'• '+x));}
 button(studentHost,'📥 下載交件用 TXT 範本',()=>download(g.className+'_第'+g.groupLabel+'組_三場景劇本.txt',docScript(g)));
 const uploadRef=fs.doc(db,'filmScriptUploads',groupId),submissionRef=fs.doc(db,'filmScriptSubmissions',groupId);
 const reader=make('section',studentHost);make('h3',reader,'📚 我們的小組劇本');unifiedScript(reader,groupId);feedbackPanel(reader,groupId,false);
 const uploadStatus=notice(studentHost,'');
 let lastUpload=null;
 try{
  const saved=await fs.getDocFromServer(uploadRef);
  if(saved.exists()){
   lastUpload=saved.data();uploadStatus.textContent='📁 已上傳：'+lastUpload.fileName+'｜'+(lastUpload.status||'草稿')+'｜'+(lastUpload.uploadedAt?.toDate?.()?.toLocaleString('zh-TW')||'儲存時間待同步');
   const est=estimateUploadedScript(g,lastUpload.fileText);renderEstimate(studentHost,est);
   button(studentHost,'📄 預覽已上傳檔案',()=>{const pre=make('pre',studentHost,lastUpload.fileText);pre.style.cssText='white-space:pre-wrap;max-height:420px;overflow:auto;padding:12px;background:#fff';});
  }else uploadStatus.textContent='尚未上傳劇本，請組長先下載並確認 TXT。';
 }catch(e){uploadStatus.textContent='⚠️ 無法讀取上傳紀錄：'+(e.code||e.message)+'；可能尚未發布 filmScriptUploads 權限。其他草稿資料未刪除。';}
 let chosenFile=null,chosenText='',chosenEstimate=null;
 if(leader){
  const label=make('label',studentHost,'② 選擇已下載並編輯好的 TXT 劇本');label.style.cssText='display:block;margin:14px 0 4px;font-weight:700';
  const file=make('input',studentHost);file.type='file';file.accept='.txt,text/plain';file.style.cssText='display:block;padding:14px;border:2px dashed #82b5be;width:100%;border-radius:12px';
  const preview=make('div',studentHost);
  file.addEventListener('change',async()=>{preview.replaceChildren();chosenFile=file.files?.[0];chosenText='';chosenEstimate=null;if(!chosenFile)return;
   if(!/\.txt$/i.test(chosenFile.name)||chosenFile.size>250000){make('p',preview,'目前支援 250KB 以內的 TXT；Word/PDF 請先另存為純文字。');return;}
   chosenText=await chosenFile.text();if(chosenText.length>75000){make('p',preview,'劇本文字超過 75,000 字，請精簡後重新上傳。');chosenText='';return;}
   chosenEstimate=estimateUploadedScript(g,chosenText);renderEstimate(preview,chosenEstimate);
   const detail=make('details',preview);make('summary',detail,'預覽此次上傳的劇本');const pre=make('pre',detail,chosenText.slice(0,30000));pre.style.whiteSpace='pre-wrap';
  });
  const savedMsg=notice(studentHost,'');
  button(studentHost,'💾 上傳並儲存草稿（未寫完也可以）',async()=>{
   if(!chosenText||!chosenFile){savedMsg.textContent='先選擇 TXT 檔案。';return;}
   try{
    await fs.setDoc(uploadRef,{groupId,className:String(g.className),groupLabel:String(g.groupLabel),fileName:chosenFile.name.slice(0,120),fileText:chosenText,uploadedBy:user.uid,uploadedAt:fs.serverTimestamp(),status:'草稿',estimate:{score:chosenEstimate.score,details:chosenEstimate.details}});
    const v=await fs.getDocFromServer(uploadRef);
    if(!v.exists()||v.data().fileText!==chosenText)throw Error('雲端回讀結果與上傳內容不一致');
    lastUpload=v.data();savedMsg.textContent='✅ 已保存於 Firebase（草稿），教師端可以核對；這還不算正式送審。';
   }catch(e){savedMsg.textContent='❌ 上傳失敗：'+(e.code||e.message)+'。請檢查 filmScriptUploads 規則；已下載的檔案仍保留。';}
  });
  const submitStatus=notice(studentHost,'');
  button(studentHost,'📤 正式送交教師（由組長送出）',async()=>{
   try{
    const latest=await fs.getDocFromServer(uploadRef);
    if(!latest.exists())throw Error('請先上傳並儲存 TXT 草稿');
    const saved=latest.data();const est=estimateUploadedScript(g,saved.fileText);
    if(!est.ready)throw Error('尚有 '+est.findings.length+' 項必要條件未達成，請先完成劇本與三場景分工。');
    if(!confirm('確認以「'+saved.fileName+'」提交目前三場景劇本給老師？'))return;
    const batch=fs.writeBatch(db);
    batch.set(uploadRef,{...saved,uploadedAt:fs.serverTimestamp(),status:'待教師評閱',estimate:{score:est.score,details:est.details}});
    batch.set(submissionRef,{groupId,className:String(g.className),groupLabel:String(g.groupLabel),submittedBy:user.uid,submittedAt:fs.serverTimestamp(),status:'待教師評閱',scenes:est.scenes.map((x,i)=>({number:i+1,script:x.script,dialogue:x.dialogue,durationSeconds:x.durationSeconds??normalizeScenes(g)[i].durationSeconds}))});
    await batch.commit();
    const [a,b]=await Promise.all([fs.getDocFromServer(uploadRef),fs.getDocFromServer(submissionRef)]);
    if(!a.exists()||a.data().status!=='待教師評閱'||!b.exists()||b.data().submittedBy!==user.uid)throw Error('雲端回讀未確認送審，請重新查詢');
    submitStatus.textContent='✅ Firebase 已收件！教師收件匣已可讀取送審劇本。初評僅供參考，教師另行正式評分。';
   }catch(e){submitStatus.textContent='❌ 未完成正式送審：'+(e.code||e.message);}
  });
 } else {
  const info=make('section',studentHost);
  info.style.cssText='background:#fff8e8;border:1px solid #efdfaa;border-radius:14px;padding:14px;margin:16px 0';
  make('h4',info,'📤 繳交區｜由組長 '+leaderSeat+' 號操作');
  make('p',info,'你現在登入的是一般組員。上傳與正式送審功能並未遺失，但僅組長登入時可操作；請組長使用自己的帳號進入同一頁面。');
  for(const label of ['② 選擇 TXT 劇本（僅組長）','💾 上傳並儲存草稿（僅組長）','📤 正式送交教師（僅組長）']){
   const b=button(info,label,()=>{});b.disabled=true;b.title='請由 '+leaderSeat+' 號組長登入';b.style.cssText='display:block;opacity:.58;cursor:not-allowed;margin:8px 0';
  }
 }
 // v18.18 真正的 AI 語意評審：僅組長可觸發，資料由安全後端讀取；全組可查看。
 const aiPanel=make('section',studentHost);
 aiPanel.style.cssText='margin:18px 0;padding:16px;border:2px solid #aa98d6;border-radius:16px;background:#faf7ff';
 make('h3',aiPanel,'🤖 AI 劇本內容挑戰｜四項評分與三幕建議');
 make('p',aiPanel,'AI 會閱讀已上傳的三幕劇本，針對劇情、分工、時間與內容給出建議分數。分數不是正式學期成績，正式成績由老師確認。');
 const aiStatus=notice(aiPanel,'正在讀取最近一次 AI 評語…');
 const aiResult=make('div',aiPanel);
 function presentAI(d){
  aiResult.replaceChildren();
  if(!d){make('p',aiResult,'目前還沒有 AI 劇本評審紀錄。組長先上傳 TXT 草稿，就能開始挑戰。');return;}
  make('h4',aiResult,'🌟 AI 建議分數：'+d.total+'/100');
  const values=[['continuity','📖 故事連貫',25],['assignment','🎥 分工與拍攝準備',20],['timing','⏱️ 演出時間與節奏',25],['quality','✨ 劇情與台詞品質',30]];
  for(const [k,label,max] of values){const r=d.scores?.[k];if(!r)continue;make('p',aiResult,label+'：'+r.score+'/'+max+'｜'+r.reason);}
  make('h4',aiResult,'🎬 每一幕可以怎麼改');
  for(const scene of d.scenes||[]){const box=make('div',aiResult);box.style.cssText='background:white;border-radius:12px;padding:10px;margin:8px 0';make('strong',box,'第 '+scene.number+' 幕');make('p',box,'做得不錯：'+scene.strength);make('p',box,'下一步：'+scene.suggestion);}
  if(d.summary)make('p',aiResult,'💡 小組下一步：'+d.summary);
  make('p',aiResult,'📌 這是 AI 對目前版本的建議，並非正式教師成績；修改草稿後可再挑戰。');
 }
 async function loadAI(){try{const snap=await fs.getDocFromServer(fs.doc(db,'filmScriptAIReviews',groupId));presentAI(snap.exists()?snap.data():null);aiStatus.textContent=snap.exists()?'✅ 已載入最近一次 AI 評審。':'尚未進行 AI 評審。';}catch(e){aiStatus.textContent='目前無法取得 AI 評審：'+(e.code||e.message)+'。不影響草稿及正式交件。';}}
 if(leader){
  const aiBtn=button(aiPanel,'🤖 讓 AI 閱讀已上傳的劇本並給建議',async()=>{
   aiBtn.disabled=true;aiStatus.textContent='正在檢查雲端草稿並進行內容評審…';
   try{
    const funcs=await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js');
    const fn=funcs.httpsCallable(funcs.getFunctions(auth.app,'asia-east1'),'reviewFilmScript');
    const response=await fn({groupId});presentAI(response.data.review);
    aiStatus.textContent='✅ AI 評審完成，結果已保存在小組雲端，組員和老師都可以查看。';
   }catch(e){aiStatus.textContent='❌ AI 評審尚未完成：'+(e.code||e.message)+'。請確認雲端函式已部署與金鑰已設定。劇本不受影響。';}
   finally{aiBtn.disabled=false;}
  });
  make('p',aiPanel,'💡 AI 審查需要已上傳的 TXT；每組每天最多 3 次，以避免不必要的費用。');
 }else make('p',aiPanel,'👑 請由組長啟動 AI 審查；完成後全組都能閱讀回饋。');
 await loadAI();
 const receipt=notice(studentHost,'');
 try{
  const v=await fs.getDocFromServer(submissionRef);
  receipt.textContent=v.exists()?'📬 教師收件紀錄：'+(v.data().submittedAt?.toDate?.()?.toLocaleString('zh-TW')||'已送審，時間待同步'):'目前尚無正式送審紀錄。';
 }catch(e){receipt.textContent='⚠️ 無法讀取正式收件紀錄：'+(e.code||e.message)+'；請確認 filmScriptSubmissions 已發布權限。';}
 try{
  const grade=await fs.getDocFromServer(fs.doc(db,'filmScriptGrades',groupId));
  if(grade.exists()){
   const d=grade.data();make('p',studentHost,'教師評分：'+d.score+' 分｜'+d.status+'｜評語：'+(d.feedback||'尚無評語'));
  }
 }catch(e){make('p',studentHost,'⚠️ 教師評分讀取受限：'+(e.code||e.message)+'。不影響學生預覽、上傳或送審。');}
 state.textContent='✅ 小組已識別。評分為初步估計，須由教師複核；若上傳或送審顯示權限不足，請檢查 Firestore 線上規則。';
}

async function startTeacher(){teacherHost.replaceChildren();make('h2',teacherHost,'📥 微電影劇本管理');const state=notice(teacherHost,'請先登入教師帳號');const content=make('div',teacherHost);let rows=[];
 async function refresh(){content.replaceChildren();rows=[];state.textContent='正在讀取小組送審資料…';try{const user=auth.currentUser;if(!user)throw Error('請先登入教師帳號');const p=await fs.getDoc(fs.doc(db,'teachers',user.uid));if(!p.exists()||!['teacher','admin'].includes(p.data().role))throw Error('目前沒有教師權限');const profile=p.data();const classes=profile.role==='admin'?null:(profile.classes||[]).map(String);if(classes&&classes.length===0)throw Error('教師尚未設定班級權限');const queries=classes?classes.map(c=>fs.getDocs(fs.query(fs.collection(db,'filmScriptSubmissions'),fs.where('className','==',c)))):[fs.getDocs(fs.collection(db,'filmScriptSubmissions'))];const snaps=await Promise.all(queries);const docs=snaps.flatMap(s=>s.docs).sort((a,b)=>a.data().className.localeCompare(b.data().className)||Number(a.data().groupLabel)-Number(b.data().groupLabel));
 for(const sub of docs){const d=sub.data(),gid=sub.id,groupSnap=await fs.getDoc(fs.doc(db,'filmGroups',gid));if(!groupSnap.exists())continue;const group=groupSnap.data();const gradeSnap=await fs.getDoc(fs.doc(db,'filmScriptGrades',gid));const grade=gradeSnap.exists()?gradeSnap.data():{};
 let uploadData=null,uploadWarning='';
 try{const u=await fs.getDoc(fs.doc(db,'filmScriptUploads',gid));if(u.exists())uploadData=u.data();}catch(e){uploadWarning=e.code||e.message;}

 const card=make('section',content);card.style.cssText='padding:14px;margin:12px 0;border:1px solid #b5d5e3;border-radius:12px;background:white';make('h3',card,d.className+' 班｜第 '+d.groupLabel+' 組｜'+(grade.status||'待評分'));
 if(uploadData){const audit=make('details',card);make('summary',audit,'📁 學生上傳 TXT 與程式初評（非 AI）');
 const calc=estimateUploadedScript(group,uploadData.fileText||'');
 make('p',audit,'檔名：'+uploadData.fileName+'｜程式重新估計：'+calc.score+'/100 分');
 renderEstimate(audit,calc,'teacher');
 button(audit,'⬇️ 下載學生上傳的 TXT',()=>download(uploadData.fileName||'劇本.txt',uploadData.fileText||''));
 const uploadPre=make('pre',audit,(uploadData.fileText||'').slice(0,40000));uploadPre.style.whiteSpace='pre-wrap';}
 if(uploadWarning)make('p',card,'⚠️ 交件檔讀取權限異常：'+uploadWarning+'；仍可查看送審快照並評分。');

 const detail=make('details',card);make('summary',detail,'📖 查看送審三場景快照');(d.scenes||[]).forEach((s,i)=>{make('h4',detail,'場景 '+(i+1));const pre=make('pre',detail,'預估時間：'+(s.durationSeconds??'未填')+' 秒\n劇本：\n'+(s.script||'')+'\n台詞：\n'+(s.dialogue||''));pre.style.whiteSpace='pre-wrap';});
 // v18.18 教師先看 AI 的實際內容建議，再自行決定正式評分。
 const aiCard=make('details',card);make('summary',aiCard,'🤖 檢視 AI 四項評分與逐幕建議（非正式成績）');
 let latestAI=null;
 try{const aiSnap=await fs.getDoc(fs.doc(db,'filmScriptAIReviews',gid));if(aiSnap.exists()){
   latestAI=aiSnap.data();make('h4',aiCard,'AI 建議總分 '+latestAI.total+'/100');
   for(const [key,label] of criteria){const v=latestAI.scores?.[key];if(v)make('p',aiCard,label+'：'+v.score+'｜'+v.reason);}
   for(const x of latestAI.scenes||[]){make('p',aiCard,'第 '+x.number+' 幕｜優點：'+x.strength+'；建議：'+x.suggestion);}
   make('p',aiCard,'整體建議：'+(latestAI.summary||''));
   make('p',aiCard,'教師須閱讀送審劇本，自行確認成績。AI 分數不會自動覆蓋教師評分。');
  }else make('p',aiCard,'這組尚未進行真正 AI 劇本評審，教師仍可自行評分。');
 }catch(e){make('p',aiCard,'AI 評審讀取未成功：'+(e.code||e.message)+'。教師仍可自行評分。');}
 const selects={};criteria.forEach(([key,label])=>{const lab=make('label',card,label+'　');const sel=make('select',lab);for(const k of Object.keys(gradeScale)){const o=make('option',sel,k+'｜'+gradeValue(key,k)+' 分');o.value=k;}sel.value=grade.rubric?.[key]||'C';sel.style.margin='8px';selects[key]=sel;});
 const individualInputs={};const indivBox=make('details',card);make('summary',indivBox,'👥 逐位學生參與等第（個人成績 20 分）');(group.members||[]).forEach(m=>{const seat=String(m.seatNo).padStart(2,'0');const label=make('label',indivBox,seat+' 號 '+(m.name||'')+(m.isLeader?'（組長）':'')+'　');const sel=make('select',label);[['A',20],['B',16],['C',12],['D',8],['E',4]].forEach(([k,n])=>{const o=make('option',sel,k+'｜'+n+' 分');o.value=k;});sel.value=grade.individualGrades?.[seat]||'C';individualInputs[seat]=sel;});
 const label=make('label',card,'教師回饋：');const feedback=make('textarea',label);feedback.value=grade.feedback||'';feedback.rows=3;feedback.style.cssText='display:block;width:100%;padding:10px';
 const individualGrades=()=>Object.fromEntries(Object.entries(individualInputs).map(([k,sel])=>[k,sel.value]));const score=make('p',card,'');const updateScore=()=>score.textContent='小組四項合計：'+criteria.reduce((n,[key])=>n+gradeValue(key,selects[key].value),0)+' / 100 分；個人成績另計（小組占 80%、個人占 20%）';Object.values(selects).forEach(s=>s.onchange=updateScore);updateScore();
 button(card,'💾 儲存教師評分（五等第）',async()=>{try{const rubric=Object.fromEntries(criteria.map(([k])=>[k,selects[k].value]));const total=Object.entries(rubric).reduce((n,[key,k])=>n+gradeValue(key,k),0);await fs.setDoc(fs.doc(db,'filmScriptGrades',gid),{groupId:gid,className:String(d.className),groupLabel:String(d.groupLabel),rubric,individualGrades:individualGrades(),score:total,status:'已評分',feedback:feedback.value.slice(0,2000),gradedBy:user.uid,gradedAt:fs.serverTimestamp()});state.textContent='✅ '+d.className+'班第'+d.groupLabel+'組成績已寫入 Firebase';await refresh();}catch(e){state.textContent='❌ 評分無法儲存：'+(e.code||e.message)}});
 button(card,'↩️ 退回修改',async()=>{try{await fs.setDoc(fs.doc(db,'filmScriptGrades',gid),{groupId:gid,className:String(d.className),groupLabel:String(d.groupLabel),rubric:Object.fromEntries(criteria.map(([k])=>[k,selects[k].value])),score:criteria.reduce((n,[k])=>n+gradeValue(k,selects[k].value),0),individualGrades:individualGrades(),status:'退回修改',feedback:feedback.value.slice(0,2000),gradedBy:user.uid,gradedAt:fs.serverTimestamp()});state.textContent='已退回修改；學生可以查看評語。';await refresh();}catch(e){state.textContent='❌ '+(e.code||e.message)}});
 const memberList=Array.isArray(group.members)?group.members:[];for(const m of memberList)rows.push({className:d.className,groupLabel:d.groupLabel,seatNo:String(m.seatNo).padStart(2,'0'),name:m.name||'',leader:m.isLeader?'組長':'組員',score:grade.score??'',personalGrade:grade.individualGrades?.[String(m.seatNo).padStart(2,'0')]||'',status:grade.status||'待評分',feedback:grade.feedback||'',rubric:grade.rubric||{}});
 }
 state.textContent='已讀取 '+docs.length+' 組送審作品；尚未提交的小組不列入評分清單。';if(!docs.length)make('p',content,'目前沒有已送審作品。請先請組長於學生端「送交教師評閱」。');
 }catch(e){state.textContent='❌ '+(e.code||e.message)}}
 const archive=make('section',teacherHost);teacherHost.insertBefore(archive,state);make('h3',archive,'劇本下載｜包含未送審的小組');const archiveStatus=notice(archive,'正在讀取小組…');const archiveContent=make('div',archive);
 let archiveRequest=0;const archiveButton=button(archive,'🔄 更新小組存檔清單',async()=>{const request=++archiveRequest;archiveContent.replaceChildren();archiveStatus.textContent='正在讀取小組…';try{const u=auth.currentUser;if(!u)throw Error('請先登入');const p=await fs.getDoc(fs.doc(db,'teachers',u.uid));if(!p.exists()||!['teacher','admin'].includes(p.data().role))throw Error('沒有教師權限');const profile=p.data();const classes=(profile.classes||[]).map(String);const col=fs.collection(db,'filmGroups');const queries=profile.role==='admin'?[fs.getDocs(col)]:classes.map(c=>fs.getDocs(fs.query(col,fs.where('className','==',c))));const groups=(await Promise.all(queries)).flatMap(x=>x.docs);if(request!==archiveRequest||!archive.isConnected)return;const selected=document.getElementById('classFilter')?.value||'';const filtered=groups.filter(doc=>!selected||String(doc.data().className)===selected).sort((a,b)=>String(a.data().className).localeCompare(String(b.data().className))||Number(a.data().groupLabel)-Number(b.data().groupLabel));for(const doc of filtered){const g=doc.data(),gid=doc.id;const box=make('details',archiveContent);box.style.cssText='padding:12px;border:1px solid #d4e1eb;border-radius:10px;margin:8px 0';make('summary',box,g.className+' 班 第 '+g.groupLabel+' 組');box.addEventListener('toggle',()=>{if(box.open&&!box.dataset.loaded){box.dataset.loaded='1';unifiedScript(box,gid);feedbackPanel(box,gid,true);}});}archiveStatus.textContent='共 '+filtered.length+' 組｜展開小組即可閱讀、下載及回饋。';}catch(e){archiveStatus.textContent='讀取失敗：'+(e.code||e.message);}});
 document.getElementById('classFilter')?.addEventListener('change',()=>{if(teacherHost.isConnected&&archiveButton.isConnected)archiveButton.click();}); archiveButton.click();
 const grading=make('details',teacherHost);make('summary',grading,'正式送審與教師評分');grading.append(state,content);
 button(grading,'🔄 更新送審與評分資料',refresh);
 button(grading,'📊 匯出成績（Excel XLSX／CSV）',()=>{if(!rows.length){state.textContent='目前沒有資料可匯出';return;}const header=['班級','組別','座號','姓名','身分','連貫性25','分工20','時間25','內容30','小組原始分','小組加權80分','個人等第','個人20分','個人總分','狀態','教師評語'];const lines=[header.join(',')].concat(rows.map(r=>[r.className,r.groupLabel,r.seatNo,r.name,r.leader,...criteria.map(([k])=>r.rubric[k]||''),r.score,r.score===''?'':Math.round(r.score*.8),r.personalGrade,r.personalGrade?({A:20,B:16,C:12,D:8,E:4}[r.personalGrade]):'',r.score===''||!r.personalGrade?'':Math.round(r.score*.8+({A:20,B:16,C:12,D:8,E:4}[r.personalGrade])),r.status,r.feedback].map(escapeCSV).join(',')));if(window.XLSX){const sheetRows=[header,...rows.map(r=>[r.className,r.groupLabel,r.seatNo,r.name,r.leader,...criteria.map(([k])=>r.rubric[k]||''),r.score,r.score===''?'':Math.round(r.score*.8),r.personalGrade,r.personalGrade?({A:20,B:16,C:12,D:8,E:4}[r.personalGrade]):'',r.score===''||!r.personalGrade?'':Math.round(r.score*.8+({A:20,B:16,C:12,D:8,E:4}[r.personalGrade])),r.status,r.feedback])];const workbook=window.XLSX.utils.book_new();window.XLSX.utils.book_append_sheet(workbook,window.XLSX.utils.aoa_to_sheet(sheetRows),'個人成績');window.XLSX.writeFile(workbook,'微電影_劇本評分_明細.xlsx');}else download('微電影_劇本評分_明細.csv',lines.join('\r\n'),'text/csv;charset=utf-8');});
 button(grading,'🖨️ 列印評分清單',()=>window.print());
 await refresh();
}
if(teacherHost){let started=false;authApi.onAuthStateChanged(auth,u=>{if(u&&!started){started=true;startTeacher();}if(!u){started=false;teacherHost.textContent='請先登入教師帳號';}});} 
if(studentHost){window.addEventListener('filmgroup:loaded',e=>{if(e.detail?.groupId)startStudent(e.detail.groupId)});const existing=document.getElementById('filmGroupWorkspace');if(existing&&existing.dataset.groupId)startStudent(existing.dataset.groupId);else {const note=make('p',studentHost,'⏳ 尚未取得小組編號。請先登入學生帳號、確認教師已匯入分組；若分組已顯示，可按「重新讀取我的分組」。');note.setAttribute('role','status');}authApi.onAuthStateChanged(auth,u=>{if(!u&&studentHost){studentFeedbackStop?.();studentFeedbackStop=null;studentHost.replaceChildren();make('p',studentHost,'🔐 請先登入正式學生帳號。學生只有在雲端分組讀取成功後才會出現交件狀態；組長才有送交按鈕。');}});}
})();
