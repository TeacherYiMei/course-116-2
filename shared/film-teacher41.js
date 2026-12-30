/* v18.18 AI review integration. Teacher remains official grader. */
/* v18.15: 顯示組長座號、非組長操作提示與送審步驟；維持原權限。 */
/* v18.17 student-friendly feedback; retains original score and upload logic. */
/* v18.13 integration: TXT upload, procedural preview and Firebase submit; semantic AI scorer not installed. */
/* v18.04 - 微電影三場景送審與教師評分；不變動原有星星與原稿。 */
(async()=>{'use strict';
const studentHost=document.getElementById('filmScriptReview');
if(window.__filmReviewV1829)return;window.__filmReviewV1829=true;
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
  if(/^━━━━━━━━━━$/.test(line)){previous='';cue=[];continue}
  if(/^[【〔]第\s*[123一二三]\s*幕/.test(line)||/^\s*(?:場景\s*[123一二三]|第[123一二三][幕場])(?:\s|[：:]|$)/.test(line)){scene=line.trim();previous='';cue=[];continue;}
  const m=line.match(/^\s*([^：:\n]{1,30})[：:]\s*(.+)$/);
  if(!m||/^(班級|組長|組員|導演|拍攝者|演員|預估|時間|劇本|台詞|地點|場景|動作|鏡頭|旁白提示|主題|片名|接話提示|音效|備註|內容|分工|畫面|角色|來源)/.test(m[1].trim())){if(line.trim())cue.push(line);continue;}
  const name=m[1].trim();if(/^[0-9【〔]|^字幕|^各幕來源/.test(name))continue;if(!roles.has(name))roles.set(name,[]);
  roles.get(name).push([scene,previous?'接話提示：'+previous:'',...cue,line].filter(Boolean).join('\n'));previous=line;cue=[];
 }
 return roles;
}

/* V18.37: teacher-only, read-only roster lookup. No changes to group documents. */
const rosterSeat=v=>{const x=String(v??'').trim();return /^\d+$/.test(x)?String(Number(x)).padStart(2,'0'):x;};
function rosterIndex(rows){const index=new Map();for(const d of rows){const seat=rosterSeat(d.seatNo),name=String(d.name??'').trim();if(!seat||!name)continue;if(!index.has(seat))index.set(seat,new Set());index.get(seat).add(name);}return index;}
async function readTeacherRoster(cls){
 const uid=auth.currentUser?.uid;if(!uid)throw Error('請先登入教師帳號');
 const p=await fs.getDocFromServer(fs.doc(db,'teachers',uid));const profile=p.exists()?p.data():{};
 if(!['teacher','admin'].includes(profile.role)||(profile.role!=='admin'&&!(profile.classes||[]).map(String).includes(String(cls))))throw Error('沒有此班名單權限');
 const snap=await fs.getDocsFromServer(fs.query(fs.collection(db,'students'),fs.where('className','==',String(cls))));
 if(auth.currentUser?.uid!==uid)throw Error('登入身分已變更');
 return rosterIndex(snap.docs.map(d=>d.data()).filter(d=>String(d.className)===String(cls)));
}
function nameFor(index,seat){const names=index?.get(rosterSeat(seat));return names?.size===1?[...names][0]:names?.size>1?'〔姓名重複待核對〕':'〔姓名未查得〕';}
function seatLabel(index,seat){return String(seat??'').trim()?rosterSeat(seat)+'號 '+nameFor(index,seat):'未分配';}
function memberLines(g,index){return (g.members||[]).map(m=>seatLabel(index,m.seatNo)+(rosterSeat(m.seatNo)===rosterSeat(g.leaderSeatNo)||m.isLeader?'（組長）':''));}
function rosterView(g,index){return {...g,members:(g.members||[]).map(m=>({...m,name:nameFor(index,m.seatNo)}))};}
function namedTeacherScript(g,index){return ['微電影三場景劇本','班級：'+g.className+'｜第 '+g.groupLabel+' 組','組長：'+seatLabel(index,g.leaderSeatNo),...memberLines(g,index).map(x=>'組員：'+x),...normalizeScenes(g).flatMap((s,i)=>['\n場景 '+(i+1),'導演：'+seatLabel(index,s.director)+'；拍攝者：'+seatLabel(index,s.camera),'演員：'+s.actors.map(a=>seatLabel(index,a.seatNo)+'（'+a.character+'）').join('、'),'預估時間：'+(s.durationSeconds??'未填')+' 秒','劇本：\n'+s.script,'台詞：\n'+s.dialogue])].join('\n');}

