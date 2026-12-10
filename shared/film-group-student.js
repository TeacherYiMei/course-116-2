// v17.96 單一編輯區：小隊個人稿＋組長三幕共享稿；開場先學 AI 提示詞。
// v17.95 草稿可留空，完成時才檢查欄位；不變動既有星星。
// v17.88 微電影小組共用資料 / 個人任務；不操作原有星星與個人企畫。
(async()=>{
'use strict';
const root=document.getElementById('filmGroupWorkspace'); if(!root)return;
const h=(tag,text,parent)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent?.append(e);return e};
const msg=(t)=>{status.textContent=t};
const status=h('p','讀取分組資料中…',root);status.className='film-group-status';
const container=h('div','',root);
const refresh=mkRefresh();function mkRefresh(){const b=document.createElement('button');b.type='button';b.textContent='🔄 重新讀取我的分組';b.style.margin='8px 0';root.insertBefore(b,container);b.onclick=()=>loadStudent();return b;}

const mk=(tag,parent,text)=>h(tag,text,parent);
let auth,db,fs,authListenerInstalled=false,authLoading=false,groupId='',membership=null,group=null,uid='',myDoc=null;
let stagedText='';
let unsubscribeShared=null, sharedPreviewUpdater=null;
const work=['導演／統籌','編劇／台詞','分鏡／鏡頭設計','攝影','演員／表演','場記／進度','道具／場景','素材整理','其他'];
function input(parent,label,value='',rows=0){const l=mk('label',parent,label);l.style.display='block';l.style.margin='8px 0';const i=mk(rows?'textarea':'input',l);i.style.width='100%';i.style.padding='9px';if(rows)i.rows=rows;i.value=value||'';return i;}
function btn(parent,title,fn){const b=mk('button',parent,title);b.type='button';b.style.margin='6px';b.onclick=fn;return b;}
function select(parent,label,options,value){const l=mk('label',parent,label+'　');const e=mk('select',l);e.append(new Option('請選擇',''));options.forEach(v=>e.append(new Option(v,v)));e.value=value||'';return e;}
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

async function fetchGroup(){const s=await fs.getDoc(fs.doc(db,'filmGroups',groupId));if(!s.exists())throw Error('教師尚未建立小組資料');group=s.data();}
async function fetchMine(){const s=await fs.getDoc(fs.doc(db,'filmGroups',groupId,'contributions',uid));myDoc=s.exists()?s.data():{};}
function previewImport(){
 const preview=mk('section',container);preview.style.cssText='padding:12px;background:#fff;border:1px solid #bcd5ea;border-radius:12px;margin:10px 0';
 mk('h3',preview,'📤 上傳之前的小組討論檔案');
 mk('p',preview,'可先選 TXT／Word（.docx）檔案或貼上 Google 文件文字。教師尚未匯入分組名單時，可以先讀取預覽，但不會儲存到小組資料庫。');
 const file=mk('input',preview);file.type='file';file.accept='.txt,.docx,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document';file.style.cssText='display:block;width:100%;margin:10px 0;padding:10px;background:#f0f7ff;border:1px dashed #79a8cd;border-radius:8px';file.setAttribute('aria-label','選擇之前的小組討論檔案');
 const raw=input(preview,'或貼上之前 Google 文件的討論文字',stagedText,5);
 const note=mk('p',preview,'');note.style.fontWeight='bold';
 file.onchange=async()=>{const f=file.files?.[0];if(!f)return;try{
 if(f.size>2*1024*1024)throw Error('檔案不可超過 2MB');
 if(/\.docx$/i.test(f.name)){if(!window.mammoth)throw Error('Word 讀取元件尚未載入，請稍後重試或改用 TXT');const r=await window.mammoth.extractRawText({arrayBuffer:await f.arrayBuffer()});raw.value=r.value;}
 else if(/\.txt$/i.test(f.name))raw.value=await f.text();else throw Error('僅支援 TXT／DOCX；Google 文件可先下載為 Word');
 stagedText=raw.value;note.textContent='✅ 已讀取 '+f.name+'（'+raw.value.length+' 字），請確認內容，再繼續。';
 }catch(e){note.textContent='⚠️ '+e.message;}};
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
 au.onAuthStateChanged(auth,()=>{loadStudent();});
}catch(e){container.replaceChildren();previewImport();msg('初始化失敗：'+(e.code||e.message));}}
let reloadAfterLoad=false;async function loadStudent(){if(unsubscribeShared){unsubscribeShared();unsubscribeShared=null;}sharedPreviewUpdater=null;if(authLoading){reloadAfterLoad=true;return;}authLoading=true;try{
 const user=auth.currentUser;groupId='';membership=null;group=null;myDoc=null;uid='';
 if(!user||user.isAnonymous){container.replaceChildren();previewImport();msg('目前尚未登入正式學生帳號。可先預覽討論資料；登入後本頁會自動重新載入分組。');return;}
  uid=user.uid;
  // 從 Firebase 正式學生登入信箱取得班級與座號，不以舊 students 文件當唯一來源。
  const match=String(user.email||'').toLowerCase().match(/^python1151-(\d{3})-(\d{2})@student\.course115\.local$/);
  if(!match){container.replaceChildren();previewImport();msg('目前 Firebase 登入信箱不是班級座號格式；請由闖關地圖使用正式學生帳號登入後重新開啟此頁。');return;}
  const studentClass=match[1],studentSeat=match[2];
  const s=await fs.getDoc(fs.doc(db,'filmSeatMemberships',studentClass+'_'+studentSeat));
  if(!s.exists()){container.replaceChildren();previewImport();msg('教師尚未匯入 '+studentClass+' 班 '+studentSeat+' 號的分組。可以先預覽舊討論檔，但暫時不會存入小組。');return;}
  membership=s.data();
  if(String(membership.className)!==studentClass||Number(membership.seatNo)!==Number(studentSeat))throw Error('分組名單與登入的班級座號不符');groupId=String(membership.groupId||'');if(!/^[0-9]{3}_[A-Za-z0-9_-]{1,30}$/.test(groupId))throw Error('小組代碼格式錯誤');
  const me=window.STORE?.me?.();if(me&&(String(me.cls)!==String(membership.className)||Number(me.seat)!==Number(membership.seatNo)))throw Error('地圖登入身分與 Firebase 帳號不一致；請使用同一名學生帳號登入');
  await Promise.all([fetchGroup(),fetchMine()]);render();
}catch(e){container.replaceChildren();previewImport();msg('小組載入失敗：'+(e.code||e.message)+'。請確認教師已完成匯入與 Firestore 規則部署。');}finally{authLoading=false;if(reloadAfterLoad){reloadAfterLoad=false;loadStudent();}}}
function isLeader(){return Number(group?.leaderSeatNo||group?.members?.find(m=>m.isLeader)?.seatNo)===Number(membership?.seatNo);}
function legacyTaskLabel(t){return [t.role,t.task].filter(Boolean).join('｜')||'編寫劇本';}
function textFromOldTask(t){
 if(!t)return '';
 const bits=scriptText(t);
 // 舊式純文字只存 content，不要重複輸出「補充：」。
 return (Object.keys(t).some(k=>['plot','dialogue','shots','location','characters','seconds'].includes(k)&&String(t[k]||'').trim()))?bits:String(t.content||'');
}
function render(){
 container.replaceChildren();
 msg('✅ 已登入小組工作區。請先學提示詞，再在這裡寫劇本；按下儲存才會更新 Firebase。');
 const box=mk('div',container);box.style.cssText='background:linear-gradient(120deg,#edf5ff,#f2f8ff);border:2px solid #a3c1ef;border-radius:16px;padding:16px;margin-bottom:14px';
 mk('h3',box,'🎬 '+membership.className+' 班｜第 '+membership.groupLabel+' 組');
 const roster=(group.members||[]).map(m=>String(m.seatNo).padStart(2,'0')+(m.isLeader?'（組長）':'')).join('、');
 mk('p',box,'組員座號：'+roster);
 mk('p',box,isLeader()?'你的身分：組長。你可以編輯「全組共享正式劇本」，每次儲存全組都看得到。':'你的身分：組員。請選一個場景寫作並儲存，組長會把各人稿件整理到共享劇本。');
 window.dispatchEvent(new CustomEvent('filmgroup:loaded',{detail:{members:group.members||[],groupId}}));
 const guide=mk('div',container);guide.style.cssText='padding:14px;background:#fff8e6;border:1px solid #ecc878;border-radius:12px;margin-bottom:14px';
 mk('strong',guide,'🚦 下一步：① AI 提示詞 → ② 選場景寫稿 → ③ 儲存到雲端 → ④ 組長整理、全組查看');
 mk('p',guide,'請先在本區上方的「AI 提示詞創作冒險」完成故事構想，再來寫場景。提示詞可回頭補寫，不鎖關。');
 const jump=btn(guide,'🤖 回到 AI 提示詞五站',()=>document.getElementById('filmPromptEntry')?.scrollIntoView({behavior:'smooth',block:'start'}));
 jump.style.cssText='background:#6753bd;color:white';
 const workPanel=mk('section',container);workPanel.style.cssText='border:2px solid #76a5cc;border-radius:15px;background:#fff;padding:16px;margin:14px 0';
 mk('h3',workPanel,'✏️ 現在編寫劇本｜這裡是唯一主要編輯區');
 mk('p',workPanel,'只需選一個場景、在大方框寫內容，再按儲存草稿。空白、寫一半都能儲存。');
 const taskList=Array.isArray(myDoc.tasks)?myDoc.tasks.map(t=>({...t})):((myDoc.role||myDoc.content)?[{role:myDoc.role||'',scene:myDoc.scene||'',task:myDoc.task||'',content:myDoc.content||''}]:[]);
 const selection=select(workPanel,'我負責的場景',['第 1 幕','第 2 幕','第 3 幕'],taskList.find(t=>/第 [123] 幕/.test(t.scene||''))?.scene||'第 1 幕');
 const label=mk('label',workPanel,'我寫的劇本草稿（只有這個主要文字框）');label.style.cssText='display:block;font-weight:800;margin:12px 0 4px';
 const editor=mk('textarea',workPanel);editor.rows=11;editor.placeholder='例如：\n地點：教室\n人物：小杰、小安\n劇情：小杰發現桌上多了一張紙條……\n台詞：小安：「你看過這個嗎？」\n鏡頭：紙條特寫 → 角色反應';editor.style.cssText='width:100%;min-height:210px;padding:14px;border:2px solid #91b8db;border-radius:12px;font:inherit;line-height:1.7';
 const hint=mk('p',workPanel,'');hint.style.cssText='padding:8px 10px;background:#edf6ff;border-radius:9px';
 const localDrafts=new Map();
 function findTask(scene){return taskList.find(t=>t.scene===scene);}
 function loadEditor(){const sc=selection.value;editor.value=localDrafts.has(sc)?localDrafts.get(sc):textFromOldTask(findTask(sc));hint.textContent='目前編輯：'+sc+'；這是你的個人稿，按「儲存我的場景草稿」後，全組可以在下方看到，組長可帶入共享版。';}
 selection.addEventListener('change',loadEditor);editor.addEventListener('input',()=>{localDrafts.set(selection.value,editor.value);hint.textContent='⚠️ 有未儲存文字，請按「儲存我的場景草稿」。';});loadEditor();
 const progress=mk('p',workPanel,'目前狀態：'+(myDoc.status||'未開始'));progress.style.fontWeight='bold';
 const draftBtn=btn(workPanel,'💾 儲存我的場景草稿（可留空）',()=>saveMine(false));
 const completeBtn=btn(workPanel,'✅ 標記這份劇本已完成',()=>saveMine(true));
 draftBtn.style.cssText='background:#196aa0;color:white;padding:12px';completeBtn.style.cssText='background:#e7f2e9;color:#16623b;padding:12px';
 async function saveMine(markComplete){
  const currentScene=selection.value;localDrafts.set(currentScene,editor.value);
  if(markComplete&&!editor.value.trim()){msg('請先寫一些劇本內容；未寫完可用「儲存草稿」。');return;}
  draftBtn.disabled=completeBtn.disabled=true;
  try{
   const nextTasks=taskList.map(t=>({...t}));
   const index=nextTasks.findIndex(t=>t.scene===currentScene);
   const original=index>=0?nextTasks[index]:{};
   const updated={...original,scene:currentScene,role:original.role||'編劇／台詞',task:original.task||'編寫'+currentScene+'劇本',content:editor.value.slice(0,14000),plot:'',dialogue:'',shots:'',location:'',characters:'',seconds:''};
   if(index>=0)nextTasks[index]=updated;else nextTasks.push(updated);
   if(nextTasks.length>8)throw Error('原本已建立超過 8 個個人任務，請先通知教師協助整理。');
   const combined=nextTasks.map(t=>textFromOldTask(t)).join('\n\n').slice(0,15000);
   const nextStatus=markComplete?'已完成':'進行中';
   const ref=fs.doc(db,'filmGroups',groupId,'contributions',uid);
   await fs.runTransaction(db,async tx=>{
    const snap=await tx.get(ref),expected=Number(myDoc.revision||0);
    if(snap.exists()&&Number(snap.data().revision||0)!==expected)throw Error('你的草稿已在其他分頁更新，請先複製文字備份再重新整理。');
    tx.set(ref,{uid,seatNo:membership.seatNo,name:membership.name||'',role:nextTasks[0]?.role||'',scene:nextTasks[0]?.scene||'',task:nextTasks[0]?.task||'',content:combined,tasks:nextTasks,status:nextStatus,revision:expected+1,updatedAt:fs.serverTimestamp()});
   });
   await fetchMine();taskList.splice(0,taskList.length,...nextTasks);localDrafts.delete(currentScene);
   progress.textContent='目前狀態：'+nextStatus;
   await renderSummary();
   msg(markComplete?'✅ 已完成並儲存到小組雲端，組員可看到你的稿件。':'✅ 已儲存到小組雲端；組員可在下方閱讀，組長可用於整理共享劇本。');
  }catch(e){msg('❌ 儲存未成功：'+(e.code||e.message)+'。文字仍在畫面中，請先不要關閉。');}
  finally{draftBtn.disabled=completeBtn.disabled=false;}
 }
 const leaderPanel=mk('section',container);leaderPanel.style.cssText='border:2px solid #bd99dc;border-radius:15px;padding:16px;background:#faf6ff;margin:14px 0';
 mk('h3',leaderPanel,'📘 全組共享三場景｜組長編輯、所有組員可見');
 mk('p',leaderPanel,'這裡才是全組共同看的版本。組長存檔後，不必等三幕都寫完，所有組員重新讀取或即時更新就看得到。');
 const published=mk('div',leaderPanel);published.id='filmSharedPublished';
 const leaderEdit=mk('div',leaderPanel);leaderEdit.id='filmLeaderEditor';
 let latestVersion=String(group.finalizedAt?.seconds||'')+':'+String(group.finalizedAt?.nanoseconds||'');
 const leaderInputs=[];let leaderDirty=false;
 if(isLeader()){
  mk('p',leaderEdit,'👑 組長專用：直接在這三個文字框整理。按「儲存共享劇本」後立即更新全組資料，未寫完也可以存。');
  for(let i=0;i<3;i++){
   const area=input(leaderEdit,sceneNames[i]+'｜全組共享內容',String(group.finalizedScenes?.[i]?.content||''),7);
   area.addEventListener('input',()=>{leaderDirty=true;msg('⚠️ 組長共享版有未儲存修改。');});
   leaderInputs.push(area);
  }
  const leaderSave=btn(leaderEdit,'💾 組長儲存共享三場景（全組立即可見）',async()=>{
   leaderSave.disabled=true;
   try{
    const items=leaderInputs.map((e,i)=>({number:i+1,content:e.value.slice(0,12000)}));
    await fs.runTransaction(db,async tx=>{
     const ref=fs.doc(db,'filmGroups',groupId),snap=await tx.get(ref);if(!snap.exists())throw Error('找不到小組資料');
     const latest=snap.data().finalizedAt;
     if(String(latest?.seconds||'')+':'+String(latest?.nanoseconds||'')!==latestVersion)throw Error('其他分頁已修改共享劇本；請先備份你輸入的文字，再按重新讀取。');
     tx.update(ref,{finalizedScenes:items,finalizedBy:uid,finalizedAt:fs.serverTimestamp()});
    });
    leaderDirty=false;await fetchGroup();latestVersion=String(group.finalizedAt?.seconds||'')+':'+String(group.finalizedAt?.nanoseconds||'');
    showPublished();msg('✅ 組長三場景共享劇本已存到 Firebase，全組可見；未完成的場景仍可下次接著寫。');
   }catch(e){msg('❌ 組長共享版儲存失敗：'+(e.code||e.message)+'。請檢查 Firebase 權限，不要關閉未備份的文字。');}
   finally{leaderSave.disabled=false;}
  });leaderSave.style.cssText='background:#7152b2;color:white;padding:13px;font-weight:bold';
 }else{
  mk('p',leaderEdit,'此區由組長編輯；你可以閱讀共享版本，並在上方編寫自己的場景草稿。');
 }
 function showPublished(){
  published.replaceChildren();
  const items=Array.isArray(group?.finalizedScenes)?group.finalizedScenes:[];
  for(let i=0;i<3;i++){
   const panel=mk('div',published);panel.style.cssText='margin:8px 0;padding:10px;background:white;border:1px solid #dcd2ea;border-radius:10px';
   mk('strong',panel,sceneNames[i]);
   const val=String(items[i]?.content||'');const pre=mk('pre',panel,val||'組長尚未整理這一場（目前可先閱讀同學原稿）。');pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0';
  }
  const last=group?.finalizedAt?.toDate?.();
  if(last)mk('p',published,'最近共享更新：'+last.toLocaleString('zh-TW'));
 }
 showPublished();
 sharedPreviewUpdater=()=>{
  if(!leaderDirty)latestVersion=String(group.finalizedAt?.seconds||'')+':'+String(group.finalizedAt?.nanoseconds||'');
  showPublished();
  if(isLeader()&&!leaderDirty&&Array.isArray(group.finalizedScenes))group.finalizedScenes.forEach((x,i)=>{if(leaderInputs[i])leaderInputs[i].value=String(x.content||'');});
  if(isLeader()&&leaderDirty)msg('ℹ️ 共享版已由其他裝置更新；你仍有未儲存文字，請先備份，避免覆蓋。');
 };
 if(unsubscribeShared)unsubscribeShared();
 unsubscribeShared=fs.onSnapshot(fs.doc(db,'filmGroups',groupId),snap=>{
  if(!snap.exists()||!group||!sharedPreviewUpdater)return;
  const next=snap.data();group=next;sharedPreviewUpdater();
 },err=>msg('共享劇本即時更新失敗：'+(err.code||err.message)+'。可按上方重新讀取。'));
 const summary=mk('section',container);summary.id='filmGroupSummary';
 mk('h3',summary,'👀 三個編劇小隊交稿狀況（全組可閱讀）');
 mk('p',summary,'以下是組員個人稿件的彙整供組長參考；請不要在這裡輸入。組長要修改共享劇本，請使用上方紫色編輯區。');
 btn(summary,'🔄 更新組員的草稿',renderSummary);
 renderSummary();
 const old=mk('details',container);old.style.cssText='margin:18px 0;border:1px solid #c9d5e5;padding:12px;border-radius:10px';
 mk('summary',old,'📂 舊討論檔案／原始三場景（需要時才展開）');
 mk('p',old,'本區只用來保存舊討論、匯入參考資料；不是本次劇本的主要編輯區。');
 const raw=input(old,'原始討論資料',stagedText||group.sourceText||'',5);
 const file=mk('input',old);file.type='file';file.accept='.txt,.docx';file.style.width='100%';
 file.onchange=async()=>{const f=file.files?.[0];if(!f)return;try{if(f.size>2*1024*1024)throw Error('檔案不可超過 2MB');if(/\.docx$/i.test(f.name)){if(!window.mammoth)throw Error('Word 元件未載入');raw.value=(await window.mammoth.extractRawText({arrayBuffer:await f.arrayBuffer()})).value;}else raw.value=await f.text();}catch(e){msg('讀檔失敗：'+e.message);}};
 btn(old,'💾 儲存舊討論資料（全組可讀）',async()=>{try{
  await fs.runTransaction(db,async tx=>{const ref=fs.doc(db,'filmGroups',groupId),snap=await tx.get(ref);if(!snap.exists())throw Error('小組不存在');if(String(snap.data().sourceText||'')!==String(group.sourceText||''))throw Error('資料已更新，請先重新讀取');tx.update(ref,{sourceText:raw.value.slice(0,30000),scenes:sections(raw.value).map((v,i)=>({number:i+1,content:v.slice(0,12000)})),sourceUpdatedBy:uid,updatedAt:fs.serverTimestamp()});});await fetchGroup();msg('✅ 舊討論資料已儲存。');
 }catch(e){msg('舊討論儲存失敗：'+(e.code||e.message));}});
}
async function renderSummary(){
 const box=document.getElementById('filmGroupSummary');if(!box)return;
 box.querySelectorAll('.film-contrib').forEach(x=>x.remove());
 try{
  const snap=await fs.getDocs(fs.collection(db,'filmGroups',groupId,'contributions'));
  const list=snap.docs.map(x=>x.data()).sort((a,b)=>Number(a.seatNo)-Number(b.seatNo));
  for(let i=1;i<=3;i++){
   const panel=mk('div',box);panel.className='film-contrib';panel.style.cssText='background:#f0f7ff;border:1px solid #bdd7ef;border-radius:12px;padding:12px;margin:12px 0';
   mk('h4',panel,sceneNames[i-1]);let count=0;
   for(const d of list){for(const t of Array.isArray(d.tasks)?d.tasks:[d]){
    if(Number((String(t.scene||'').match(/\d+/)||[])[0])!==i)continue;
    count++;const c=mk('details',panel);const sum=mk('summary',c,String(d.seatNo).padStart(2,'0')+' 號｜'+(d.status||'進行中')+'｜'+legacyTaskLabel(t));sum.style.cursor='pointer';
    const pre=mk('pre',c,textFromOldTask(t)||'尚未填寫');pre.style.whiteSpace='pre-wrap';
   }}
   if(!count)mk('p',panel,'這個場景還沒有人儲存草稿。');
  }
 }catch(e){msg('讀取組員草稿失敗：'+(e.code||e.message));}
}

window.addEventListener('courseauth:stable',()=>{if(authListenerInstalled)loadStudent();else init();});window.addEventListener('coursedb:ready',init);init();
})();
