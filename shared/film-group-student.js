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
let reloadAfterLoad=false;async function loadStudent(){if(authLoading){reloadAfterLoad=true;return;}authLoading=true;try{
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
function render(){container.replaceChildren();msg('已讀取雲端小組資料；個人編輯只有按下「儲存我的工作」才會送出。');
 const header=mk('div',container);mk('h3',header,'🎬 '+membership.className+' 班｜第 '+membership.groupLabel+' 組');
 const roster=(group.members||[]).map(r=>String(r.seatNo).padStart(2,'0')+(r.name?' '+r.name:'')+(r.isLeader?'（組長）':'')).join('、');mk('p',header,'組員：'+roster);
 // Give the old draft form the imported roster, without deleting prior work.
 window.dispatchEvent(new CustomEvent('filmgroup:loaded',{detail:{members:group.members||[],groupId}}));
 const rosterTable=mk('table',header);const head=mk('tr',rosterTable);
 ['座號','姓名','身分','負責工作'].forEach(x=>mk('th',head,x));
 for(const member of group.members||[]){const tr=mk('tr',rosterTable);
   mk('td',tr,String(member.seatNo).padStart(2,'0'));mk('td',tr,member.name||'（未提供姓名，依座號辨識）');
   mk('td',tr,member.isLeader?'組長':'組員');
   mk('td',tr,'尚未認領').dataset.seatRole=String(Number(member.seatNo));
 }
 mk('p',header,'✅ 教師分組名單已自動帶入；職務與幕次要由學生認領，不會由系統猜測。');
 const source=mk('section',container);mk('h3',source,'① 小組討論資料（全組共用）');
 mk('p',source,'由任一位組員上傳原本 TXT／Word 或貼上 Google 文件文字。匯入前保留原內容，其他組員登入會看到相同資料。');
 const raw=input(source,'之前討論的文字',stagedText||group.sourceText||'',7);
 if(stagedText)mk('p',source,'✅ 已帶入剛才預覽的討論文字；請檢查後按下方「建立分幕與分工建議」及「確認並儲存」。');
 const fileLabel=mk('label',source,'📤 選擇之前的小組討論檔案（TXT／Word）');fileLabel.style.cssText='display:block;font-weight:800;margin:12px 0 4px';
 const file=mk('input',source);file.type='file';file.accept='.txt,.docx,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document';file.style.cssText='display:block;width:100%;padding:12px;background:#eaf5ff;border:2px dashed #74a9d0;border-radius:10px';
 file.onchange=async()=>{const f=file.files?.[0];if(!f)return;try{if(f.size>2*1024*1024)throw Error('檔案不可超過 2MB');
 if(/\.docx$/i.test(f.name)){if(!window.mammoth)throw Error('Word 讀取元件尚未載入，請下載成 TXT 後匯入');const r=await window.mammoth.extractRawText({arrayBuffer:await f.arrayBuffer()});raw.value=r.value;}
 else if(/\.txt$/i.test(f.name))raw.value=await f.text();else throw Error('請使用 TXT 或 DOCX');
 msg('已讀取文字，按「建立分幕建議」預覽，確認後才會共用。');}catch(e){msg(e.message)}};
 const propose=mk('div',source);
 btn(source,'🪄 建立分幕與分工建議',()=>{const parts=sections(raw.value);propose.replaceChildren();
 if(!raw.value.trim()){msg('先貼上或上傳討論資料。');return;}
 mk('p',propose,'本組固定三個場景，原稿將先提出三段建議。每個編劇小隊負責一個場景，由組長最後彙整定稿。');
 const fields=parts.map((s,i)=>input(propose,'第 '+(i+1)+' 幕｜場景、人物、台詞及待補充內容',s,4));
 btn(propose,'✅ 確認並儲存全組共用內容',async()=>{try{
 if(group.sourceText&&group.sourceText!==raw.value&&!confirm('這會更換全組原有討論文字及建議幕次。原本個人任務仍會保留，確定嗎？'))return;
 const scenes=fields.map((f,i)=>({number:i+1,content:f.value.slice(0,12000)}));
 await fs.runTransaction(db,async tx=>{const ref=fs.doc(db,'filmGroups',groupId);const existing=await tx.get(ref);if(!existing.exists()||(existing.data().sourceText||'')!==(group.sourceText||''))throw Error('其他組員已更新資料，請先重新整理以免覆蓋。');tx.update(ref,{sourceText:raw.value.slice(0,30000),scenes,updatedAt:fs.serverTimestamp(),sourceUpdatedBy:uid});});stagedText='';await fetchGroup();render();msg('✅ 原始討論與分幕已儲存，全組登入即可讀取。');
 }catch(e){msg('共用儲存失敗：'+(e.code||e.message))}});
 });
 if(group.sourceText){mk('p',source,'已存雲端討論資料（'+group.sourceText.length+' 字）');}
 const scenes=sceneDrafts();
 if(scenes.length){const tips=mk('p',container,'分工建議：每一幕至少安排編劇／台詞、鏡頭設計與拍攝責任人；可由不同組員輪流擔任本幕導演。以下內容是建議，需經組內討論確認。');tips.style.background='#edf7f1';tips.style.padding='10px';}
 const personal=mk('section',container);mk('h3',personal,'② 我的任務｜從小組原稿接續填寫');
 mk('p',personal,'本組分為三個編劇小隊，每隊負責一個場景。每位學生認領場景、填寫自己的內容，組長最後彙整三場劇本。');
 const taskList=Array.isArray(myDoc.tasks)?myDoc.tasks.slice():
   (myDoc.role?[{role:myDoc.role,scene:myDoc.scene||'',task:myDoc.task||'',content:myDoc.content||''}]:[]);
 const forms=mk('div',personal);
 const drawTask=(item={})=>{
   const card=mk('fieldset',forms);card.style.cssText='border:1px solid #bcd2dc;border-radius:12px;padding:12px;margin:10px 0';
   mk('legend',card,'我的分工');
   const role=select(card,'主要職務',work,item.role||'');
   const scene=select(card,'負責的場景／編劇小隊',['第 1 幕','第 2 幕','第 3 幕','全組共通工作'],item.scene||'');
   const original=mk('pre',card,'');original.style.cssText='white-space:pre-wrap;background:#f0f6ff;padding:8px';
   scene.onchange=()=>{const ix=Number((scene.value.match(/\d+/)||[])[0])-1;original.textContent=ix>=0?'本幕原稿：\n'+(scenes[ix]?.content||'待補充'):'全組共通工作';};scene.onchange();
   const task=input(card,'我在這個場景負責的工作',item.task||'',2);
   mk('p',card,'🎬 劇本寫作：請依小隊分工填寫，沒有負責的欄位可以留空。');
   const location=input(card,'場景地點',item.location||'');
   const characters=input(card,'出場人物',item.characters||'');
   const plot=input(card,'劇情與人物動作',item.plot||'',3);
   const dialogue=input(card,'人物台詞（註明說話角色）',item.dialogue||'',4);
   const shots=input(card,'鏡頭、景別與畫面安排',item.shots||'',3);
   const seconds=input(card,'預估秒數',item.seconds||'');
   const content=input(card,'我的補充內容',item.content||'',3);
   btn(card,'📥 複製本幕原稿到我的工作',()=>{const ix=Number((scene.value.match(/\d+/)||[])[0])-1;if(ix<0)return msg('請先選擇幕次');if(content.value.trim()&&!confirm('已有內容，確定覆蓋嗎？'))return;content.value=scenes[ix]?.content||'';});
   btn(card,'移除此項分工',()=>{if(confirm('只移除此畫面中的任務；須按儲存才會生效。'))card.remove();});
   card.filmInputs={role,scene,task,content,location,characters,plot,dialogue,shots,seconds};
 };
 if(taskList.length)taskList.forEach(drawTask);else drawTask();
 btn(personal,'＋ 新增另一項幕次或兼任職務',()=>{if(forms.children.length>=8)return msg('每人最多認領 8 項任務');drawTask();});
 const currentProgress=mk('p',personal,'目前進度：'+(myDoc.status||'未開始'));
 currentProgress.style.cssText='font-weight:700;padding:7px 10px;background:#f0f7ff;border-radius:8px';
 mk('p',personal,'💾 只寫一半也可以存草稿：所有文字欄位與職務、幕次都可先留空；按「標記已完成」才檢查必要內容。草稿不代表已經交件，也不會額外增加星星。');
 const draftButton=btn(personal,'💾 儲存草稿（可留空）',()=>savePersonal(false));
 const finishButton=btn(personal,'✅ 標記已完成',()=>savePersonal(true));
 let dirty=false;
 const flagDirty=()=>{dirty=true;msg('⚠️ 有尚未儲存的劇本內容，請按「儲存草稿」。');};
 forms.addEventListener('input',flagDirty);forms.addEventListener('change',flagDirty);
 // 重新整理後沿用原本的 revision，避免不同分頁互相覆蓋。
 async function savePersonal(markComplete){
  draftButton.disabled=true;finishButton.disabled=true;
  try{
   const tasks=[...forms.children].filter(c=>c.filmInputs).map(c=>{
    const x=c.filmInputs;
    return {role:x.role.value,scene:x.scene.value,task:x.task.value.trim().slice(0,1000),
      content:x.content.value.slice(0,15000),location:x.location.value.slice(0,250),
      characters:x.characters.value.slice(0,500),plot:x.plot.value.slice(0,5000),
      dialogue:x.dialogue.value.slice(0,5000),shots:x.shots.value.slice(0,5000),seconds:x.seconds.value.slice(0,30)};
   });
   if(tasks.reduce((n,t)=>n+[t.content,t.plot,t.dialogue,t.shots].reduce((a,v)=>a+v.length,0),0)>15000)
     throw Error('個人劇本內容合計上限 15000 字；請分段精簡後再儲存。');
   // 空白任務不會阻止草稿儲存。只有主動標記完成時才驗證。
   if(markComplete){
     if(!tasks.length||tasks.some(t=>!t.role||!t.scene||!t.task))
       throw Error('尚未完成提交：每項任務需指定職務、場景及具體工作。你仍可按「儲存草稿」保留目前內容。');
     if(tasks.some(t=>![t.content,t.plot,t.dialogue,t.shots].some(v=>v.trim())))
       throw Error('尚未完成提交：請為每項任務寫出至少一段劇情、台詞、分鏡或補充內容。仍可先儲存草稿。');
   }
   const hasWriting=tasks.some(t=>[t.role,t.scene,t.task,t.content,t.location,t.characters,t.plot,t.dialogue,t.shots,t.seconds].some(v=>String(v||'').trim()));
   const nextStatus=markComplete?'已完成':(hasWriting?'進行中':'未開始');
   const ref=fs.doc(db,'filmGroups',groupId,'contributions',uid);
   await fs.runTransaction(db,async tx=>{
     const current=await tx.get(ref);
     const expected=Number(myDoc.revision||0);
     if(current.exists() && Number(current.data().revision||0)!==expected)
       throw Error('其他分頁已更新這份草稿；請先複製目前文字備份，再重新讀取，避免覆蓋。');
     // 舊教師端依然使用 task/content；新稿仍放在 tasks 中，不變更資料集合。
     const first=tasks[0]||{role:'',scene:'',task:''};
     tx.set(ref,{uid,seatNo:membership.seatNo,name:membership.name||'',
       role:first.role,scene:first.scene,task:first.task,
       content:tasks.map(t=>scriptText(t)).join('\n\n').slice(0,15000),
       tasks,status:nextStatus,revision:expected+1,updatedAt:fs.serverTimestamp()});
   });
   await fetchMine();
   dirty=false;
   currentProgress.textContent='目前進度：'+nextStatus;
   await renderSummary();
   msg(markComplete?'✅ 已標記完成並儲存至小組雲端。':'✅ 草稿已儲存至小組雲端；未填完也可下次繼續。');
  }catch(e){msg('❌ '+(markComplete?'完成提交':'草稿儲存')+'失敗：'+(e.code||e.message)+'；目前文字仍保留在此畫面，請不要直接關閉。');}
  finally{draftButton.disabled=false;finishButton.disabled=false;}
 }
 const summary=mk('section',container);summary.id='filmGroupSummary';mk('h3',summary,'③ 小組劇本彙整與各人進度');
 btn(summary,'🔄 更新全組成果',renderSummary);renderSummary();
}
async function renderSummary(){
 const box=document.getElementById('filmGroupSummary');if(!box)return;
 box.querySelectorAll('.film-contrib').forEach(n=>n.remove());
 try{
  const snap=await fs.getDocs(fs.collection(db,'filmGroups',groupId,'contributions'));
  const list=snap.docs.map(s=>s.data()).sort((a,b)=>Number(a.seatNo)-Number(b.seatNo));
  for(const r of list){
   const cell=document.querySelector('#filmGroupWorkspace [data-seat-role="'+Number(r.seatNo)+'"]');
   if(cell)cell.textContent=(Array.isArray(r.tasks)?r.tasks.map(t=>t.role+'／'+t.scene).join('、'):[r.role,r.scene].filter(Boolean).join('／'))||'尚未認領';
  }
  const drafts=[];
  for(let i=1;i<=3;i++){
   const panel=mk('section',box);panel.className='film-contrib';panel.style.cssText='background:#f0f7ff;border:1px solid #bdd7ef;padding:12px;border-radius:12px;margin:12px 0';
   mk('h4',panel,sceneNames[i-1]+'｜第 '+i+' 編劇小隊');
   const contributions=[];
   for(const r of list){for(const task of (Array.isArray(r.tasks)?r.tasks:[r])){
    if(Number((String(task.scene||'').match(/\d+/)||[])[0])!==i)continue;
    contributions.push({seat:String(r.seatNo).padStart(2,'0'),task});
   }}
   for(const c of contributions){const item=mk('div',panel);item.style.cssText='padding:10px;background:#fff;border-radius:8px;margin:8px 0';
    mk('strong',item,c.seat+' 號｜'+(c.task.role||'')+'｜'+(c.task.task||''));
    const pre=mk('pre',item,scriptText(c.task)||'尚未填寫');pre.style.whiteSpace='pre-wrap';}
   if(!contributions.length)mk('p',panel,'此場景尚無同學交稿');
   drafts.push(contributions.map(c=>'【'+c.seat+' 號｜'+(c.task.role||'')+'】\n'+scriptText(c.task)).join('\n\n'));
  }
  // 組長才看得到整合編輯功能；每位組員都可以閱讀正式劇本。
  const isLeader=Number(group.leaderSeatNo||group.members?.find(m=>m.isLeader)?.seatNo)===Number(membership.seatNo);
  const finalPanel=mk('section',box);finalPanel.className='film-contrib';finalPanel.style.cssText='padding:14px;border:2px solid #80aebf;border-radius:12px;margin:12px 0';
  mk('h3',finalPanel,'📘 三場景正式劇本（組長彙整）');
  const finals=Array.isArray(group.finalizedScenes)?group.finalizedScenes:[];
  if(isLeader){
   mk('p',finalPanel,'組長可以參考每場景的同學稿件，修改劇情銜接後發布定稿。彙整不會覆蓋個人原稿。');
   const fields=[0,1,2].map(i=>{const field=input(finalPanel,sceneNames[i]+'｜組長整理後的正式內容',String(finals[i]?.content||''),9);
    btn(finalPanel,'帶入第 '+(i+1)+' 場同學稿件',()=>{if(field.value.trim()&&!confirm('將以小隊目前稿件覆蓋這個尚未發布的編輯框，確定嗎？'))return;field.value=drafts[i]||'';});return field;});
   btn(finalPanel,'✅ 組長確認並發布三場景正式劇本',async()=>{
    if(fields.some(f=>!f.value.trim()))return msg('三個場景都要完成才能發布正式劇本。');
    if(!confirm('確定發布三個場景的正式劇本？所有組員都會看到新版本。'))return;
    try{await fs.runTransaction(db,async tx=>{const ref=fs.doc(db,'filmGroups',groupId);const current=await tx.get(ref);
     if(!current.exists())throw Error('找不到小組');
     const existing=current.data();
     if(String(existing.finalizedBy||'')!==String(group.finalizedBy||'')||String(existing.finalizedAt?.seconds||'')!==String(group.finalizedAt?.seconds||''))throw Error('正式劇本已更新，請重新讀取。');
     tx.update(ref,{finalizedScenes:fields.map((f,i)=>({number:i+1,content:f.value.slice(0,12000)})),finalizedBy:uid,finalizedAt:fs.serverTimestamp()});
    });await fetchGroup();await renderSummary();msg('✅ 組長已發布三場景正式劇本。');}
    catch(e){msg('發布失敗：'+(e.code||e.message)+'；請確認 Firebase 規則已更新。');}
   });
  }else{mk('p',finalPanel,'此區由組長彙整，組員可查看定稿；你仍可回到個人任務修改自己負責的場景。');}
  finals.forEach((f,i)=>{const panel=mk('details',finalPanel);panel.open=true;mk('summary',panel,sceneNames[i]||'場景');const pre=mk('pre',panel,String(f.content||''));pre.style.whiteSpace='pre-wrap';});
  if(!finals.length)mk('p',finalPanel,'組長尚未發布正式劇本。');
 }catch(e){msg('讀取小組成果失敗：'+(e.code||e.message));}
}

window.addEventListener('courseauth:stable',()=>{if(authListenerInstalled)loadStudent();else init();});window.addEventListener('coursedb:ready',init);init();
})();