async function archive69(gid){
 const snap=await fs.getDocFromServer(fs.doc(db,'filmGroups',gid));if(!snap.exists())throw Error('找不到小組');const g=snap.data();
 const parts=[],warnings=[];let roster=new Map();try{roster=await readTeacherRoster(g.className);}catch(e){warnings.push('姓名讀取失敗：'+(e.code||e.message));}const add=(label,text)=>{if(String(text||'').trim()&&!parts.some(p=>p.text.trim()===String(text).trim()))parts.push({label,text:String(text)});};
 if(normalizeScenes(g).some(x=>x.script.trim()||x.dialogue.trim()))add('小組共同劇本',namedTeacherScript(g,roster));
 if(String(g.sourceText||'').trim())add('小組討論原稿',g.sourceText);
 // Retain scene drafts even when the finalized version differs.
 (g.scenes||[]).forEach((x,i)=>{if(String(x.content||'').trim()&&g.finalizedScenes?.[i]?.content&&x.content!==g.finalizedScenes[i].content)add('場景原稿 '+(i+1),'場景 '+(i+1)+'\n'+x.content);});
 await Promise.all([ (async()=>{try{const u=await fs.getDocFromServer(fs.doc(db,'filmScriptUploads',gid));if(u.exists())add('小組上傳的劇本',u.data().fileText);}catch(e){warnings.push('上傳劇本讀取失敗');}})(), (async()=>{try{const c=await fs.getDocsFromServer(fs.collection(db,'filmGroups',gid,'contributions'));const items=[];for(const d of c.docs){const v=d.data();for(const t of Array.isArray(v.tasks)&&v.tasks.length?v.tasks:[v]){const body=String(t.content||[t.plot,t.dialogue,t.shots].filter(Boolean).join('\n'));if(body.trim())items.push({scene:String(t.scene||v.scene||''),seat:String(v.seatNo||''),body});}}items.sort((a,b)=>a.scene.localeCompare(b.scene,'zh-TW',{numeric:true})||a.seat.localeCompare(b.seat,'zh-TW',{numeric:true}));if(items.length)add('組員編寫內容',items.map(x=>'場景 '+(x.scene.match(/[123一二三]/)?.[0]||'未標明')+'\n組員：'+seatLabel(roster,x.seat)+'\n'+x.body).join('\n\n'));}catch(e){warnings.push('組員存檔讀取失敗');}})() ]);
 const order=['小組共同劇本','小組討論原稿','小組上傳的劇本','組員編寫內容'];parts.sort((a,b)=>(order.indexOf(a.label)+1||5)-(order.indexOf(b.label)+1||5));
 const label=g.className+'班 第'+g.groupLabel+'組';
 const roles=new Map();for(const part of parts)for(const [name,lines] of roleSections(part.text)){if(!roles.has(name))roles.set(name,[]);roles.get(name).push('【'+part.label+'】\n'+lines.join('\n\n'));}
 const text=[label+'｜完整及角色劇本','依現有存檔整理，不代表已正式送審；不同原稿可能有重複或不同版本。',...warnings,'\n小組名單（目前學籍帳號資料）',...memberLines(g,roster),'\n第一部分：完整劇本',...parts.map(x=>'\n【'+x.label+'】\n'+x.text),'\n第二部分：角色劇本（自動辨識，請核對）',...([...roles].map(([name,lines])=>'\n【角色：'+name+'】\n'+lines.join('\n\n'))),...(!roles.size?['尚無可辨識的「角色：台詞」；原稿仍完整保留。']:[])].join('\n');
 return {label,text,has:parts.length>0,warnings,g,parts,printRoster:{...g,members:(g.members||[]).map(m=>({...m,name:roster.has(rosterSeat(m.seatNo))?nameFor(roster,m.seatNo):m.name}))}};
}
async function loadCombined(gid){
 const owner=auth.currentUser?.uid
 const snap=await fs.getDocFromServer(fs.doc(db,'filmGroups',gid))
 if(!snap.exists()||!owner)throw Error()
 const g=snap.data()
 let docs=[]
 if([0,1,2].some(i=>!Film69.body(Film69.at(g.finalizedScenes,i))&&!Film69.body(Film69.at(g.scenes,i)))){
  const c=await fs.getDocsFromServer(fs.collection(db,'filmGroups',gid,'contributions'))
  docs=c.docs.map(x=>x.data())
 }
 if(owner!==auth.currentUser?.uid||g.className+'_'+g.groupLabel!==gid)throw Error()
 return Film69.compose(g,docs)
}
function unifiedScript(parent,gid){
 const status=notice(parent,'');const pre=make('pre',parent);pre.hidden=true;pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;background:#fff;padding:12px;border:1px solid #d4e1eb;border-radius:8px';
 const run=async(action)=>{if(view.disabled)return;view.disabled=save.disabled=print.disabled=true;status.textContent='讀取最新存檔中…';try{const owner=auth.currentUser?.uid;const data=await (action==='archive'?archive69(gid):loadCombined(gid));if(!owner||owner!==auth.currentUser?.uid||!parent.isConnected)return;status.textContent=data.warnings.join('；');if(!data.has){status.textContent+=(status.textContent?'；':'')+'目前沒有可讀取的三幕稿，舊討論和上傳檔請從「其他版本與備份」下載。';pre.hidden=true;pre.textContent='';return;}if(action==='archive'){download(data.label+'_完整及角色劇本.txt',data.text);return}
 if(action==='roles'){
 const entries=[...roleSections(data.text)].filter(([k])=>/^[\p{L}][\p{L}\d]{0,9}$/u.test(k)&&!/^各幕來源|^字幕/.test(k))
 if(!entries.length){status.textContent='未辨識到「角色：台詞」，請下載小組劇本。';return}
 download(data.label+'_角色台詞.txt',entries.map(([k,lines])=>'【'+k+'】\n'+lines.join('\n')).join('\n\n'));return
 }
 if(action==='view'){pre.textContent=data.text;pre.hidden=false;}else if(action==='save'){download(data.label.replace(/[\\/:*?"<>|]/g,'_')+'_小組劇本.txt',data.text);}else{window.FilmPaper41.group(data.label,data.g,data.parts,data.printRoster)} }catch(e){status.textContent='讀取失敗：'+(e.code||e.message);}finally{view.disabled=save.disabled=print.disabled=false;}};
 const controls=make('div',parent);parent.insertBefore(controls,status);
 const view=button(controls,'📖 觀看劇本',()=>{if(!pre.hidden){pre.hidden=true;return;}run('view');});const save=button(controls,'📥 下載小組劇本 TXT',()=>run('save'));const print=button(controls,'只印劇本／PDF',()=>run('print'));
 button(controls,'下載角色台詞',()=>run('roles'))
 const more=make('details',parent);make('summary',more,'其他版本與備份')
 button(more,'下載所有版本（含重複段落）',()=>run('archive'))
 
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
 make('h3',box,'📋 草稿格式檢查（不是 AI 評分）');
 make('p',box,'僅檢查三幕段落與分工，內容品質、實際演出時間與拍攝可行性由下方 AI 評審分析。');
 const issues=estimate.findings.filter(x=>!x.includes('預估秒數不足'));
 if(issues.length){const list=make('ul',box);issues.forEach(x=>make('li',list,x));}else make('p',box,'✅ 基本格式與分工完整。');
 make('p',box,'未填預估秒數不會直接判為演出時間零分；請先儲存草稿，再啟動 AI 評審。');
 return box;
}

const aiCriteria=[['continuity','故事連貫',20],['assignment','分工與拍攝準備',15],['timing','演出時間與節奏',25],['quality','劇情與台詞品質',25],['feasibility','校園場景與拍攝可行性',15]];
function renderFeasibility(parent,d){
 if(d?.rubricVersion!==3){make('p',parent,'舊版 AI 評審：尚無校園場景分析，重新評審後顯示。');return;}
 const box=make('section',parent);box.style.cssText='background:#eef8f3;border:1px solid #b4dcca;border-radius:12px;padding:12px;margin:10px 0';make('h4',box,'🌳 校園場景與拍攝可行性｜'+d.scores.feasibility.score+'/15');make('p',box,'可選地點：大門口、中庭、草地、籃球場（無體育課或經教師確認可於課餘拍攝）。動作須能由一般學生使用簡易道具在校園安全演出；例如實際騎馬須修改。');
 for(const s of d.scenes||[]){const f=s.feasibility;if(!f)continue;make('strong',box,'第 '+s.number+' 幕｜'+f.location+'｜'+f.status+'｜'+(f.locationScore+f.actionScore+f.safetyScore)+'/5');make('p',box,'地點 '+f.locationScore+'/2；動作與道具 '+f.actionScore+'/2；安全 '+f.safetyScore+'/1');if(f.unrealisticAction===true)make('p',box,'⚠ 動作超出校園實際演出能力，須修改後重評。');make('p',box,'判斷：'+f.reason);make('p',box,'建議：'+f.suggestion);}
 make('p',box,'AI 依劇本文字推估，不代表已取得場地許可；拍攝前請教師確認現場、安全及入鏡同意。');
}
function timingRows(d){return [1,2,3].map(n=>d?.timingVersion===2?d.scenes?.find(s=>s.number===n)?.timing:null);}
function renderTiming(parent,d){
 const rows=timingRows(d);if(!rows.every(Boolean)){make('p',parent,'舊版評審尚無逐幕時間分析；重新評審後顯示。');return;}
 const box=make('section',parent);box.style.cssText='background:#edf7ff;border:1px solid #b8d7f5;border-radius:12px;padding:12px;margin:10px 0';make('h4',box,'⏱️ 三幕演出時間分析（估算）');
 rows.forEach((t,i)=>{make('strong',box,'第 '+(i+1)+' 幕｜'+t.totalSeconds+' 秒｜'+(t.totalSeconds>=90?'達標':'尚差 '+(90-t.totalSeconds)+' 秒'));make('p',box,'台詞約 '+t.spokenChars+' 字／'+t.speech+' 秒；動作 '+t.action+' 秒；情緒 '+t.emotion+' 秒；停頓 '+t.pause+' 秒；空景轉場 '+t.transition+' 秒');make('p',box,'依據：'+t.evidence);const bar=make('div',box);bar.style.cssText='height:9px;border-radius:8px;background:#dce5ef;overflow:hidden;margin:6px 0';const fill=make('div',bar);fill.style.cssText='height:100%;background:'+(t.totalSeconds>=90?'#2d9989':'#e6a54b')+';width:'+Math.min(100,t.totalSeconds/90*100)+'%';});
 make('p',box,'總預估 '+d.timingBreakdown.totalSeconds+' 秒｜逐幕 '+d.timingBreakdown.duration+'/18；搭配 '+d.timingBreakdown.balance+'/4；節奏 '+d.timingBreakdown.pacing+'/3');make('p',box,(d.rubricVersion!==3||d.actionPolicyVersion!==1)?'舊版評審須重新執行才可新送審。':d.eligible?'AI 條件達標，請排演並記錄時間。':'尚未達送審條件（總分90、每幕90秒、無刻意拖長、校園地點及動作符合要求）。');make('p',box,'每秒3.5字為估算基準；實際時間以排演為準。');
}
async function scriptHash(raw){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');}

async function startStudent(groupId){
 studentFeedbackStop?.();studentFeedbackStop=null;
 const root=document.getElementById('filmScriptReview');
 const studentHost=document.createElement('div'); root.replaceChildren(studentHost);make('h3',studentHost,'📤 劇本上傳與評分｜下載 TXT 後直接在這裡交件');
 const state=notice(studentHost,'正在核對登入及小組資料…');
 const user=auth.currentUser;if(!user){state.textContent='🔐 請從闖關地圖使用學生帳號登入。';return;}
 let g;
 try{
  const snap=await fs.getDocFromServer(fs.doc(db,'filmGroups',groupId));
  if(!snap.exists())throw Error('教師尚未建立小組');g=snap.data();
  if(!(g.memberEmails||[]).includes(String(user.email||'').toLowerCase()))throw Error('登入帳號不屬於這個小組');
 }catch(e){state.textContent='❌ 無法讀取小組資料：'+(e.code||e.message)+'。請先確認分組及 Firebase 規則。';return;}
 if(!studentHost.isConnected||auth.currentUser?.uid!==user.uid)return;
 const email=String(user.email||'').toLowerCase();
 const leader=email==='python1151-'+g.className+'-'+String(g.leaderSeatNo).padStart(2,'0')+'@student.course115.local'||(g.className==='910'&&String(g.leaderSeatNo)==='30'&&email==='python1151-910-36@student.course115.local');
 const leaderSeat=String(g.leaderSeatNo||'').padStart(2,'0');
 const title=make('p',studentHost,'班級 '+g.className+'｜第 '+g.groupLabel+' 組｜組長 '+leaderSeat+' 號｜'+(leader?'✅ 目前登入的是組長，可上傳與送審。':'🔒 目前登入的是組員；只有組長 '+leaderSeat+' 號可上傳及送審。'));
 title.style.cssText='font-weight:700;background:'+(leader?'#e4f8ed':'#fff3d9')+';border-radius:12px;padding:12px;color:#3e465d';
 const intro=make('div',studentHost);intro.style.cssText='background:#e8f7ff;padding:13px;border-radius:10px;margin:10px 0';
 make('p',intro,leader?'① 選取 TXT 並儲存草稿 → ② AI 評審 → ③ 實際排演 → ④ 正式送交教師。未完成也能儲存草稿。':'本頁可下載劇本並查看小組進度；請由 '+leaderSeat+' 號組長登入後，在此頁選取 TXT、上傳並正式送審。尚待完成項目不影響儲存草稿。');
 const check=checkGroup(g);check.issues=check.issues.filter(x=>!x.includes('預估'));
 if(check.issues.length){const d=make('details',studentHost);make('summary',d,'目前共享劇本尚待完成 '+check.issues.length+' 項（點開查看）');check.issues.forEach(x=>make('p',d,'• '+x));}
 button(studentHost,'📥 下載交件用 TXT 範本',()=>download(g.className+'_第'+g.groupLabel+'組_三場景劇本.txt',docScript(g)));
 const uploadRef=fs.doc(db,'filmScriptUploads',groupId),submissionRef=fs.doc(db,'filmScriptSubmissions',groupId);
 const reader=make('section',studentHost);make('h3',reader,'📚 我們的小組劇本');unifiedScript(reader,groupId);feedbackPanel(reader,groupId,false);
 const uploadStatus=notice(studentHost,'');
 const draftCheck=make('div',studentHost);
 function showDraftCheck(text,label){draftCheck.replaceChildren();make('p',draftCheck,label);renderEstimate(draftCheck,estimateUploadedScript(g,text));}

 let lastUpload=null;
 try{
  const saved=await fs.getDocFromServer(uploadRef);
  if(saved.exists()){
   lastUpload=saved.data();uploadStatus.textContent='📁 已上傳：'+lastUpload.fileName+'｜'+(lastUpload.status||'草稿')+'｜'+(lastUpload.uploadedAt?.toDate?.()?.toLocaleString('zh-TW')||'儲存時間待同步');
   showDraftCheck(lastUpload.fileText,'目前雲端已儲存的草稿');
   button(studentHost,'📄 預覽已上傳檔案',()=>{const pre=make('pre',studentHost,lastUpload.fileText);pre.style.cssText='white-space:pre-wrap;max-height:420px;overflow:auto;padding:12px;background:#fff';});
  }else uploadStatus.textContent='尚未上傳劇本，請組長先下載並確認 TXT。';
 }catch(e){uploadStatus.textContent='⚠️ 無法讀取上傳紀錄：'+(e.code||e.message)+'；可能尚未發布 filmScriptUploads 權限。其他草稿資料未刪除。';}
 let chosenFile=null,chosenText='',chosenEstimate=null;
 if(leader){
  const label=make('label',studentHost,'② 選擇已下載並編輯好的 TXT 劇本');label.style.cssText='display:block;margin:14px 0 4px;font-weight:700';
  const file=make('input',studentHost);file.type='file';file.accept='.txt,text/plain';file.style.cssText='display:block;padding:14px;border:2px dashed #82b5be;width:100%;border-radius:12px';
  const preview=make('div',studentHost);
  file.addEventListener('change',async()=>{preview.replaceChildren();chosenFile=file.files?.[0];chosenText='';chosenEstimate=null;if(!chosenFile){if(lastUpload)showDraftCheck(lastUpload.fileText,'目前雲端已儲存的草稿');else draftCheck.replaceChildren();return;}
   if(!/\.txt$/i.test(chosenFile.name)||chosenFile.size>250000){make('p',preview,'目前支援 250KB 以內的 TXT；Word/PDF 請先另存為純文字。');return;}
   const reading=chosenFile;const text=await reading.text();if(chosenFile!==reading)return;chosenText=text;if(chosenText.length>75000){make('p',preview,'劇本文字超過 75,000 字，請精簡後重新上傳。');chosenText='';return;}
   chosenEstimate=estimateUploadedScript(g,chosenText);showDraftCheck(chosenText,'新選取的 TXT（尚未儲存）');
   const detail=make('details',preview);make('summary',detail,'預覽此次上傳的劇本');const pre=make('pre',detail,chosenText.slice(0,30000));pre.style.whiteSpace='pre-wrap';
  });
  const savedMsg=notice(studentHost,'');
  button(studentHost,'💾 上傳並儲存草稿（未寫完也可以）',async()=>{
   if(!chosenText||!chosenFile){savedMsg.textContent='先選擇 TXT 檔案。';return;}
   try{
    await fs.setDoc(uploadRef,{groupId,className:String(g.className),groupLabel:String(g.groupLabel),fileName:chosenFile.name.slice(0,120),fileText:chosenText,uploadedBy:user.uid,uploadedAt:fs.serverTimestamp(),status:'草稿',estimate:{score:chosenEstimate.score,details:chosenEstimate.details}});
    const v=await fs.getDocFromServer(uploadRef);
    if(!v.exists()||v.data().fileText!==chosenText)throw Error('雲端回讀結果與上傳內容不一致');
    lastUpload=v.data();uploadStatus.textContent='📁 已上傳：'+lastUpload.fileName+'｜草稿';showDraftCheck(lastUpload.fileText,'目前雲端已儲存的草稿');await loadAI();savedMsg.textContent='✅ 已保存於 Firebase（草稿），教師端可以核對；這還不算正式送審。';
   }catch(e){savedMsg.textContent='❌ 上傳失敗：'+(e.code||e.message)+'。請檢查 filmScriptUploads 規則；已下載的檔案仍保留。';}
  });
  const rehearsal=make('section',studentHost);rehearsal.dataset.rehearsal='1';make('h4',rehearsal,'⏱️ 小組實際排演紀錄（秒）');make('p',rehearsal,'請實際排演後填寫，不以預估時間代替。');const rehearsalGrid=make('div',rehearsal);rehearsalGrid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:12px';const rehearsalInputs=[1,2,3].map(n=>{const l=make('label',rehearsalGrid,'第 '+n+' 幕 ');const input=make('input',l);input.type='number';input.min='1';input.max='1800';input.step='1';input.style.cssText='width:85px;margin:6px';return input;});
  const submitStatus=notice(studentHost,'');
  button(studentHost,'📤 正式送交教師（由組長送出）',async()=>{
   try{
    const latest=await fs.getDocFromServer(uploadRef);
    if(!latest.exists())throw Error('請先上傳並儲存 TXT 草稿');
    const saved=latest.data();const est=estimateUploadedScript(g,saved.fileText);
    if(est.findings.some(x=>!x.includes('預估秒數不足')))throw Error('請先完成三場景劇本及分工。');
    const aiSnap=await fs.getDocFromServer(fs.doc(db,'filmScriptAIReviews',groupId));const review=aiSnap.data();
    if(!review||review.timingVersion!==2||review.rubricVersion!==3||review.actionPolicyVersion!==1||review.scriptHash!==await scriptHash(saved.fileText)||!review.eligible)throw Error('請先取得目前劇本的新版 AI 評審：總分90以上、每幕90秒以上且無刻意拖長、校園場景符合要求');
    const rehearsalSeconds=rehearsalInputs.map(x=>Number(x.value));if(!rehearsalSeconds.every(n=>Number.isInteger(n)&&n>=90&&n<=1800))throw Error('請先實際排演，並填寫各幕至少90秒的排演紀錄');
    if(!confirm('確認以「'+saved.fileName+'」提交目前三場景劇本給老師？'))return;
    const funcs=await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js');
    const submit=funcs.httpsCallable(funcs.getFunctions(auth.app,'asia-east1'),'submitReviewedFilmScript');
    await submit({groupId,rehearsalSeconds});
    const [a,b]=await Promise.all([fs.getDocFromServer(uploadRef),fs.getDocFromServer(submissionRef)]);
    if(!a.exists()||a.data().status!=='待教師評閱'||!b.exists()||b.data().submittedBy!==user.uid)throw Error('雲端回讀未確認送審，請重新查詢');
    submitStatus.textContent='✅ Firebase 已收件！教師收件匣已可讀取送審劇本。AI 評分僅供參考，教師另行正式評分。';
   }catch(e){submitStatus.textContent='❌ 未完成正式送審：'+(e.code?e.code+'｜':'')+(e.message||'未知錯誤');}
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
 const aiPanel=make('section',studentHost);const rehearsalBlock=studentHost.querySelector('[data-rehearsal]');if(rehearsalBlock)studentHost.insertBefore(aiPanel,rehearsalBlock);
 aiPanel.style.cssText='margin:18px 0;padding:16px;border:2px solid #aa98d6;border-radius:16px;background:#faf7ff';
 make('h3',aiPanel,'🤖 AI 劇本評審｜五項評分與三幕建議');make('small',aiPanel,'評分介面 V18.29b｜雲端需 18.29');
 const health=button(aiPanel,'檢查 AI 連線（不耗評審次數）',async()=>{health.disabled=true;aiStatus.textContent='正在檢查雲端版本…';try{const f=await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js');const r=await f.httpsCallable(f.getFunctions(auth.app,'asia-east1'),'filmReviewHealth')({groupId});aiStatus.textContent='雲端版本：'+r.data.backendVersion+'｜金鑰設定：'+(r.data.keyConfigured?'存在（尚未驗證 API 額度）':'未設定')+'｜草稿：'+(r.data.hasDraft?'存在':'尚未上傳');}catch(e){aiStatus.textContent='雲端檢查未成功：'+(e.code||'')+' '+(e.message||'')+'。請教師確認新版 Functions 已部署。';}finally{health.disabled=false;}});
 make('p',aiPanel,'AI 會閱讀已上傳的三幕劇本，針對劇情、分工、時間、內容與校園拍攝可行性給出建議分數。分數不是正式學期成績，正式成績由老師確認。');
 const aiStatus=notice(aiPanel,'正在讀取最近一次 AI 評語…');
 const aiResult=make('div',aiPanel);
 function presentAI(d){
  aiResult.replaceChildren();
  if(!d){
   make('p',aiResult,'尚無成功的 AI 評審。以下為評審欄位，尚未取得結果，不是零分。');
   const grid=make('div',aiResult);grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px';
   for(const [k,label,max] of aiCriteria){const c=make('div',grid);c.style.cssText='background:white;border:1px solid #ddd9ef;border-radius:12px;padding:12px';make('strong',c,label);make('p',c,'待評審 / '+max);}
   const box=make('section',aiResult);box.style.cssText='margin:14px 0;background:#edf7ff;border:1px solid #b8d7f5;border-radius:12px;padding:12px';make('h4',box,'⏱️ 三幕演出時間分析｜每幕目標 90 秒');
   const wrap=make('div',box);wrap.style.overflowX='auto';const table=make('table',wrap);table.style.cssText='width:100%;min-width:420px;border-collapse:collapse';const tr=make('tr',table);['項目','第一幕','第二幕','第三幕'].forEach(x=>make('th',tr,x));for(const label of ['台詞字數','台詞朗讀秒數','人物動作','情緒反應','自然停頓','空景與轉場','預估演出總時間','距離90秒尚差']){const row=make('tr',table);make('th',row,label);for(let i=0;i<3;i++){const cell=make('td',row,'待評審');cell.style.cssText='padding:6px;text-align:center;color:#5f7189;border-bottom:1px solid #d9e4ef';}}
   make('p',box,'台詞按每秒3.5字初估；動作與台詞同時發生不重複計時。');
   const f=make('section',aiResult);f.style.cssText='background:#eef8f3;border:1px solid #b4dcca;border-radius:12px;padding:12px';make('h4',f,'🌳 校園場景及動作可行性');make('p',f,'限校園大門口、中庭、草地、籃球場（無體育課或經教師確認課餘可拍攝）。實際騎馬等無法在校園演出的動作須修改。');for(let i=1;i<=3;i++)make('p',f,'第 '+i+' 幕｜地點、動作、道具、安全、修改建議：待評審');
   return;
  }
  make('h4',aiResult,'🌟 AI 建議分數：'+d.total+'/100');
  const values=d.rubricVersion===3?aiCriteria:[['continuity','故事連貫',25],['assignment','分工與拍攝準備',20],['timing','演出時間與節奏',25],['quality','劇情與台詞品質',30]];
  const grid=make('div',aiResult);grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px';
  for(const [k,label,max] of values){const r=d.scores?.[k];if(!r)continue;const c=make('div',grid);c.style.cssText='background:white;border:1px solid #ddd9ef;border-radius:12px;padding:12px';make('strong',c,label);make('p',c,r.score+' / '+max);const bar=make('div',c);bar.style.cssText='background:#e4e4f2;border-radius:6px;height:8px;overflow:hidden';const fill=make('div',bar);fill.style.cssText='background:#8677bd;height:100%;width:'+Math.max(0,Math.min(100,100*r.score/max))+'%';make('p',c,r.reason);}
  renderTiming(aiResult,d);renderFeasibility(aiResult,d);
  make('h4',aiResult,'🎬 每一幕可以怎麼改');
  for(const scene of d.scenes||[]){const box=make('div',aiResult);box.style.cssText='background:white;border-radius:12px;padding:10px;margin:8px 0';make('strong',box,'第 '+scene.number+' 幕');make('p',box,'做得不錯：'+scene.strength);make('p',box,'下一步：'+scene.suggestion);}
  if(d.summary)make('p',aiResult,'💡 小組下一步：'+d.summary);
  make('p',aiResult,'📌 這是 AI 對目前版本的建議，並非正式教師成績；修改草稿後可再挑戰。');
 }
 async function loadAI(){try{const snap=await fs.getDocFromServer(fs.doc(db,'filmScriptAIReviews',groupId));const d=snap.exists()?snap.data():null;presentAI(d);const current=d&&lastUpload&&d.scriptHash===await scriptHash(lastUpload.fileText)&&d.rubricVersion===3&&d.timingVersion===2&&d.actionPolicyVersion===1;aiStatus.textContent=d?(current?'✅ 已載入目前劇本的新版 AI 評審。':'⚠️ 以下為舊版或不同草稿的歷史評審，須重新評審。'):'尚未進行 AI 評審。';}catch(e){aiStatus.textContent='目前無法取得 AI 評審：'+(e.code||e.message)+'。不影響草稿；正式送審仍須有有效 AI 評審。';}}
 if(leader){
  const aiBtn=button(aiPanel,'🤖 讓 AI 閱讀已上傳的劇本並給建議',async()=>{
   aiBtn.disabled=true;let reviewStage='載入 Firebase Functions';aiStatus.textContent='正在檢查雲端草稿並進行內容評審…';
   try{
    const funcs=await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js');
    const cloud=funcs.getFunctions(auth.app,'asia-east1');
    reviewStage='filmReviewHealth（連線與版本檢查，未呼叫 AI）';const healthResult=await funcs.httpsCallable(cloud,'filmReviewHealth')({groupId});
    if(healthResult.data?.backendVersion!=='18.29')throw Error('雲端版本尚未更新至 18.29，未呼叫付費評審。');
    if(!healthResult.data.keyConfigured)throw Error('雲端尚未設定 AI 金鑰，未呼叫付費評審。');
    if(!healthResult.data.hasDraft)throw Error('請先儲存 TXT 草稿。');
    const fn=funcs.httpsCallable(cloud,'reviewFilmScript');
    reviewStage='reviewFilmScript（正式 AI 評審）';aiStatus.textContent='雲端檢查通過，正在進行正式 AI 評審…';const response=await fn({groupId});const review=response.data?.review;if(response.data?.backendVersion!=='18.29'||review?.rubricVersion!==3||review?.timingVersion!==2||review?.actionPolicyVersion!==1||!review.scenes?.every(x=>x.timing&&x.feasibility))throw Error('雲端仍為舊版評審，請教師部署新版 Functions');presentAI(review);
    aiStatus.textContent='✅ AI 評審完成，結果已保存在小組雲端，組員和老師都可以查看。';
   }catch(e){aiStatus.textContent='❌ AI 評審尚未完成｜失敗階段：'+reviewStage+'｜'+(e.code?e.code+'｜':'')+(e.message||'未知錯誤')+'。請老師查閱雲端函式日誌；原劇本仍保留。';}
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
 state.textContent='✅ 小組已識別。AI 評分須由教師複核；若上傳或送審顯示權限不足，請檢查 Firestore 線上規則。';
}

async function startTeacher(){
 teacherHost.replaceChildren();make('h2',teacherHost,'🎬 小組劇本與評分');const state=notice(teacherHost,'讀取小組中…');const tools=make('div',teacherHost),content=make('div',teacherHost);let generation=0,groups=[],busy=false;let rosterByClass=new Map();
 const scoreOf=(d,k)=>Number.isFinite(d?.scores?.[k]?.score)?d.scores[k].score:'';
 const totalAI=d=>Number.isFinite(d?.total)?d.total:'';
 const date=t=>t?.toDate?.()?.toLocaleString('zh-TW')||'';
 const read=async(collection,gid)=>{try{const s=await fs.getDocFromServer(fs.doc(db,collection,gid));return {data:s.exists()?s.data():null,error:''};}catch(e){return {data:null,error:e.code||e.message};}};
 async function record(doc){const raw=doc.data(),g=rosterView(raw,rosterByClass.get(String(raw.className))),gid=doc.id;const [ai,grade,submission,upload,feedback]=await Promise.all(['filmScriptAIReviews','filmScriptGrades','filmScriptSubmissions','filmScriptUploads','filmScriptFeedback'].map(c=>read(c,gid)));let aiVersion='';if(ai.data){aiVersion='版本未核對';if(ai.data.scriptHash&&typeof upload.data?.fileText==='string'&&globalThis.crypto?.subtle){try{const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(upload.data.fileText));const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');aiVersion=hash===ai.data.scriptHash?'符合目前上傳版本':'舊版本 AI 評分';}catch(e){}}}return {g,gid,ai,grade,submission,upload,feedback,aiVersion};}
 async function listGroups(){const u=auth.currentUser;if(!u)throw Error('請先登入');const p=await fs.getDocFromServer(fs.doc(db,'teachers',u.uid));if(!p.exists()||!['teacher','admin'].includes(p.data().role))throw Error('沒有教師權限');const profile=p.data(),classes=(profile.classes||[]).map(String),selected=document.getElementById('classFilter')?.value||'';if(profile.role!=='admin'&&selected&&!classes.includes(selected))throw Error('沒有此班權限');const col=fs.collection(db,'filmGroups');const queries=selected?[fs.getDocsFromServer(fs.query(col,fs.where('className','==',selected)))]:profile.role==='admin'?[fs.getDocsFromServer(col)]:classes.map(c=>fs.getDocsFromServer(fs.query(col,fs.where('className','==',c))));const docs=(await Promise.all(queries)).flatMap(s=>s.docs).sort((a,b)=>String(a.data().className).localeCompare(String(b.data().className))||Number(a.data().groupLabel)-Number(b.data().groupLabel));const maps=new Map();await Promise.all([...new Set(docs.map(d=>String(d.data().className)))].map(async c=>{try{maps.set(c,await readTeacherRoster(c));}catch(e){maps.set(c,new Map());}}));if(auth.currentUser?.uid!==u.uid)throw Error('登入身分已變更');rosterByClass=maps;return docs;}
 function gradePanel(parent,r){const {g,gid,ai,grade,submission,aiVersion}=r;const saved=grade.data||{},a=ai.data;const panel=make('section',parent);panel.style.cssText='border:1px solid #c7d5e5;border-radius:12px;padding:14px;margin:12px 0;background:#fff';make('h3',panel,'AI 與教師評分');const top=make('div',panel);top.style.cssText='display:flex;gap:16px;flex-wrap:wrap;font-weight:800;font-size:1.15rem';make('p',top,'AI 建議：'+(ai.error?'讀取失敗':a?totalAI(a)+' / 100':'尚未評審'));const teacherTotal=make('p',top,'教師正式：'+(grade.error?'讀取失敗':saved.score??'尚未評分'));if(a){make('p',panel,aiVersion+'｜'+date(a.reviewedAt));renderTiming(panel,a);renderFeasibility(panel,a);make('p',panel,'教師正式評分沿用原四項配分；AI 新版為五項。');}if(submission.data?.rehearsalSeconds)make('p',panel,'實際排演（學生回報）：'+submission.data.rehearsalSeconds.join('／')+' 秒');make('p',panel,submission.error?'送審狀態無法讀取':submission.data?'已正式送審':'尚未正式送審');const table=make('table',panel);table.style.cssText='width:100%;border-collapse:collapse;table-layout:auto';const h=make('tr',make('thead',table));['評分指標','AI 建議','教師評分'].forEach(x=>make('th',h,x));const body=make('tbody',table),selects={};for(const [key,label] of criteria){const row=make('tr',body);make('td',row,label);const aiCell=make('td',row,(scoreOf(a,key)===''?'—':scoreOf(a,key)+'/'+(a?.rubricVersion===3?aiCriteria.find(x=>x[0]===key)[2]:maxScore[key])));if(a?.scores?.[key]?.reason){const detail=make('details',aiCell);make('summary',detail,'建議');make('p',detail,a.scores[key].reason);}const sel=make('select',make('td',row));sel.setAttribute('aria-label',label);const blank=make('option',sel,'未評分');blank.value='';for(const k of Object.keys(gradeScale)){const o=make('option',sel,k+'｜'+gradeValue(key,k)+' 分');o.value=k;}sel.value=saved.rubric?.[key]||'';selects[key]=sel;}
 const indiv=make('details',panel);make('summary',indiv,'個人參與評分（20 分）');const individual={};for(const m of g.members||[]){const seat=String(m.seatNo).padStart(2,'0');const lab=make('label',indiv,seat+' 號 '+(m.name||'')+'　');lab.style.display='block';const sel=make('select',lab);const empty=make('option',sel,'未評分');empty.value='';for(const [k,n] of Object.entries({A:20,B:16,C:12,D:8,E:4})){const o=make('option',sel,k+'｜'+n+' 分');o.value=k;}sel.value=saved.individualGrades?.[seat]||'';individual[seat]=sel;}
 const lab=make('label',panel,'正式評分說明（選填）');const input=make('textarea',lab);input.rows=2;input.maxLength=2000;input.value=saved.feedback||'';input.style.cssText='display:block;width:100%;box-sizing:border-box';const statusLabel=make('label',panel,'評分狀態：');const gradeStatus=make('select',statusLabel);for(const t of ['已評分','退回修改'])make('option',gradeStatus,t);gradeStatus.value=saved.status==='退回修改'?'退回修改':'已評分';const note=notice(panel,'');const all=()=>Object.values(selects).every(s=>s.value);const total=()=>criteria.reduce((n,[k])=>n+gradeValue(k,selects[k].value),0);const sync=()=>{teacherTotal.textContent='教師評分：'+(all()?total()+' / 100':'尚未完成') ;save.disabled=!!grade.error||!all();};const save=button(panel,'儲存教師正式評分',async()=>{if(!all()||grade.error)return;save.disabled=true;try{const u=auth.currentUser;if(!u)throw Error('請重新登入');const rubric=Object.fromEntries(Object.entries(selects).map(([k,s])=>[k,s.value]));const individualGrades=Object.fromEntries(Object.entries(individual).filter(([k,s])=>s.value).map(([k,s])=>[k,s.value]));const value={groupId:gid,className:String(g.className),groupLabel:String(g.groupLabel),rubric,individualGrades,score:total(),status:gradeStatus.value,feedback:input.value,gradedBy:u.uid,gradedAt:fs.serverTimestamp()};await fs.setDoc(fs.doc(db,'filmScriptGrades',gid),value);const check=await read('filmScriptGrades',gid);if(check.error||check.data?.score!==value.score||check.data?.gradedBy!==u.uid||JSON.stringify(Object.entries(check.data?.rubric||{}).sort())!==JSON.stringify(Object.entries(rubric).sort()))throw Error('儲存結果未確認');note.textContent='已儲存教師評分；Excel 將讀取最新分數。';}catch(e){note.textContent='未能確認儲存：'+(e.code||e.message)+'。若尚未送審，請確認新增的評分權限。';}finally{sync();}});Object.values(selects).forEach(s=>s.addEventListener('change',sync));sync();if(grade.error)note.textContent='無法讀取原評分，為避免覆蓋資料已停用儲存。';}
 async function refresh(){const token=++generation;content.replaceChildren();state.textContent='讀取小組中…';try{const docs=await listGroups();if(token!==generation||!content.isConnected)return;groups=docs;for(const doc of docs){const g=doc.data();const box=make('details',content);box.style.cssText='padding:12px;border:1px solid #d4e1eb;border-radius:10px;margin:8px 0';const title=make('summary',box,g.className+' 班 第 '+g.groupLabel+' 組');const rosterLine=make('span',title,'組員：'+(memberLines(g,rosterByClass.get(String(g.className))).join('、')||'尚無名單'));rosterLine.style.cssText='display:block;margin:6px 0;color:#334155;font-size:14px;line-height:1.6;font-weight:400';box.addEventListener('toggle',async()=>{if(!box.open||box.dataset.loaded)return;box.dataset.loaded='1';unifiedScript(box,doc.id);feedbackPanel(box,doc.id,true);const area=make('div',box);make('p',area,'讀取評分中…');try{const r=await record(doc);if(!area.isConnected)return;area.replaceChildren();gradePanel(area,r);}catch(e){area.textContent='評分讀取失敗：'+(e.code||e.message);}});}state.textContent='共 '+docs.length+' 組｜展開小組即可觀看、下載、評分及回饋。';}catch(e){if(token===generation)state.textContent='讀取失敗：'+(e.code||e.message);}}
 button(tools,'更新小組資料',refresh);
 button(tools,'下載 AI 與教師評分 Excel',()=>{if(typeof window.courseScoreExport77==='function')window.courseScoreExport77('film');else state.textContent='請更新教師工作台及教師端程式後重新整理。'});
 const exp=button(tools,'舊版正式送審明細 Excel（含估時）',async()=>{if(busy)return;busy=true;exp.disabled=true;const owner=auth.currentUser?.uid;try{state.textContent='正在讀取最新評分…';const docs=await listGroups();const records=[];for(let i=0;i<docs.length;i+=6)records.push(...await Promise.all(docs.slice(i,i+6).map(record)));if(!owner||auth.currentUser?.uid!==owner||!content.isConnected)throw Error('登入狀態已變更');const headers=['班級','組別','送審狀態','AI 連貫性（新版20／舊25）','AI 分工（新版15／舊20）','AI 時間25','AI 品質（新版25／舊30）','AI 總分','AI 評分時間','AI 版本狀態','教師連貫性25','教師分工20','教師時間25','教師品質30','教師小組總分','教師評分狀態','教師評分時間','正式評分說明','教師回饋','讀取異常',...[1,2,3].flatMap(n=>['台詞字數','台詞秒','動作秒','情緒秒','停頓秒','空景轉場秒','預估總秒','估算依據'].map(k=>'第'+n+'幕'+k)),'AI總預估秒','AI送審條件','第一幕排演秒','第二幕排演秒','第三幕排演秒','AI 評分版本','AI 校園可行性15',...[1,2,3].flatMap(n=>['地點','可行狀態','地點分','動作分','安全分','不切實際動作','理由','建議'].map(k=>'第'+n+'幕'+k))];const groupRows=[headers],individualRows=[[...headers,'座號','姓名','身分','小組加權80分','個人等第','個人20分','個人總分']];for(const r of records){const {g,ai,grade,submission,upload,feedback,aiVersion}=r;const a=ai.data,t=grade.data;const base=[String(g.className),String(g.groupLabel),submission.error?'讀取失敗':submission.data?'已送審':'未送審',...criteria.map(([k])=>scoreOf(a,k)),totalAI(a),date(a?.reviewedAt),aiVersion,...criteria.map(([k])=>t?.rubric?.[k]?gradeValue(k,t.rubric[k]):''),t?.score??'',t?.status||'',date(t?.gradedAt),t?.feedback||'',feedback.data?.feedback||'',[['AI',ai],['教師',grade],['送審',submission],['上傳',upload],['回饋',feedback]].filter(([k,x])=>x.error).map(([k,x])=>k+':'+x.error).join('；')];base.push(...timingRows(a).flatMap(t=>t?[t.spokenChars,t.speech,t.action,t.emotion,t.pause,t.transition,t.totalSeconds,t.evidence]:Array(8).fill('')),a?.timingBreakdown?.totalSeconds??'',a?.rubricVersion===3&&a.actionPolicyVersion===1?(a.eligible?'達標':'未達標'):a?'舊版須重評':'',...(submission.data?.rehearsalSeconds||['','','']));base.push(a?(a.rubricVersion===3?(a.actionPolicyVersion===1?'五項新版（動作可行性強化）':'五項舊版'):'四項舊版'):'',scoreOf(a,'feasibility'),...[1,2,3].flatMap(n=>{const f=a?.scenes?.find(s=>s.number===n)?.feasibility;return f?[f.location,f.status,f.locationScore,f.actionScore,f.safetyScore,f.unrealisticAction===true?'是':f.unrealisticAction===false?'否':'未評估',f.reason,f.suggestion]:Array(8).fill('');}));groupRows.push(base);for(const m of g.members||[]){const seat=String(m.seatNo).padStart(2,'0'),level=t?.individualGrades?.[seat]||'',personal=({A:20,B:16,C:12,D:8,E:4}[level]??''),weighted=Number.isFinite(t?.score)?Math.round(t.score*.8):'';individualRows.push([...base,seat,m.name||'',m.isLeader?'組長':'組員',weighted,level,personal,weighted===''||personal===''?'':weighted+personal]);}}if(!records.length)throw Error('目前沒有小組');if(window.XLSX){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(groupRows),'小組評分');XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(individualRows),'個人成績');XLSX.writeFile(wb,'微電影_AI與教師評分.xlsx');}else{const safe=v=>escapeCSV(typeof v==='string'&&/^[\s]*[=+\-@]/.test(v)?"'"+v:v);download('微電影_AI與教師評分.csv',individualRows.map(r=>r.map(safe).join(',')).join('\r\n'),'text/csv;charset=utf-8');}state.textContent='已匯出 '+records.length+' 組；未評分保留空白。';}catch(e){state.textContent='匯出失敗：'+(e.code||e.message);}finally{busy=false;exp.disabled=false;}});
 button(tools,'列印目前評分畫面',()=>window.print());document.getElementById('classFilter')?.addEventListener('change',()=>{if(content.isConnected)refresh();});await refresh();
}
if(teacherHost){let started=false;authApi.onAuthStateChanged(auth,u=>{if(u&&!started){started=true;startTeacher();}if(!u){started=false;teacherHost.textContent='請先登入教師帳號';}});} 
if(studentHost){window.addEventListener('filmgroup:loaded',e=>{if(e.detail?.groupId)startStudent(e.detail.groupId)});const existing=document.getElementById('filmGroupWorkspace');if(existing&&existing.dataset.groupId)startStudent(existing.dataset.groupId);else {const note=make('p',studentHost,'⏳ 尚未取得小組編號。請先登入學生帳號、確認教師已匯入分組；若分組已顯示，可按「重新讀取我的分組」。');note.setAttribute('role','status');}authApi.onAuthStateChanged(auth,u=>{if(!u&&studentHost){studentFeedbackStop?.();studentFeedbackStop=null;studentHost.replaceChildren();make('p',studentHost,'🔐 請先登入正式學生帳號。學生只有在雲端分組讀取成功後才會出現交件狀態；組長才有送交按鈕。');}});}
})();

