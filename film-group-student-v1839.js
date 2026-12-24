/* V18.33-repair: read existing sources; prevent destructive imports. */
// v17.96 單一編輯區：小隊個人稿＋組長三幕共享稿；開場先學 AI 提示詞。
// v17.95 草稿可留空，完成時才檢查欄位；不變動既有星星。
// v17.88 微電影小組共用資料 / 個人任務；不操作原有星星與個人企畫。
(async()=>{
'use strict';
const root=document.getElementById('filmGroupWorkspace'); if(!root)return;
const h=(tag,text,parent)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent?.append(e);return e};
function studentTip(e){return /^(請先選擇|請選擇|每位演員|同一場景|預估秒數|單欄超過|單幕超過|其他裝置|其他分頁|你目前不是|不能將|舊分工|劇情 原有|台詞 原有)/.test(e.message||'')?e.message:'請稍後再試，或請老師協助'}
const msg=(t)=>{status.textContent=t};
const status=h('p','讀取分組資料中…',root);status.className='film-group-status';
const container=h('div','',root);
const refresh=mkRefresh();function mkRefresh(){const b=document.createElement('button');b.type='button';b.textContent='🔄 重新讀取我的分組';b.style.margin='8px 0';root.insertBefore(b,container);b.onclick=()=>{if(container.querySelector('[data-dirty="1"]')||document.querySelector('#filmSceneAssignments [data-dirty="1"]')){if(!confirm("尚有未儲存文字。請先複製或下載原稿。確定重新讀取？"))return;}loadStudent();};return b;}

const mk=(tag,parent,text)=>h(tag,text,parent);
let auth,db,fs,authListenerInstalled=false,authLoading=false,groupId='',membership=null,group=null,uid='',myDoc=null;
let stagedText='',mineReadable=false;
let unsubscribeShared=null, unsubscribeDrafts=null, sharedPreviewUpdater=null;
const work=['導演／統籌','編劇／台詞','分鏡／鏡頭設計','攝影','演員／表演','場記／進度','道具／場景','素材整理','其他'];
function input(parent,label,value='',rows=0){const l=mk('label',parent,label);l.style.display='block';l.style.margin='8px 0';const i=mk(rows?'textarea':'input',l);i.style.width='100%';i.style.padding='9px';if(rows)i.rows=rows;i.value=value||'';return i;}
function btn(parent,title,fn){const b=mk('button',parent,title);b.type='button';b.style.margin='6px';b.onclick=fn;return b;}
function workshopLink(parent){
 const a=mk('a',parent,'📚 開啟 AI 編劇提示詞教學｜18 組提示詞');
 a.href='film-prompt-workshop.html?v=18.29b#bank';a.target='_blank';a.rel='noopener noreferrer';
 a.style.cssText='display:block;width:fit-content;max-width:100%;margin:10px 0;padding:10px 14px;border:1px solid #9fb0dc;border-radius:12px;background:linear-gradient(110deg,#eef0ff,#e6f7f3);color:#314d93;font-weight:800;text-decoration:none;line-height:1.5';
 a.title='另開分頁，保留目前劇本編輯畫面';
 return a;
}
function select(parent,label,options,value){const l=mk('label',parent,label+'　');const e=mk('select',l);e.append(new Option('請選擇',''));options.forEach(v=>e.append(new Option(v,v)));if(value&&!options.includes(value))e.append(new Option(value+'（舊分工，請教師確認）',value));e.value=value||'';return e;}
// 固定三個場景，不以原稿長短決定場景數；超過第三場的原稿不遺失。
function sections(raw){
 const text=String(raw||'').replace(/\r/g,'').trim();
 if(!text)return ['','',''];
 const lines=text.split('\n');
 const header=line=>/^\s*(?:第[一二三1-3]+[幕場景]|場景\s*[1-3]|scene\s*[1-3])(?:\s|[：:｜]|$)/i.test(line);
 let parts=[];
 if(lines.some(header)){
  let pre=[];
  for(const line of lines){if(header(line))parts.push(line);else if(parts.length)parts[parts.length-1]+='\n'+line;else pre.push(line);}
  if(pre.join('').trim())parts[0]=pre.join('\n')+'\n'+(parts[0]||'');
 }else{
  const useful=lines.map(v=>v.trim()).filter(Boolean);
  const per=Math.max(1,Math.ceil(useful.length/3));
  parts=[0,1,2].map(i=>useful.slice(i*per,(i+1)*per).join('\n'));
 }
 if(parts.length>3)parts=[parts[0],parts[1],parts.slice(2).join('\n\n')];
 while(parts.length<3)parts.push('');
 return parts.map(x=>x.trim());
}
const sceneNames=['場景一｜故事開端','場景二｜事件發展','場景三｜結局與核心價值'];
function sceneDrafts(){const raw=Array.isArray(group?.scenes)?group.scenes:[];
 return [0,1,2].map(i=>({number:i+1,content:String(raw[i]?.content||'')}));
}
function scriptText(t){return [['拍攝地點',t.location],['出場人物',t.characters],['劇情與人物動作',t.plot],['角色台詞',t.dialogue],['鏡頭與畫面',t.shots],['預估秒數',t.seconds],['補充',t.content]].filter(([,v])=>String(v||'').trim()).map(([k,v])=>k+'：'+v).join('\n');}

async function fetchGroup(){const s=await fs.getDocFromServer(fs.doc(db,'filmGroups',groupId));if(!s.exists())throw Error('教師尚未建立小組資料');const d=s.data();if(String(d.className)!==String(membership.className)||!Array.isArray(d.members)||!d.members.some(m=>Number(m.seatNo)===Number(membership.seatNo)))throw Error('小組成員與登入資料不符，請教師核對，不可儲存');group=d;}
async function fetchMine(){const s=await fs.getDocFromServer(fs.doc(db,'filmGroups',groupId,'contributions',uid));myDoc=s.exists()?s.data():{};mineReadable=true;}
function previewImport(){
 const preview=mk('section',container);preview.style.cssText='padding:12px;background:#fff;border:1px solid #bcd5ea;border-radius:12px;margin:10px 0';
 mk('h3',preview,'📤 上傳之前的小組討論檔案');
 mk('p',preview,'可先選 TXT／Word（.docx）檔案或貼上 Google 文件文字。教師尚未匯入分組名單時，可以先讀取預覽，但不會儲存到小組劇本。');
 const file=mk('input',preview);file.type='file';file.accept='.txt,.docx,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document';file.style.cssText='display:block;width:100%;margin:10px 0;padding:10px;background:#f0f7ff;border:1px dashed #79a8cd;border-radius:8px';file.setAttribute('aria-label','選擇之前的小組討論檔案');
 const raw=input(preview,'或貼上之前 Google 文件的討論文字',stagedText,5);
 const note=mk('p',preview,'');note.style.fontWeight='bold';
 file.onchange=async()=>{const f=file.files?.[0];if(!f)return;try{
 if(f.size>2*1024*1024)throw Error('檔案不可超過 2MB');
 if(/\.docx$/i.test(f.name)){if(!window.mammoth)throw Error('Word 讀取元件尚未載入，請稍後重試或改用 TXT');const r=await window.mammoth.extractRawText({arrayBuffer:await f.arrayBuffer()});raw.value=r.value;}
 else if(/\.txt$/i.test(f.name))raw.value=await f.text();else throw Error('僅支援 TXT／DOCX；Google 文件可先下載為 Word');
 stagedText=raw.value;note.textContent='✅ 已讀取 '+f.name+'（'+raw.value.length+' 字），請確認內容，再繼續。';
 }catch(e){note.textContent='讀不到檔案，請改用 TXT 或貼上文字。';}};
 btn(preview,'👀 預覽已讀取的討論與分幕',()=>{stagedText=raw.value;const old=preview.querySelector('[data-staged-preview]');old?.remove();const panel=mk('div',preview);panel.dataset.stagedPreview='1';
 if(!stagedText.trim()){panel.textContent='請先選擇檔案或貼上文字。';return;}
 const parts=sections(stagedText);mk('p',panel,'已讀取 '+stagedText.length+' 字；分幕預覽共 '+parts.length+' 段。');parts.forEach((x,i)=>{const d=mk('details',panel);mk('summary',d,'第 '+(i+1)+' 段');const pre=mk('p',d,x);pre.style.whiteSpace='pre-wrap';});
 mk('p',panel,'教師匯入分組並用學生帳號登入後，在此頁按「確認並儲存全組共用內容」才能讓組員看到。');
 });
}
async function init(){try{
 if(authListenerInstalled)return;
 const cfg=window.COURSE115_FIREBASE_CONFIG;if(!cfg?.enabled)throw Error('Firebase 尚未啟用');
 const [am,au,f]=await Promise.all([import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js')]);
 const app=am.getApps().length?am.getApp():am.initializeApp(cfg);auth=au.getAuth(app);db=f.getFirestore(app);fs=f;
 if(authListenerInstalled)return;
 authListenerInstalled=true;
 au.onAuthStateChanged(auth,()=>{if(auth.currentUser?.uid!==uid||!group)loadStudent();});
}catch(e){container.replaceChildren();previewImport();msg('暫時無法開啟小組劇本，請稍後再試。');}}
let reloadAfterLoad=false;async function loadStudent(){if(unsubscribeShared){unsubscribeShared();unsubscribeShared=null;}if(unsubscribeDrafts){unsubscribeDrafts();unsubscribeDrafts=null;}sharedPreviewUpdater=null;if(authLoading){reloadAfterLoad=true;return;}authLoading=true;try{
 document.getElementById('filmSceneAssignments')?.remove();
 const host=document.getElementById('filmGroupAssignmentsEntry');
 if(host && !document.getElementById('filmAssignmentLoading')){
  const p=document.createElement('p');p.id='filmAssignmentLoading';p.setAttribute('role','status');
  p.textContent='正在檢查登入與分組；只有組長可指定分工，其他組員可查看。';host.append(p);
 }
 const user=auth.currentUser;groupId='';membership=null;group=null;myDoc=null;uid='';
 if(!user||user.isAnonymous){container.replaceChildren();previewImport();msg('目前尚未登入正式學生帳號。可先預覽討論資料；登入後本頁會自動重新載入分組。');return;}
  uid=user.uid;
  // 從 Firebase 正式學生登入信箱取得班級與座號，不以舊 students 文件當唯一來源。
  const match=String(user.email||'').toLowerCase().match(/^python1151-(\d{3})-(\d{2})@student\.course115\.local$/);
  if(!match){container.replaceChildren();previewImport();msg('請由闖關地圖使用正式學生帳號登入後重新開啟此頁。');return;}
  const studentClass=match[1],studentSeat=match[2];
  const s=await fs.getDocFromServer(fs.doc(db,'filmSeatMemberships',studentClass+'_'+studentSeat));
  if(!s.exists()){container.replaceChildren();previewImport();msg('教師尚未匯入 '+studentClass+' 班 '+studentSeat+' 號的分組。可以先預覽舊討論檔，但暫時不會存入小組。');return;}
  membership=s.data();
  if(String(membership.className)!==studentClass||Number(membership.seatNo)!==Number(studentSeat))throw Error('分組名單與登入的班級座號不符');groupId=String(membership.groupId||'');if(!/^[0-9]{3}_[A-Za-z0-9_-]{1,30}$/.test(groupId))throw Error('小組代碼格式錯誤');
  const me=window.STORE?.me?.();if(me&&(String(me.cls)!==String(membership.className)||Number(me.seat)!==Number(membership.seatNo)))throw Error('地圖登入身分與 Firebase 帳號不一致；請使用同一名學生帳號登入');
  await fetchGroup();mineReadable=false;try{await fetchMine();}catch(e){myDoc={};console.warn('個人原稿讀取失敗，停止個人儲存',e);}render();
}catch(e){container.replaceChildren();previewImport();msg('讀不到分組，請老師確認你的帳號與組別。');const p=document.getElementById('filmAssignmentLoading');if(p)p.textContent='目前無法顯示分工。';}finally{authLoading=false;if(reloadAfterLoad){reloadAfterLoad=false;loadStudent();}}}
function myCanonicalSeat(){return String(membership?.seatNo||'');}
function isLeader(){return Number(group?.leaderSeatNo||group?.members?.find(m=>m.isLeader)?.seatNo)===Number(myCanonicalSeat());}
function legacyTaskLabel(t){return [t.role,t.task].filter(Boolean).join('｜')||'編寫劇本';}
function textFromOldTask(t){
 if(!t)return '';
 const bits=scriptText(t);
 // 舊式純文字只存 content，不要重複輸出「補充：」。
 return (Object.keys(t).some(k=>['plot','dialogue','shots','location','characters','seconds'].includes(k)&&String(t[k]||'').trim()))?bits:String(t.content||'');
}
// v18.00: collect per-scene guided plan without replacing any hand-written draft.
const guidedSceneNo=fields=>Number((String(fields?.scene||'').match(/[123]/)||[])[0])||0;
const guidedContent=(fields,i)=>[
 ['故事主題',fields.theme],['片名',fields.title],['核心訊息',fields.message],
 ['開場',fields.opening],['本場景構想',fields['act'+i]],['AI 提問詞',fields.prompt]
].filter(([,v])=>String(v||'').trim()).map(([k,v])=>k+'：'+String(v).trim()).join('\n');
const fixedScenes=()=>Array.from({length:3},(_,i)=>({number:i+1,...sceneAtNumber(group?.scenes,i+1)}));
const mySeat=()=>myCanonicalSeat().padStart(2,'0');
function isDirector(i){return String(fixedScenes()[i-1]?.directorSeatNo||'').padStart(2,'0')===mySeat();}
function guidedFromStore(){try{return window.STORE?.level?.('filmPrep','FP_GUIDED')?.extra?.guidedPlan?.fields||null;}catch{return null;}}
// AI guidance remains in the student's original learning record; never auto-copy to group documents.
function syncGuided(){msg('AI 構想保留在原學習紀錄；請在先前的草稿查看，或手動複製到自己的劇本。');}

function sections72(texts,compare=false){
 const head=/^[\s#=【〔「＊*\-]*(?:第\s*([一二三123１２３])\s*(?:幕|場景|場)|(?:場景|幕|場次)\s*([一二三123１２３]))(?![0-9０-９])/
 const parts=[[],[],[]]
 texts.forEach((text,index)=>{
  let n=index,lines=[]
  function flush(){
   const block=lines.join('\n').trim();lines=[]
   if(!block||!parts[n])return
   if(!parts[n].some(x=>x.replace(/\s/g,'')===block.replace(/\s/g,'')))parts[n].push(block)
  }
  for(const line of String(text||'').replace(/\r/g,'').split('\n')){
   const m=line.match(head)
   if(!m){lines.push(line);continue}
   flush();n='一二三123１２３'.indexOf(m[1]||m[2])%3
   const rest=line.slice(m[0].length).replace(/^[\s】〕|｜:：=-]+/,'')
   if(rest&&!(compare&&/^[【〔]/.test(line.trim())&&/[】〕]$/.test(line.trim())))lines.push(rest)
  }
  flush()
 })
 return parts.map(a=>a.join('\n'))
}
function repeated71(texts){
 texts=sections72(texts,true)
 const normalized=texts.map(text=>String(text||'').normalize('NFKC').split(/\r?\n/).map(line=>line.trim())
 .filter(line=>! /^(?:導演|場景導演|拍攝者|攝影|組長|組員|演員|出場演員|拍攝地點|地點|場地|預估時間|預估秒數|場景|人物|道具|班級|片名|編劇|分工)\s*:[^。！？「」]*$/.test(line))
 .map(line=>line.replace(/^(?:【?第\s*[123一二三]\s*幕|場景\s*[123一二三])\s*[:】]?\s*/,'')
 .replace(/^[〔【(\[]?\d{1,3}(?::\d\d)?\s*[-–—~至]\s*\d{1,3}(?::\d\d)?\s*秒?[】)〕\]]?\s*:?/,'')
 .replace(/^(?:劇本|台詞|對白|劇情與動作|劇情|鏡頭|畫面)\s*:/,''))
 .join('').replace(/[^\p{L}\p{N}]/gu,''))
 const pairs=[]
 for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)if(normalized[i]&&normalized[i]===normalized[j])pairs.push([i,j])
 if(!pairs.length)return ''
 return pairs.length===3?'三幕正文相同':pairs.map(([a,b])=>'第 '+(a+1)+' 幕與第 '+(b+1)+' 幕正文相同').join('、')
}

function sceneNumber(x){const m=String(x??'').normalize('NFKC').match(/[123一二三]/);return m?({'一':1,'二':2,'三':3}[m[0]]||Number(m[0])):0;}
function tasksOf(d){const tasks=Array.isArray(d?.tasks)?d.tasks.filter(t=>t&&typeof t==='object').map(t=>({...t})):[];const legacy={role:d?.role||'',scene:d?.scene||'',task:d?.task||'',content:d?.content||'',plot:d?.plot||'',dialogue:d?.dialogue||'',shots:d?.shots||'',location:d?.location||'',characters:d?.characters||'',seconds:d?.seconds||''};if(!tasks.length&&textFromOldTask(legacy).trim()){
 const a=legacy.content.split(/^[ \t]*第[ \t]*([123一二三])[ \t]*幕[ \t]*$/m)
 if(a.length===7&&!a[0].trim()&&[1,3,5].every((k,i)=>sceneNumber(a[k])===i+1)&&!legacy.plot&&!legacy.dialogue&&!legacy.shots&&!legacy.location&&!legacy.characters&&!legacy.seconds){
 for(let i=0;i<3;i++)tasks.push({...legacy,scene:'第 '+(i+1)+' 幕',content:a[2*i+2].trim()})
 }else tasks.push(legacy)
 }return tasks;}
function sceneAtNumber(list,i){if(!Array.isArray(list))return {};return list.find(x=>Number(x?.number)===i)||((list[i-1]?.number==null)?list[i-1]:null)||{};}
function protectText(old,next,label){if(String(old??'').trim()&&!String(next??'').trim())throw Error(label+' 原有文字不可清空；請先保留原稿');}
function backupBeforeWrite(label,data){const key='film-rescue-backup69:'+uid+':'+groupId+':'+label+':'+(Math.floor(Date.now()/60000)%5);try{localStorage.setItem(key,JSON.stringify(data));}catch(e){throw Error('無法建立本機原稿備份，已停止儲存');}}
async function updateScenes(mutator){
 const g=groupId,owner=uid,ref=fs.doc(db,'filmGroups',g);
 await fs.runTransaction(db,async tx=>{
  const s=await tx.get(ref);if(!s.exists())throw Error('找不到小組');if(auth.currentUser?.uid!==owner||groupId!==g||uid!==owner)throw Error('登入身分已變更，已停止儲存');
  const existing=s.data(),raw=Array.isArray(existing.scenes)?existing.scenes:[];
  if(raw.length>3||raw.some((v,i)=>v?.number!=null&&Number(v.number)!==i+1))throw Error('場景順序異常，請先下載原稿由教師核對，不自動重排');
  const scenes=Array.from({length:3},(_,i)=>({number:i+1,...(raw[i]||{})}));
  backupBeforeWrite('scenes',{scenes:existing.scenes||[],sourceText:existing.sourceText||''});
  const next=mutator(scenes,existing);if(!next)return;
  // Compatible with the existing filmGroups Firestore rules: change only allowed keys.
  tx.update(ref,{sourceText:String(existing.sourceText||''),scenes:next,updatedAt:fs.serverTimestamp(),sourceUpdatedBy:uid});
 });
 await fetchGroup();
}
function buildImprovePrompt(sceneNo,part,story,dialogue,idea){
 const request=part==='dialogue'?'優化本場景的台詞，使語氣自然、角色分明、符合國中校園演出；保留角色的原意。':'檢查劇情的因果、人物動作和銜接，提出兩種可以實際拍攝的修改建議。';
 return ['你是協助國中生拍攝校園微電影的編劇顧問。','我們負責第 '+sceneNo+' 場景。',
 '本場景原始構想：\n'+(idea||'尚在構思'), '目前劇情：\n'+(story||'尚在構思'),
 '目前台詞：\n'+(dialogue||'尚未撰寫'), '請協助：'+request,
 '限制：不可更換原有核心價值或主要角色；拍攝以校內可行的場地和現有道具為主。',
 '請依「問題／建議 A／建議 B／為什麼」四段簡短回答；不要直接替學生決定定稿。'].join('\n\n');
}
function render(){
 document.getElementById('filmSceneAssignments')?.remove();
 container.replaceChildren();
 msg('已開啟小組劇本。');
 const box=mk('div',container);box.style.cssText='background:linear-gradient(120deg,#edf5ff,#f2f8ff);border:2px solid #a3c1ef;border-radius:16px;padding:16px;margin-bottom:14px';
 mk('h3',box,'🎬 '+membership.className+' 班｜第 '+membership.groupLabel+' 組');
 const roster=(group.members||[]).map(m=>String(m.seatNo).padStart(2,'0')+(m.isLeader?'（組長）':'')).join('、');
 mk('p',box,'組員座號：'+roster);
 mk('p',box,isLeader()?'你的身分：組長。你可以編輯「全組共享正式劇本」，每次儲存全組都看得到。':'你的身分：組員。請選一個場景寫作並儲存，組長會把各人稿件整理到共享劇本。');
 document.getElementById('filmGroupWorkspace')?.setAttribute('data-group-id',groupId);window.dispatchEvent(new CustomEvent('filmgroup:loaded',{detail:{members:group.members||[],groupId}}));
 const guide=mk('div',container);guide.style.cssText='padding:14px;background:#fff8e6;border:1px solid #ecc878;border-radius:12px;margin-bottom:14px';
 mk('strong',guide,'🚦 下一步：① 組長先指定三場景分工 → ② AI 提示詞闖關 → ③ 組員寫稿 → ④ 場景導演整理 → ⑤ 全組查看');
 mk('p',guide,'第一步的分工已移到 AI 提示詞闖關上方；先確認場景導演、拍攝者、演員與角色，再開始提問詞與編劇。');
 const jump=btn(guide,'🤖 回到 AI 提示詞五站',()=>document.getElementById('filmPromptEntry')?.scrollIntoView({behavior:'smooth',block:'start'}));
 jump.style.cssText='background:#6753bd;color:white';
 const assignJump=btn(guide,isLeader()?'👑 先指定三場景與分工':'👀 查看我的場景分工',()=>document.getElementById('filmSceneAssignments')?.scrollIntoView({behavior:'smooth',block:'start'}));
 assignJump.style.cssText='background:#107968;color:white;font-weight:800;padding:12px';
 if(isLeader())btn(guide,'👑 修訂組員劇本',()=>leaderPanel.scrollIntoView({block:'start'}))
 const rescue=mk('section',container);rescue.style.cssText='background:#effbf6;border:2px solid #55a996;padding:14px;border-radius:14px;margin:12px 0';
 mk('h3',rescue,'📚 先前的草稿');
 mk('p',rescue,'各來源分開顯示。若三幕文字集中在一欄，請閱讀全文再複製至正確幕；不會自動覆蓋或重新分組。');
 const results=mk('div',rescue);const sourceRows=[];
 function readable(obj){const skip=/^(uid|email|groupId|createdAt|updatedAt|revision|id|source|status|version|url|className|seatNo|name|uploadedBy|timestamp|.*Hash)$/i;return Object.entries(obj||{}).filter(([k])=>!skip.test(k)).map(([k,v])=>typeof v==='string'&&!/^https?:/.test(v)?v:typeof v==='object'&&v?readable(v):'').filter(Boolean).join('\n')}
 function addSource(label,text){if(!String(text??'').trim()||sourceRows.some(x=>x.label===label&&x.text===String(text)))return;const d=mk('details',results);mk('summary',d,label);const p=mk('pre',d,String(text));p.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:460px;overflow:auto';sourceRows.push({label,text:String(text)});btn(d,'複製原稿',async()=>{try{await navigator.clipboard.writeText(String(text));msg('已複製原稿，可貼入自己的編輯框。');}catch{msg('請手動選取原稿文字複製。');}});}
 function splitExplicitActs(text){const lines=String(text||'').replace(/\r/g,'').split('\n');const hits=[];lines.forEach((line,i)=>{const m=line.match(/^\s*第\s*([一二三123])\s*幕\s*$/);if(m)hits.push([sceneNumber(m[1]),i]);});if(hits.length!==3||hits.some(([n],i)=>n!==i+1))return [];return hits.map(([n,start],i)=>({number:n,text:lines.slice(start+1,hits[i+1]?.[1]??lines.length).join('\n').trim()}));}
 function localSources(){for(let i=1;i<=3;i++){const s=sceneAtNumber(group.scenes,i),f=sceneAtNumber(group.finalizedScenes,i);addSource('第 '+i+' 幕｜導演劇情',s.content);addSource('第 '+i+' 幕｜導演台詞（可能包含其他幕）',s.dialogue);for(const a of splitExplicitActs(s.dialogue))addSource('第 '+a.number+' 幕｜依第 '+i+' 幕原稿的明確標題分段（需核對）',a.text);addSource('第 '+i+' 幕｜組長共享稿',f.content);addSource('第 '+i+' 幕｜AI 構想',s.promptIdea);}addSource('小組原始討論',group.sourceText);for(const t of tasksOf(myDoc))addSource('我的個人稿｜'+(t.scene||'未標明幕'),textFromOldTask(t));if(myDoc.content&&!tasksOf(myDoc).some(t=>textFromOldTask(t)===myDoc.content))addSource('我的完整原稿',myDoc.content);}
 localSources();
 const rescueStatus=mk('p',rescue,'已列出小組及自己的可讀原稿；按下方按鈕查閱其他來源。');
 const scanOther=btn(rescue,'🔍 查看其他原稿',async()=>{const g=groupId,owner=uid;const report=[];try{const c=await fs.getDocsFromServer(fs.collection(db,'filmGroups',g,'contributions'));if(g!==groupId||owner!==uid||!rescue.isConnected)return;for(const doc of c.docs){const d=doc.data();for(const t of tasksOf(d))addSource('組員 '+String(d.seatNo||'?')+'｜'+(t.scene||'未標明幕'),textFromOldTask(t));if(d.content&&!tasksOf(d).some(t=>textFromOldTask(t)===d.content))addSource('組員 '+String(d.seatNo||'?')+'｜完整原稿',d.content);}}catch(e){report.push('個人稿讀取失敗：'+studentTip(e));}for(const col of ['filmScriptUploads','filmScriptSubmissions']){try{const snap=await fs.getDocFromServer(fs.doc(db,col,g));if(g!==groupId||owner!==uid||!rescue.isConnected)return;if(snap.exists()){const d=snap.data();addSource(col==='filmScriptUploads'?'已上傳 TXT':'正式送審原稿',d.fileText||d.scriptText||readable(d.scenes));}}catch(e){report.push((col==='filmScriptUploads'?'上傳稿':'送審稿')+' 讀取失敗：'+studentTip(e));}}try{const snap=await fs.getDocFromServer(fs.doc(db,'students',owner));if(g!==groupId||owner!==uid||!rescue.isConnected)return;if(snap.exists()){const d=snap.data();for(const [label,m] of [['正式課程',d.courseProgress?.['11601']?.modules?.filmPrep],['以前的練習',d.progress?._mods?.filmPrep],['以前的作業',d.modules?.filmPrep]]){const levels=m?.levels||{};for(const k of ['FP_GUIDED','FP_PLAN','FP_TEAM'])if(levels[k]?.extra)addSource(label+'｜'+({FP_GUIDED:'故事構想',FP_TEAM:'分工',FP_PLAN:'企畫'})[k],readable(levels[k].extra));}}}catch(e){report.push('個人學習紀錄讀取失敗：'+studentTip(e));}rescueStatus.textContent='可查看 '+sourceRows.length+' 份原稿。'+report.join('；');});
 scanOther.click();
 btn(rescue,'📥 下載目前列出的全部原稿',()=>downloadUTF8('小組原稿_'+groupId+'.txt',sourceRows.map(x=>'【'+x.label+'】\n'+x.text).join('\n\n====================\n\n')));
 const workPanel=mk('section',container);workPanel.style.cssText='border:2px solid #76a5cc;border-radius:15px;background:#fff;padding:16px;margin:14px 0';
 mk('h3',workPanel,'📝 我的場景構想與個人草稿（全組可讀）');
 mk('p',workPanel,'切換幕次可繼續編寫。按一次儲存，就會一起存下這次編輯的各幕個人稿。小組共享稿由組長另外整理。');
 const taskList=tasksOf(myDoc);const readWarning= !mineReadable&&mk('p',workPanel,'目前無法確認個人原稿。請再試一次讀取，原稿不會被空白取代。');
 const selection=select(workPanel,'我負責的場景',['第 1 幕','第 2 幕','第 3 幕'],'第 '+(sceneNumber(taskList.find(t=>sceneNumber(t.scene))?.scene)||1)+' 幕');

 const label=mk('label',workPanel,'我的劇本草稿');label.style.cssText='display:block;font-weight:800;margin:12px 0 4px';
 const editor=mk('textarea',workPanel);editor.setAttribute('aria-label','我的劇本草稿');editor.rows=11;editor.placeholder='例如：\n地點：中庭\n人物：小杰、小安\n劇情：小杰發現長椅旁多了一張紙條……\n台詞：小安：「你看過這個嗎？」\n鏡頭：紙條特寫 → 角色反應';editor.style.cssText='width:100%;min-height:210px;padding:14px;border:2px solid #91b8db;border-radius:12px;font:inherit;line-height:1.7';
 const hint=mk('p',workPanel,'');hint.style.cssText='padding:8px 10px;background:#edf6ff;border-radius:9px';
 const localDrafts=new Map();
 function findTask(scene){return taskList.find(t=>sceneNumber(t.scene)===sceneNumber(scene)&&t.source!=='guided-prompt-v1800'&&textFromOldTask(t).trim())||taskList.find(t=>sceneNumber(t.scene)===sceneNumber(scene)&&t.source!=='guided-prompt-v1800');}
 function loadEditor(){const sc=selection.value;editor.value=localDrafts.has(sc)?localDrafts.get(sc):textFromOldTask(findTask(sc));hint.textContent='目前編輯：'+sc+'；這是你的個人稿，按「儲存我的場景草稿」後，全組可以在下方看到，組長可帶入共享版。';}
 selection.addEventListener('change',()=>{loadEditor();if(auto70.checked)hint.textContent=selection.value+'｜自動儲存已開啟，請等候儲存確認再離開。'});editor.addEventListener('input',()=>{editor.dataset.dirty='1';localDrafts.set(selection.value,editor.value);hint.textContent='⚠️ 有未儲存文字，請按「儲存我的場景草稿」。';});loadEditor();
 const duplicate71=mk('p',workPanel,'')
 duplicate71.style.cssText='background:#fff1dd;color:#793e08;padding:12px;font-weight:bold';duplicate71.setAttribute('role','status')
 function check71(){
  const match=repeated71(['第 1 幕','第 2 幕','第 3 幕'].map(n=>localDrafts.get(n)??textFromOldTask(findTask(n))))
  duplicate71.hidden=!match
  duplicate71.textContent=match?match+'。草稿仍可儲存。相同劇情只算一次，請核對幕次並補上不同情節。':''
 }
 editor.addEventListener('input',check71)
 const progress=mk('p',workPanel,'目前狀態：'+(myDoc.status||'未開始'));progress.style.fontWeight='bold';
 const autoLabel=mk('label',workPanel);autoLabel.style.cssText='display:block;margin:12px 0'
 const auto70=mk('input',autoLabel);auto70.type='checkbox';auto70.checked=false
 autoLabel.append(' 自動儲存個人稿（停筆 5 秒後存入雲端，全組可讀）')
 let timer70,waiting70=false,composing70=false,attempt70=0
 function schedule70(ms=5000){
  clearTimeout(timer70)
  if(!auto70.checked||!current()||composing70||!localDrafts.size)return
  timer70=setTimeout(()=>{
   if(!current()||!auto70.checked||composing70||!localDrafts.size)return
   if(draftBtn.disabled||retry69.disabled){schedule70(1000);return}
   if(!navigator.onLine){waiting70=true;report('網路中斷，請留在本頁。恢復連線後會重試。');return}
   if([...localDrafts.values()].some(v=>v.trim()))saveMine(false,true)
  },ms)
 }
 auto70.onchange=()=>{waiting70=false;attempt70=0;schedule70();hint.textContent=auto70.checked?'自動儲存已開啟。組員可以讀到儲存的草稿。':'請按「儲存我的場景草稿」儲存。'}
 editor.addEventListener('compositionstart',()=>{composing70=true;clearTimeout(timer70)})
 editor.addEventListener('compositionend',()=>{composing70=false;schedule70()})
 editor.addEventListener('input',()=>{
  attempt70=0;waiting70=false;schedule70()
  if(auto70.checked)hint.textContent='已編輯，等候自動儲存。'
 })
 window.addEventListener('online',()=>{if(waiting70&&current())schedule70(600)})
 const draftBtn=btn(workPanel,'💾 儲存我的場景草稿',()=>saveMine(false));
 const completeBtn=btn(workPanel,'✅ 標記這份劇本已完成',()=>saveMine(true));
 draftBtn.style.cssText='background:#196aa0;color:white;padding:12px';completeBtn.style.cssText='background:#e7f2e9;color:#16623b;padding:12px';
 const result=mk('p',workPanel,'');
 result.setAttribute('role','status');result.style.cssText='padding:12px;background:#fff7dc;font-weight:bold;white-space:pre-wrap';
 const report=t=>{result.textContent=t;msg(t)};
 const owner=uid,gid=groupId;
 const origins=new Map();
 const key69='film69:'+JSON.stringify([owner,gid]);
 function cache69(){
  try{
   if(!localDrafts.size)sessionStorage.removeItem(key69)
   else sessionStorage.setItem(key69,JSON.stringify([...localDrafts].map(([n,v])=>[n,v,textFromOldTask(origins.get(n))])))
  }catch{hint.textContent='此頁暫時無法保留未存稿，請先下載文字備份。'}
 }
 try{
  const pending=JSON.parse(sessionStorage.getItem(key69)||'[]')
  for(const [n,v,old] of pending){
   if(!['第 1 幕','第 2 幕','第 3 幕'].includes(n)||!v||v===textFromOldTask(findTask(n)))continue
   localDrafts.set(n,v);origins.set(n,old===textFromOldTask(findTask(n))?findTask(n):{content:old,scene:n})
  }
  if(localDrafts.size){
   selection.value=[...localDrafts.keys()][0];loadEditor();editor.dataset.dirty='1'
   hint.textContent='已找回本分頁未儲存的文字。請核對後再按儲存。'
  }
 }catch{}
 check71();
 const retry69=btn(workPanel,'重新讀取我的雲端草稿',async()=>{
  retry69.disabled=true
  try{
   const snap=await fs.getDocFromServer(fs.doc(db,'filmGroups',gid,'contributions',owner))
   if(!current())return
   const data=snap.exists()?snap.data():{}
   if(readWarning)readWarning.remove();myDoc=data;mineReadable=true;taskList.splice(0,taskList.length,...tasksOf(data))
   loadEditor();check71();progress.textContent='目前狀態：'+(data.status||'未開始')
   report(localDrafts.size?'已讀取。編輯中的文字仍保留，請先核對。':'已重新讀取個人草稿。')
  }catch{report('暫時無法讀取。請先下載三幕文字，網路恢復後再試。')}
  finally{retry69.disabled=false}
 })

 editor.addEventListener('input',()=>{if(!origins.has(selection.value))origins.set(selection.value,findTask(selection.value));cache69()});
 const current=()=>editor.isConnected&&uid===owner&&auth.currentUser?.uid===owner&&gid===groupId;
 function collect(){return ['第 1 幕','第 2 幕','第 3 幕'].map(n=>{
 const t=n===selection.value?editor.value:localDrafts.get(n)??textFromOldTask(findTask(n))
 const m=t.match(/^\s*第\s*([123一二三])\s*幕[ \t]*(?:\r?\n|$)/)
 return n+'\n'+(m&&sceneNumber(m[1])===sceneNumber(n)?t.slice(m[0].length):t)
 }).join('\n\n')}
 btn(workPanel,'下載我的三幕文字（含未儲存）',()=>downloadUTF8('個人草稿_'+gid+'_'+Date.now()+'.txt',collect()));
 selection.options[0].disabled=true;
 editor.addEventListener('input',()=>result.textContent=selection.value+' 有新文字尚未儲存。');
 window.addEventListener('beforeunload',e=>{if(current()&&localDrafts.size){e.preventDefault();e.returnValue=''}});
 const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 async function backup(prior){
  if(!Object.keys(prior).length)return;
  try{backupBeforeWrite('personal',prior);return}catch{}
  await new Promise((resolve,reject)=>{
   const req=indexedDB.open('filmBackup1838',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('drafts',{autoIncrement:true});
   req.onerror=req.onblocked=reject;
   req.onsuccess=()=>{const d=req.result;try{const tx=d.transaction('drafts','readwrite');tx.oncomplete=()=>{d.close();resolve()};tx.onabort=tx.onerror=()=>{d.close();reject()};tx.objectStore('drafts').add({owner,gid,at:Date.now(),prior:JSON.stringify(prior)})}catch(e){d.close();reject(e)}};
  }).catch(()=>{throw Error('本機無法備份原稿，已停止寫入。請先下載三幕文字')});
 }
 async function saveMine(markComplete,automatic=false){
  if(!current()||draftBtn.disabled)return
  clearTimeout(timer70);waiting70=false
  if(!automatic)attempt70=0
  const sc=selection.value,typed=editor.value,baseline=myDoc;
  if(!sc||(!typed.trim()&&![...localDrafts.values()].some(v=>v.trim()))){report('請選擇場景並輸入文字，原稿未變動。');return}
  if(!automatic&&typed.trim()&&(!localDrafts.size||localDrafts.has(sc)))localDrafts.set(sc,typed);editor.dataset.dirty='1';
  const edits=[...localDrafts].filter(([,v])=>v.trim())
  if(!edits.length){report('空白不會清除已存稿。請先輸入內容。');return}
  if(edits.some(([n,v])=>[...v.matchAll(/^[ \t]*第[ \t]*([123一二三])[ \t]*幕[ \t]*$/gm)].some(m=>sceneNumber(m[1])!==sceneNumber(n)))){
   report('這個欄位含其他幕的標題。請先下載備份，再把各幕放進對應欄位。');return
  }
  const unchanged69=new Map(edits.map(([n])=>[n,origins.has(n)?origins.get(n):findTask(n)]))
  cache69();retry69.disabled=true;
  draftBtn.disabled=completeBtn.disabled=true;
  let committed=false;
  try{
   report(edits.map(x=>x[0]).join('、')+' 儲存中，請保留分頁…');
   if(edits.some(([,v])=>v.length>14000))throw Error('單幕超過 14,000 字，請下載後分段整理');
   const ref=fs.doc(db,'filmGroups',gid,'contributions',owner);
   const status=markComplete?'已完成':'進行中';
   const target=(list,n)=>list.find(t=>sceneNumber(t.scene)===sceneNumber(n)&&t.source!=='guided-prompt-v1800'&&textFromOldTask(t).trim())||list.find(t=>sceneNumber(t.scene)===sceneNumber(n)&&t.source!=='guided-prompt-v1800');
   const verify=()=>{if(!current())throw Error('登入或分組已變更')};
   const first=await fs.getDocFromServer(ref),base=first.exists()?first.data():{};
   verify();
   if(Object.keys(baseline).length&&!first.exists())throw Error('原稿已移動或不存在，請教師核對');
   const checkEdits=d=>{
    for(const [n,v] of edits){
     const existing=target(tasksOf(d),n)
     if(textFromOldTask(existing)!==textFromOldTask(unchanged69.get(n))&&textFromOldTask(existing)!==v)throw Error('本幕另有新版（'+n+'），未覆蓋。請先下載文字，再重新讀取並比對')
    }
   }
   checkEdits(base);
   // A failed readback may have followed a successful write. Verify before retrying.
   const already=base.status===status&&edits.every(([n,v])=>textFromOldTask(target(tasksOf(base),n))===v)
   if(!already){
   await backup(base);
   await fs.runTransaction(db,async tx=>{
    const snap=await tx.get(ref),prior=snap.exists()?snap.data():{};verify();
    if(stable(base)!==stable(prior)){if(first.exists()&&!snap.exists())throw Error('原稿已移動');checkEdits(prior)}
    if(prior.uid&&prior.uid!==owner)throw Error('原稿帳號不符');
    if(prior.tasks!=null&&(!Array.isArray(prior.tasks)||prior.tasks.some(t=>!t||typeof t!=='object'||Array.isArray(t))))throw Error('原稿格式異常，已保留原資料');
    const list=tasksOf(prior);
    const join=a=>a.map(textFromOldTask).join('\n\n');
    const prev=join(list),legacy=String(prior.content||'');
    const independent=legacy.trim()&&list.length&&legacy!==prev&&legacy!==prev.slice(0,15000)&&!list.some(t=>textFromOldTask(t)===legacy);
    for(const [sc,typed] of edits){
    const old=target(list,sc),idx=list.indexOf(old);
    const updated={...old,scene:sc,role:old?.role||'編劇／台詞',task:old?.task||'編寫'+sc+'劇本',content:typed};
    const keys=['plot','dialogue','shots','location','characters','seconds'];
    if(keys.some(k=>String(old?.[k]??'').trim())){
     updated.originalFields1838=old.originalFields1838||Object.fromEntries(keys.filter(k=>k in old).map(k=>[k,old[k]]));
     keys.forEach(k=>updated[k]='');
    }
    if(idx<0)list.push(updated);else list[idx]=updated;
    }
    if(list.length>8)throw Error('個人任務已超過 8 項，請下載後由教師核對');
    const combined=independent?legacy:join(list);
    if(combined.length>15000)throw Error('合計 '+combined.length+' 字，超過 15,000 字上限。請先下載三幕文字');
    const rev=prior.revision??0;if(!Number.isSafeInteger(rev))throw Error('舊稿版本格式需教師核對');
    tx.set(ref,{uid:owner,seatNo:membership.seatNo,name:membership.name||'',role:list[0]?.role||'',scene:list[0]?.scene||'',task:list[0]?.task||'',content:combined,tasks:list,status,revision:rev+1,updatedAt:fs.serverTimestamp()},{merge:true});
   });
   }
   committed=true;verify();
   const check=await fs.getDocFromServer(ref);verify();
   const saved=check.data(),fresh=tasksOf(saved);
   if(!check.exists()||edits.some(([n,v])=>textFromOldTask(target(fresh,n))!==v)||saved.status!==status)throw Error('回讀內容或狀態與送出時不同');
   if(readWarning)readWarning.remove();myDoc=saved;mineReadable=true;taskList.splice(0,taskList.length,...fresh);
   for(const [n,v] of edits){
    if(localDrafts.get(n)===v){localDrafts.delete(n);origins.delete(n)}else origins.set(n,target(fresh,n))
   }
   cache69();check71();attempt70=0
   if(localDrafts.size&&auto70.checked)schedule70()
   if(selection.value!==sc&&!localDrafts.has(selection.value))loadEditor();
   if(!localDrafts.size)delete editor.dataset.dirty;
   if(edits.some(([n])=>n===sc)&&selection.value===sc&&editor.value===typed&&typed.trim())hint.textContent=sc+' 已儲存。';
   progress.textContent='目前狀態：'+status;
   report('✅ '+edits.map(x=>x[0]).join('、')+' 已儲存並核對。'+(localDrafts.size?'仍有未儲存文字：'+[...localDrafts.keys()].join('、')+'。請再儲存。':''));
   renderSummary();
  }catch(e){
   if(!current())return;
   if(auto70.checked&&['unavailable','deadline-exceeded','network-request-failed'].includes(e.code)){
    waiting70=true
    if(++attempt70<=2){report('暫時無法確認存檔，請保留本頁。稍後會自動重試。');schedule70(attempt70*5000);return}
   }
   const reason=e.code==='permission-denied'?'請老師確認你的帳號與分組':e.code==='unavailable'?'請在網路恢復後再試':/^(單幕超過|合計 |個人任務已超過|本幕另有新版|有人剛更新了草稿)/.test(e.message||'')?e.message:'請稍後再試，若仍無法儲存，請告訴老師';
   report('⚠️ '+edits.map(x=>x[0]).join('、')+(committed?' 已送出，尚未確認。':' 尚未確認儲存成功。')+reason+'。請保留分頁，先下載三幕文字。');
  }finally{retry69.disabled=draftBtn.disabled=completeBtn.disabled=false}
 }
 const directorPanel=mk('section',container);directorPanel.style.cssText='border:2px solid #55a996;border-radius:16px;background:#effbf6;padding:16px;margin:16px 0';
 directorPanel.id='filmSceneAssignments';
 mk('h3',directorPanel,'👥 第一步：指定三個場景與拍攝分工');
 mk('p',directorPanel,isLeader()?'組長：請先為每一場選擇導演、拍攝者、演員及其角色，按「儲存本場分工」。導演可以同時是演員。':'組員：先確認自己負責哪個場景，再完成 AI 提示詞闖關。導演負責整理本場劇情與台詞。');
 mk('p',directorPanel,'組長先為每場指定一位導演（可兼演員）。每位同學在 AI 闖關選自己的場景；構想自動歸檔。場景導演在這裡優化劇情及台詞，存檔後全組可見。');
 const sceneCards=mk('div',directorPanel);sceneCards.addEventListener('input',e=>{if(e.target.matches('input,textarea,select'))e.target.dataset.dirty='1';});sceneCards.addEventListener('change',e=>{if(e.target.matches('input,textarea,select'))e.target.dataset.dirty='1';});
 async function refreshSceneCards(){
  sceneCards.replaceChildren();
  const assigned=fixedScenes();
  for(let idx=0;idx<3;idx++){
   const i=idx+1,s=assigned[idx];
   const card=mk('section',sceneCards);card.style.cssText='padding:13px;background:white;border:1px solid #a6dbce;border-radius:12px;margin:12px 0';
   mk('h4',card,sceneNames[idx]);
   const director=String(s.directorSeatNo||'').padStart(2,'0');
   const photographer=String(s.cameraSeatNo||'').padStart(2,'0');
   const actors=Array.isArray(s.actors)?s.actors:[];if(director==='00'&&photographer==='00'&&!actors.length)mk('p',card,'⚠️ 雲端目前此幕沒有分工內容；若先前已填寫，請老師協助確認。');
   if(isLeader()){
    const roster=(group.members||[]).map(m=>String(m.seatNo).padStart(2,'0'));
    const choice=select(card,'🎬 本場景導演（可兼任演員）',roster,director==='00'?'':director);
    const camera=select(card,'📷 拍攝者',roster,photographer==='00'?'':photographer);
    const actorArea=mk('div',card);mk('strong',actorArea,'🎭 演員與角色（可新增；導演也能飾演角色）');
    const actorRows=[];
    function addActorRow(item={}){
     const row=mk('div',actorArea);row.style.cssText='display:flex;flex-wrap:wrap;align-items:end;gap:8px;padding:7px 0;border-bottom:1px solid #e2f0e9';
     const seat=select(row,'演員座號',roster,item.seatNo?String(item.seatNo).padStart(2,'0'):'');
     const role=input(row,'劇中角色（例如：班長）',String(item.character||''));role.placeholder='請填寫角色名稱';role.style.maxWidth='240px';
     const remove=btn(row,'移除這位演員',()=>{card.dataset.dirty='1';row.remove();const pos=actorRows.findIndex(a=>a.row===row);if(pos>=0)actorRows.splice(pos,1);});remove.style.cssText='background:#eee;color:#334155';
     actorRows.push({row,seat,role});
    }
    actors.forEach(addActorRow);
    if(!actorRows.length)addActorRow();
    btn(card,'＋ 新增演員',()=>{card.dataset.dirty='1';addActorRow();});
    const saveAssignment=btn(card,'💾 儲存本場景分工（全組可見）',async()=>{
     saveAssignment.disabled=true;
     try{
      const cast=actorRows.filter(a=>a.seat.value||a.role.value.trim()).map(a=>({seatNo:a.seat.value,character:a.role.value.trim().slice(0,80)}));
      if(!choice.value)throw Error('請先選擇本場景導演');
      if(!camera.value)throw Error('請選擇本場景拍攝者');
      if(cast.some(a=>!a.seatNo||!a.character))throw Error('每位演員都需要選座號並填寫角色');
      if(new Set(cast.map(a=>a.seatNo)).size!==cast.length)throw Error('同一場景的演員座號重複，請合併角色說明');
      await updateScenes((items,existing)=>{const before=sceneAtNumber(existing.scenes,i);const roleKey=x=>JSON.stringify([String(x.directorSeatNo||''),String(x.cameraSeatNo||''),(x.actors||[]).map(a=>[String(a.seatNo||''),String(a.character||'')])]);if(roleKey(before)!==roleKey(s))throw Error('其他裝置已變更分工，請重新讀取後核對');if(!existing.members?.some(m=>Number(m.seatNo)===Number(mySeat())&&m.isLeader)&&Number(existing.leaderSeatNo)!==Number(mySeat()))throw Error('組長身分已變更');if(!roster.includes(choice.value)||!roster.includes(camera.value)||cast.some(a=>!roster.includes(a.seatNo)))throw Error('舊分工包含目前名單外座號，請教師先核對，不可覆蓋');if((before.actors||[]).length&&!cast.length)throw Error('不能將既有演員分工全部清空');items[idx].directorSeatNo=choice.value;items[idx].cameraSeatNo=camera.value;items[idx].actors=cast;return items;});
      Object.assign(s,sceneAtNumber(group.scenes,i));if(choice.value===s.directorSeatNo&&camera.value===s.cameraSeatNo&&JSON.stringify(cast)===JSON.stringify(actorRows.filter(a=>a.seat.value||a.role.value.trim()).map(a=>({seatNo:a.seat.value,character:a.role.value.trim().slice(0,80)})))){delete card.dataset.dirty;card.querySelectorAll('[data-dirty="1"]').forEach(x=>delete x.dataset.dirty);}msg('✅ 場景 '+i+' 的導演、拍攝者和演員已同步至全組雲端。');
     }catch(e){msg('❌ 分工尚未儲存：'+studentTip(e));}
     finally{saveAssignment.disabled=false;}
    });saveAssignment.style.cssText='background:#0d8273;color:white;font-weight:800;padding:12px';
   }else{
    mk('p',card,'🎬 導演：'+(director!=='00'?director+' 號':'尚未指定'));
    mk('p',card,'📷 拍攝者：'+(photographer!=='00'?photographer+' 號':'尚未指定'));
    mk('p',card,'🎭 演員與角色：'+(actors.length?actors.map(a=>String(a.seatNo).padStart(2,'0')+' 號（'+a.character+'）').join('、'):'尚未指定'));
    mk('p',card,'⏱ 本場景預估時間：'+(s.durationSeconds==null?'尚未填寫':s.durationSeconds+' 秒')+'（送審需至少 90 秒）');
   }
   const guide=mk('details',card);mk('summary',guide,'📖 查看 AI 闖關自動帶入的場景構想');
   const origin=mk('pre',guide,s.promptIdea||'尚無導演的 AI 場景構想；組員的成果可在下方「三個編劇小隊交稿狀況」查看。');origin.style.whiteSpace='pre-wrap';
   if(isLeader()){
    btn(card,'修訂第 '+i+' 幕組員草稿',()=>published.children[idx]?.scrollIntoView({block:'start'}))
    const body=[s.content,s.dialogue].filter(Boolean).join('\n\n').trim()
    if(body)btn(card,'帶入導演稿修訂',()=>take53(idx,body,'導演稿'))
   }
   const canEdit=isDirector(i);
   if(canEdit){
    mk('p',card,'👑 你是這個場景的導演。你負責本場劇情與台詞，未完成也能儲存；其他組員立即可閱讀。');

    const script=input(card,'🎬 本場景劇情（動作、轉折、鏡頭）',s.content||'',5);
    const dialogue=input(card,'💬 本場景角色台詞',s.dialogue||'',5);
    const seconds=input(card,'⏱ 本場景預估長度（秒，送審至少 90 秒）',String(s.durationSeconds??''));seconds.type='number';seconds.min='0';seconds.step='1';seconds.placeholder='例如：90';
    mk('p',card,'可先儲存未完成草稿；正式送審時，每場景至少需要 90 秒。');
    let changed=false;script.addEventListener('input',()=>{changed=true;script.dataset.dirty='1';});dialogue.addEventListener('input',()=>{changed=true;dialogue.dataset.dirty='1';});seconds.addEventListener('input',()=>{changed=true;seconds.dataset.dirty='1';});
    const saveBtn=btn(card,'💾 儲存本場景共享劇情與台詞',async()=>{
     saveBtn.disabled=true;const submitted=[script.value,dialogue.value,seconds.value];
     try{await updateScenes((items,existing)=>{
       const original=existing.scenes?.[idx]||{};
       if(String(original.content||'')!==String(s.content||'')||String(original.dialogue||'')!==String(s.dialogue||'')||String(original.durationSeconds??'')!==String(s.durationSeconds??''))throw Error('其他裝置已更新本場景，請備份文字後重新讀取');
       if(String(items[idx].directorSeatNo||'').padStart(2,'0')!==mySeat())throw Error('你目前不是此場景導演');
       const rawSeconds=submitted[2].trim();if(rawSeconds&&!/^(0|[1-9]\d{0,3})$/.test(rawSeconds))throw Error('預估秒數請填寫 0～9999 的整數');
       protectText(original.content,submitted[0],'劇情');protectText(original.dialogue,submitted[1],'台詞');if(submitted[0].length>12000||submitted[1].length>12000)throw Error('單欄超過12000字，請先備份分段');items[idx].content=submitted[0];items[idx].dialogue=submitted[1];items[idx].durationSeconds=rawSeconds===''?null:Number(rawSeconds);items[idx].editedBySeatNo=mySeat();return items;});
       Object.assign(s,sceneAtNumber(group.scenes,i));if(String(s.content||'')!==submitted[0]||String(s.dialogue||'')!==submitted[1]||String(s.durationSeconds??'')!==String(submitted[2].trim()?Number(submitted[2]):''))throw Error('其他裝置已更新本場景，請核對。')
       if(script.value!==submitted[0]||dialogue.value!==submitted[1]||seconds.value!==submitted[2]){msg('上一版已儲存，最新修改請再按儲存。');return}
       changed=false;delete script.dataset.dirty;delete dialogue.dataset.dirty;delete seconds.dataset.dirty;msg('✅ 第 '+i+' 場景已儲存，組員可以查看。');
     }catch(e){msg('❌ 場景儲存失敗：'+studentTip(e)+'；請先保留畫面文字。');}
     finally{saveBtn.disabled=false;}
    });saveBtn.style.cssText='background:#137d72;color:white;font-weight:800;padding:12px';
    const tips=mk('details',card);mk('summary',tips,'🤖 AI 小教練：優化劇本與台詞（先儲存原稿）');
    mk('p',tips,'先看自己的原稿，再複製適合的提問詞到老師允許的 AI 工具。比較 AI 建議後，自己修改上方劇情或台詞並再次儲存。');
    for(const mode of ['story','dialogue']){
     btn(tips,mode==='story'?'✨ 複製劇本優化提示詞':'💬 複製台詞優化提示詞',async()=>{
      const prompt=buildImprovePrompt(i,mode,script.value,dialogue.value,s.promptIdea);
      try{await navigator.clipboard.writeText(prompt);msg('✅ 已複製 '+(mode==='story'?'劇本':'台詞')+'優化提問詞，請貼到教師允許的 AI 工具；再自己修改原稿。');}
      catch{const display=mk('textarea',tips);display.rows=7;display.value=prompt;display.focus();display.select();msg('無法自動複製，已顯示完整提問詞供手動複製。');}
     });
    }
   }else{
    const p=mk('pre',card,'劇情：\n'+(s.content||'導演尚未填寫')+'\n\n台詞：\n'+(s.dialogue||'導演尚未填寫'));p.style.cssText='white-space:pre-wrap;background:#f4faf8;padding:10px;border-radius:8px';
    if(!director||director==='00')mk('p',card,'請組長先指定本場景導演。');
   }
  }
 }
 refreshSceneCards();
 // 真正的分工表放在 AI 提示詞上方；不是只有往下跳轉的按鈕。
 const assignmentHost=document.getElementById('filmGroupAssignmentsEntry');
 if(assignmentHost){
  assignmentHost.append(directorPanel);
  document.getElementById('filmAssignmentLoading')?.remove();
 }else container.insertBefore(directorPanel,workPanel);
 // Keep shared scenes current when another director/leader saves. Avoid erasing unsaved typing.
 let hasSceneInput=false;
 const syncCardDisplay=()=>{
  hasSceneInput=!!sceneCards.querySelector('[data-dirty="1"]')||[...sceneCards.querySelectorAll('textarea,input,select')].some(x=>x.matches(':focus')); 
  if(!hasSceneInput)refreshSceneCards();
 };
 const refreshDirectorCards=syncCardDisplay;
 // Student prompt page posts only after cloud confirmation; other tabs can resume on load.
 // Rescue mode: loading the page never imports guided drafts into Firestore.
 window.addEventListener('beforeunload',e=>{if(current()&&(sceneCards.querySelector('[data-dirty="1"]')||container.querySelector('[data-dirty="1"]'))){e.preventDefault();e.returnValue=''}});
 const leaderPanel=mk('section',container);leaderPanel.style.cssText='border:2px solid #bd99dc;border-radius:15px;padding:16px;background:#faf6ff;margin:14px 0';
 mk('h3',leaderPanel,'📘 全組共享三場景｜組長編輯、所有組員可見');
 mk('p',leaderPanel,'組員按「儲存我的場景草稿」後，該幕會自動顯示在下方「個人草稿」供全組閱讀；組長可另行整理正式共享版本，兩者互不覆蓋。');
 const published=mk('div',leaderPanel);published.id='filmSharedPublished';
 const leaderEdit=mk('div',leaderPanel);leaderEdit.id='filmLeaderEditor';
 const gid53=groupId,user53=uid,seat53=Number(myCanonicalSeat())
 const leaderInputs=[],notices=[],saveButtons=[]
 const content53=(g,i)=>String(sceneAtNumber(g?.finalizedScenes,i+1).content??'')
 const baseline=[0,1,2].map(i=>content53(group,i))
 const valid53=()=>leaderEdit.isConnected&&gid53===groupId&&uid===user53&&auth.currentUser?.uid===user53&&isLeader()
 let saving53=false
 function focus53(i){
  const field=leaderInputs[i];if(!field||!valid53())return
  field.focus({preventScroll:true});field.scrollIntoView({block:'center'})
 }
 function take53(i,body,from){
  if(!valid53()||saving53)return
  const field=leaderInputs[i]
  if(field.value.trim()!==body.trim()){
   const old=field.value
   if(field.dataset.dirty==='1'&&old.trim()){notices[i].textContent='本幕還有未儲存文字。請先儲存，再帶入另一版。';focus53(i);return}
   if(old.trim()&&!confirm('第 '+(i+1)+' 幕已有內容。要改用'+from+'作為本幕編輯稿嗎？目前編輯框的文字會被替換。按儲存前，雲端共享稿不會變動。')){focus53(i);return}
   const next=body
   if(next.length>12000){alert('帶入內容超過單幕字數上限，請選取需要的段落再貼入。');return}
   field.value=next;field.dispatchEvent(new Event('input',{bubbles:true}))
   field.setSelectionRange(next.length-body.length,next.length-body.length)
   notices[i].textContent='已帶入'+from+'。修改後請按「儲存第 '+(i+1)+' 幕修訂版」。原稿會保留。'
  }
  focus53(i)
 }
 function sync53(){
  if(!valid53())return
  leaderInputs.forEach((field,i)=>{
   const current=content53(group,i)
   if(field.dataset.dirty==='1'){
    if(!saving53&&baseline[i]!==current)notices[i].textContent='這一幕已有新版。請先備份編輯文字，再重新讀取分組。'
   }else{field.value=current;baseline[i]=current}
  })
 }
 async function save53(index){
  if(saving53||!valid53())return
  const ids=[0,1,2].filter(i=>(index===null||i===index)&&leaderInputs[i].dataset.dirty==='1')
  const report=t=>{msg(t);for(const i of ids)notices[i].textContent=t}
  if(!ids.length){const t='目前沒有未儲存的修改。';msg(t);if(index!==null)notices[index].textContent=t;return}
  const bodies=leaderInputs.map(x=>x.value)
  saving53=true;saveButtons.forEach(b=>b.disabled=true)
  let reason=''
  const reject=t=>{reason=t;throw Error(t)}
  try{
   for(const i of ids)if(!bodies[i].trim()||bodies[i].length>12000)reject('第 '+(i+1)+' 幕不能留空或超過 12000 字。')
   report('正在儲存修訂版…')
   const ref=fs.doc(db,'filmGroups',gid53)
   await fs.runTransaction(db,async tx=>{
    const snap=await tx.get(ref),prior=snap.data()
    if(!valid53()||!snap.exists()||Number(prior.leaderSeatNo)!==seat53||String(prior.className)!==String(membership.className)||!prior.members?.some(m=>Number(m.seatNo)===seat53))reject('組長或分組已變更，請先備份再重新讀取。')
    const before=prior.finalizedScenes??[]
    if(!Array.isArray(before)||before.length>3||before.some((x,i)=>!x||typeof x!=='object'||Array.isArray(x)||Number(x.number??(i+1))!==i+1))reject('這組的舊稿幕次需要老師確認，已保留原稿。')
    const items=[0,1,2].map(i=>{
     const prev=before[i]||{number:i+1,content:''}
     if(!ids.includes(i))return prev
     if(content53(prior,i)!==baseline[i]&&content53(prior,i)!==bodies[i])reject('第 '+(i+1)+' 幕已有其他人更新。請先備份文字，再重新讀取分組。')
     return {...prev,number:i+1,content:bodies[i]}
    })
    try{backupBeforeWrite('shared',{finalizedScenes:before})}catch{reject('無法備份舊稿，未儲存。請下載文字備份。')}
    tx.update(ref,{finalizedScenes:items,finalizedBy:user53,finalizedAt:fs.serverTimestamp()})
   })
   if(!valid53())return
   const latest=await fs.getDocFromServer(ref)
   if(!valid53())return
   if(!latest.exists()||ids.some(i=>content53(latest.data(),i)!==bodies[i]))reject('共享版本有變化，尚未確認儲存。請先下載文字備份。')
   group=latest.data()
   for(const i of ids){
    baseline[i]=bodies[i]
    if(leaderInputs[i].value===bodies[i])delete leaderInputs[i].dataset.dirty
   }
   report('已儲存小組修訂版，組員原稿保留。')
   for(const i of ids)if(leaderInputs[i].dataset.dirty)notices[i].textContent='已儲存上一次送出的文字，剛才新增的內容請再儲存。'
   sync53();showPublished()
  }catch(e){report(reason||(e.code?.endsWith('permission-denied')?'未能儲存，請老師核對目前的組長座號與儲存權限。':'未能確認儲存，請先下載文字備份。'))}
  finally{saving53=false;saveButtons.forEach(b=>b.disabled=false)}
 }
 if(isLeader()){
  mk('p',leaderEdit,'👑 組長可帶入組員草稿或導演稿，逐幕修改後儲存為全組共享劇本。')
  for(let i=0;i<3;i++){
   const area=input(leaderEdit,sceneNames[i]+'｜組長修訂版',baseline[i],7)
   const tip=mk('p',leaderEdit,'');tip.setAttribute('role','status')
   notices.push(tip);leaderInputs.push(area)
   area.addEventListener('input',()=>{area.dataset.dirty='1';tip.textContent='尚未儲存。'})
   const b=btn(leaderEdit,'儲存第 '+(i+1)+' 幕修訂版',()=>save53(i));b.style.background='#704ea8';b.style.color='white';saveButtons.push(b)
  }
  saveButtons.push(btn(leaderEdit,'💾 組長儲存共享三場景（全組立即可見）',()=>save53(null)))
  btn(leaderEdit,'下載修訂版文字備份',()=>downloadUTF8(gid53+'_組長修訂.txt',leaderInputs.map((x,i)=>'第'+(i+1)+'幕\n'+x.value).join('\n\n')))
 }else{
  mk('p',leaderEdit,'此區由組長編輯；你可以閱讀共享版本，並在上方編寫自己的場景草稿。');
 }
 let draftSnapshots=[];
 function showPublished(){
  published.replaceChildren();
  const display70=window.Film69?.compose(group,draftSnapshots)
  const repeatGroup71=repeated71(display70?.acts||[])
  const items=Array.isArray(group?.finalizedScenes)?group.finalizedScenes:[];
  for(let i=0;i<3;i++){
   const panel=mk('div',published);panel.style.cssText='margin:8px 0;padding:10px;background:white;border:1px solid #dcd2ea;border-radius:10px';
   mk('strong',panel,sceneNames[i]);
   const val=String(sceneAtNumber(items,i+1).content||'').trim();const directorSource=sceneAtNumber(group.scenes,i+1);const fallback=[directorSource.content,directorSource.dialogue].filter(x=>String(x||'').trim()).join('\n\n');
   const shown=display70?.acts[i],origin=display70?.from[i]
   const pre=mk('pre',panel,shown?('【'+(origin.endsWith(' 號')?origin+' 個人稿預覽，尚未定稿':origin)+'】\n'+shown):val||(fallback?'【場景導演原稿（尚未由組長定稿）】\n'+fallback:'👀 組長尚未整理正式共享版；下方仍可直接閱讀組員已存的草稿。'));
   pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0';
   if(isLeader())btn(panel,'編輯第 '+(i+1)+' 幕共享稿',()=>focus53(i))
   const drafts=[];
   for(const d of draftSnapshots){
    for(const t of tasksOf(d)){
     if(sceneNumber(t.scene)!==i+1)continue;
     if(t.source==='guided-prompt-v1800')continue;
     const text=textFromOldTask(t).trim();if(!text)continue;
     drafts.push({seat:String(d.seatNo||'').padStart(2,'0'),status:d.status||'進行中',text});
    }
   }
   if(isLeader()&&drafts.length)for(const draft of drafts)btn(panel,'修訂 '+draft.seat+' 號的第 '+(i+1)+' 幕',()=>take53(i,draft.text,draft.seat+' 號草稿'))
   const head=mk('div',panel,'📝 本場已儲存的個人草稿（全組可看）｜'+drafts.length+' 份');
   head.style.cssText='font-weight:700;color:#27647f;margin:12px 0 6px';
   if(!drafts.length){mk('p',panel,'目前尚無已儲存的場景草稿；編輯中的文字須先按「儲存我的場景草稿」。');}
   for(const draft of drafts){
    const d=mk('details',panel);d.style.cssText='margin:7px 0;padding:9px;background:#edf7ff;border:1px solid #cde2f1;border-radius:9px';
    const sum=mk('summary',d,draft.seat+' 號｜'+draft.status+'｜閱讀草稿');sum.style.cursor='pointer';
    if(isLeader())btn(d,'組長修訂 '+draft.seat+' 號草稿',()=>take53(i,draft.text,draft.seat+' 號草稿'))
    const text=mk('pre',d,draft.text);text.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:420px;overflow:auto';
   }
  }
  if(repeatGroup71)published.prepend(Object.assign(document.createElement('p'),{textContent:'⚠️ '+repeatGroup71+'，請核對各幕來源並修正。相同劇情只算一次，評分會降低。'}))
  const last=group?.finalizedAt?.toDate?.();
  if(last)mk('p',published,'最近共享更新：'+last.toLocaleString('zh-TW'));
 }
 showPublished();
 // All authenticated group members can read contributions; snapshots update after a draft is saved.
 // Keep personal drafts separate from finalizedScenes so they never overwrite official shared text.
 if(unsubscribeDrafts)unsubscribeDrafts();
 unsubscribeDrafts=fs.onSnapshot(fs.collection(db,'filmGroups',groupId,'contributions'),{includeMetadataChanges:true},snap=>{
  if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
  if(!current())return;
  const mine=snap.docs.find(x=>x.id===owner)?.data()
  if(mine&&!draftBtn.disabled&&Number(mine.revision||0)>=Number(myDoc.revision||0)){
   if(readWarning)readWarning.remove();myDoc=mine;mineReadable=true;taskList.splice(0,taskList.length,...tasksOf(mine))
   if(!localDrafts.has(selection.value)&&editor.value!==textFromOldTask(findTask(selection.value)))loadEditor()
   check71();progress.textContent='目前狀態：'+(mine.status||'進行中')
  }
  draftSnapshots=snap.docs.map(doc=>doc.data()).sort((a,b)=>Number(a.seatNo)-Number(b.seatNo));
  showPublished();
  // Keep the detailed per-member list current across devices too.
  if(document.getElementById('filmGroupSummary'))renderSummary();
 },err=>msg('⚠️ 同組草稿即時讀取失敗：'+studentTip(err)+'。請稍後再試。'));
 sharedPreviewUpdater=()=>{
  sync53();showPublished();refreshDirectorCards();
 };
 if(unsubscribeShared)unsubscribeShared();
 unsubscribeShared=fs.onSnapshot(fs.doc(db,'filmGroups',groupId),{includeMetadataChanges:true},snap=>{
  if(!current())return;
  if(snap.metadata.fromCache||snap.metadata.hasPendingWrites||!snap.exists()||!group||!sharedPreviewUpdater)return;
  const next=snap.data();group=next;sharedPreviewUpdater();
 },err=>msg('共享劇本即時更新失敗：'+studentTip(err)+'。可按上方重新讀取。'));
 const summary=mk('section',container);summary.id='filmGroupSummary';
 mk('h3',summary,'👀 三個編劇小隊交稿狀況（全組可閱讀）');
 mk('p',summary,'以下是組員個人稿件的彙整供組長參考；請不要在這裡輸入。組長要修改共享劇本，請使用上方紫色編輯區。');
 summary.reviseDraft53=take53
 btn(summary,'🔄 更新組員的草稿',renderSummary);
 renderSummary();
 const old=mk('details',container);old.style.cssText='margin:18px 0;border:1px solid #c9d5e5;padding:12px;border-radius:10px';
 mk('summary',old,'📂 舊討論檔案／原始三場景（需要時才展開）');
 mk('p',old,'你可以查看或下載之前的討論內容。');
 const raw=input(old,'原始討論資料',stagedText||group.sourceText||'',5);
 const file=mk('input',old);file.type='file';file.accept='.txt,.docx';file.style.width='100%';
 file.onchange=async()=>{const f=file.files?.[0];if(!f)return;try{if(f.size>2*1024*1024)throw Error('檔案不可超過 2MB');if(/\.docx$/i.test(f.name)){if(!window.mammoth)throw Error('Word 元件未載入');raw.value=(await window.mammoth.extractRawText({arrayBuffer:await f.arrayBuffer()})).value;}else raw.value=await f.text();}catch(e){msg('讀不到檔案，請改用 TXT 或貼上文字。');}};
 btn(old,'📥 下載原始討論文字',()=>downloadUTF8('原始討論_'+groupId+'.txt',raw.value));
}
let summaryEpoch69=0;async function renderSummary(){
 const ticket=++summaryEpoch69;
 const box=document.getElementById('filmGroupSummary');if(!box)return;
 box.querySelectorAll('.film-contrib').forEach(x=>x.remove());
 try{
  const snap=await fs.getDocsFromServer(fs.collection(db,'filmGroups',groupId,'contributions'));
  if(ticket!==summaryEpoch69||!box.isConnected)return;
  const list=snap.docs.map(x=>x.data()).sort((a,b)=>Number(a.seatNo)-Number(b.seatNo));
  for(let i=1;i<=3;i++){
   const panel=mk('div',box);panel.className='film-contrib';panel.style.cssText='background:#f0f7ff;border:1px solid #bdd7ef;border-radius:12px;padding:12px;margin:12px 0';
   mk('h4',panel,sceneNames[i-1]);let count=0;
   for(const d of list){for(const t of tasksOf(d)){
    if(sceneNumber(t.scene)!==i)continue;
    count++;const c=mk('details',panel);const sum=mk('summary',c,String(d.seatNo).padStart(2,'0')+' 號｜'+(d.status||'進行中')+'｜'+legacyTaskLabel(t));sum.style.cursor='pointer';
    if(isLeader()&&t.source!=='guided-prompt-v1800'&&textFromOldTask(t).trim())btn(c,'組長修訂此稿',()=>box.reviseDraft53?.(i-1,textFromOldTask(t).trim(),d.seatNo+' 號草稿'))
    const pre=mk('pre',c,textFromOldTask(t)||'尚未填寫');pre.style.whiteSpace='pre-wrap';
   }}
   if(!count)mk('p',panel,'這個場景還沒有人儲存草稿。');
  }
 }catch(e){msg('讀取組員草稿失敗：'+studentTip(e));}
}

// v18.01 export only Cloud-confirmed group content, never claim teacher submission.
function downloadUTF8(name,text){
 const url=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/plain;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function exportStatus(message){
 window.dispatchEvent(new CustomEvent('filmgroup:export-result',{detail:{message}}));
}
async function exportGroupReport(){
 if(!groupId||!uid||!membership||!fs){exportStatus('請先登入正式學生帳號，並確認已顯示小組資料，才能下載全組成果。');return;}
 try{
  const [groupSnap,contribSnap]=await Promise.all([
   fs.getDocFromServer(fs.doc(db,'filmGroups',groupId)),
   fs.getDocsFromServer(fs.collection(db,'filmGroups',groupId,'contributions'))
  ]);
  if(!groupSnap.exists())throw Error('查無小組資料');
  const g=groupSnap.data();
  const all=contribSnap.docs.map(x=>x.data()).sort((a,b)=>Number(a.seatNo)-Number(b.seatNo));
  const code=String(g.className||membership.className)+'班第'+String(g.groupLabel||membership.groupLabel)+'組';
  const text=['【微電影三場景企畫與劇本】','小組：'+code,'匯出日期：'+new Date().toLocaleString('zh-TW'),
   '組員：'+(g.members||[]).map(m=>String(m.seatNo).padStart(2,'0')+'號'+(m.isLeader?'（組長）':'')).join('、'),
   '說明：本檔案是匯出當時的雲端已儲存內容，尚未自動繳交教師。',''];
  const scenes=Array.isArray(g.scenes)?g.scenes:[];
  const final=Array.isArray(g.finalizedScenes)?g.finalizedScenes:[];
  for(let i=0;i<3;i++){
   const s=scenes[i]||{};
   text.push('========== 第'+(i+1)+'場景 ==========',
    '場景導演：'+(s.directorSeatNo?String(s.directorSeatNo)+'號':'尚未指定'),
    '場景共享草稿：',String(s.content||'').trim()||'（尚未儲存）','角色台詞：',String(s.dialogue||'').trim()||'（尚未儲存）',
    '組長共享整合版：',String(final[i]?.content||'').trim()||'（尚未整理）','',
    '同場景組員已儲存構想：');
   let found=0;
   for(const c of all){
    const tasks=tasksOf(c);
    for(const task of tasks){
     const no=sceneNumber(task.scene);
     if(no!==i+1)continue;
     found++;
     text.push(String(c.seatNo).padStart(2,'0')+'號｜'+String(c.status||'草稿'),textFromOldTask(task)||'（未寫文字）');
    }
   }
   if(!found)text.push('（尚無組員構想）');
   text.push('');
  }
  const guided=all.filter(c=>c.source==='guided-prompt-v1800');
  if(guided.length){
   text.push('【AI 分場景闖關成果】');
   guided.forEach(c=>text.push(String(c.seatNo).padStart(2,'0')+'號：'+String(c.content||'')));
  }
  const safe=code.replace(/[^\p{L}\p{N}_-]/gu,'_');
  downloadUTF8('微電影成果_'+safe+'.txt',text.join('\n'));
  exportStatus('✅ 已下載雲端目前已儲存的小組成果 TXT。請將檔案上傳至老師指定的交件位置；目前尚未自動送交老師。');
 }catch(e){exportStatus('❌ 無法讀取完整小組資料，未產生不完整的交件檔：'+studentTip(e));}
}
window.addEventListener('filmgroup:export-request',exportGroupReport);

window.addEventListener('film-prompt-scene-saved-v1800',event=>{
 if(event.detail?.fields)syncGuided(event.detail.fields,false);
});
window.addEventListener('courseauth:stable',()=>{if(!authListenerInstalled)init();else if(auth.currentUser?.uid!==uid||!group)loadStudent();});window.addEventListener('coursedb:ready',init);init();
})();