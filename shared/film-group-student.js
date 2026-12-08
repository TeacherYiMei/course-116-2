// v17.86 微電影小組共用資料 / 個人任務；不操作原有星星與個人企畫。
(async()=>{
'use strict';
const root=document.getElementById('filmGroupWorkspace'); if(!root)return;
const h=(tag,text,parent)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent?.append(e);return e};
const msg=(t)=>{status.textContent=t};
const status=h('p','讀取分組資料中…',root);
const container=h('div','',root);
const mk=(tag,parent,text)=>h(tag,text,parent);
let auth,db,fs,authListenerInstalled=false,authLoading=false,groupId='',membership=null,group=null,uid='',myDoc=null;
let stagedText='';
const work=['導演／統籌','編劇／台詞','分鏡／鏡頭設計','攝影','演員／表演','場記／進度','道具／場景','素材整理','其他'];
function input(parent,label,value='',rows=0){const l=mk('label',parent,label);l.style.display='block';l.style.margin='8px 0';const i=mk(rows?'textarea':'input',l);i.style.width='100%';i.style.padding='9px';if(rows)i.rows=rows;i.value=value||'';return i;}
function btn(parent,title,fn){const b=mk('button',parent,title);b.type='button';b.style.margin='6px';b.onclick=fn;return b;}
function select(parent,label,options,value){const l=mk('label',parent,label+'　');const e=mk('select',l);e.append(new Option('請選擇',''));options.forEach(v=>e.append(new Option(v,v)));e.value=value||'';return e;}
function sections(raw){const t=String(raw||'').replace(/\r/g,'').trim();const lines=t.split(/\n+/).map(s=>s.trim()).filter(Boolean);
  const found=lines.filter(s=>/^(第[一二三四五六1-6]+[幕場]|場景\s*[1-6]|scene\s*[1-6])/i.test(s));
  if(found.length>=2){const parts=[];for(const line of lines){if(/^(第[一二三四五六1-6]+[幕場]|場景\s*[1-6]|scene\s*[1-6])/i.test(line))parts.push(line);else if(parts.length)parts[parts.length-1]+='\n'+line;}
  return parts.slice(0,8);}
  const clean=lines.filter(s=>!/^(組員|分組名單|班級|座號|姓名)[:：]/.test(s));
  const n=Math.min(4,Math.max(1,Math.ceil(clean.length/3)));
  return Array.from({length:n},(_,i)=>clean.slice(i*Math.ceil(clean.length/n),(i+1)*Math.ceil(clean.length/n)).join('\n'));
}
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
async function loadStudent(){if(authLoading)return;authLoading=true;try{
 const user=auth.currentUser;groupId='';membership=null;group=null;myDoc=null;uid='';
 if(!user||user.isAnonymous){container.replaceChildren();previewImport();msg('目前尚未登入正式學生帳號。可先預覽討論資料；登入後本頁會自動重新載入分組。');return;}
  uid=user.uid;
  // 從 Firebase 正式學生登入信箱取得班級與座號，不以舊 students 文件當唯一來源。
  const match=String(user.email||'').toLowerCase().match(/^python1151-(\d{3})-(\d{2})@student\.course115\.local$/);
  if(!match){container.replaceChildren();previewImport();msg('目前 Firebase 登入信箱不是班級座號格式；請由闖關地圖使用正式學生帳號登入後重新開啟此頁。');return;}
  const studentClass=match[1],studentSeat=match[2];
  let s=await fs.getDoc(fs.doc(db,'filmSeatMemberships',studentClass+'_'+studentSeat));
  if(!s.exists()){ // 相容教師曾經成功匯入的 v17.83 依 uid 分組資料
    s=await fs.getDoc(fs.doc(db,'filmMemberships',uid));
  }
  if(!s.exists()){container.replaceChildren();previewImport();msg('教師尚未匯入 '+studentClass+' 班 '+studentSeat+' 號的分組。可以先預覽舊討論檔，但暫時不會存入小組。');return;}
  membership=s.data();
  if(String(membership.className)!==studentClass||Number(membership.seatNo)!==Number(studentSeat))throw Error('分組名單與登入的班級座號不符');groupId=String(membership.groupId||'');if(!/^[0-9]{3}_[A-Za-z0-9_-]{1,30}$/.test(groupId))throw Error('小組代碼格式錯誤');
  const me=window.STORE?.me?.();if(me&&(String(me.cls)!==String(membership.className)||Number(me.seat)!==Number(membership.seatNo)))throw Error('地圖登入身分與 Firebase 帳號不一致；請使用同一名學生帳號登入');
  await Promise.all([fetchGroup(),fetchMine()]);render();
}catch(e){container.replaceChildren();previewImport();msg('小組載入失敗：'+(e.code||e.message)+'。請確認教師已完成匯入與 Firestore 規則部署。');}finally{authLoading=false;}}
function render(){container.replaceChildren();msg('已讀取雲端小組資料；個人編輯只有按下「儲存我的工作」才會送出。');
 const header=mk('div',container);mk('h3',header,'🎬 '+membership.className+' 班｜第 '+membership.groupLabel+' 組');
 const roster=(group.members||[]).map(r=>String(r.seatNo).padStart(2,'0')+(r.name?' '+r.name:'')+(r.isLeader?'（組長）':'')).join('、');mk('p',header,'組員：'+roster);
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
 mk('p',propose,'依原稿文字分段，共 '+parts.length+' 幕；請小組自行確認並修正，不會自動杜撰劇情。');
 const fields=parts.map((s,i)=>input(propose,'第 '+(i+1)+' 幕｜場景、人物、台詞及待補充內容',s,4));
 btn(propose,'✅ 確認並儲存全組共用內容',async()=>{try{
 if(group.sourceText&&group.sourceText!==raw.value&&!confirm('這會更換全組原有討論文字及建議幕次。原本個人任務仍會保留，確定嗎？'))return;
 const scenes=fields.map((f,i)=>({number:i+1,content:f.value.slice(0,12000)}));
 await fs.runTransaction(db,async tx=>{const ref=fs.doc(db,'filmGroups',groupId);const existing=await tx.get(ref);if(!existing.exists()||(existing.data().sourceText||'')!==(group.sourceText||''))throw Error('其他組員已更新資料，請先重新整理以免覆蓋。');tx.update(ref,{sourceText:raw.value.slice(0,30000),scenes,updatedAt:fs.serverTimestamp(),sourceUpdatedBy:uid});});stagedText='';await fetchGroup();render();msg('✅ 原始討論與分幕已儲存，全組登入即可讀取。');
 }catch(e){msg('共用儲存失敗：'+(e.code||e.message))}});
 });
 if(group.sourceText){mk('p',source,'已存雲端討論資料（'+group.sourceText.length+' 字）');}
 const scenes=Array.isArray(group.scenes)?group.scenes:[];
 if(scenes.length){const tips=mk('p',container,'分工建議：每一幕至少安排編劇／台詞、鏡頭設計與拍攝責任人；可由不同組員輪流擔任本幕導演。以下內容是建議，需經組內討論確認。');tips.style.background='#edf7f1';tips.style.padding='10px';}
 const personal=mk('section',container);mk('h3',personal,'② 我的任務｜從小組原稿接續填寫');
 if(!scenes.length)mk('p',personal,'請先建立分幕，或請負責同學匯入之前的討論資料。');
 const role=select(personal,'我的主要職務',work,myDoc.role);
 const sceneChoice=select(personal,'我負責的幕次',scenes.map((s,i)=>'第 '+(i+1)+' 幕'),myDoc.scene);
 const preview=mk('p',personal,'');preview.style.whiteSpace='pre-wrap';preview.style.background='#f0f6ff';preview.style.padding='10px';
 const show=()=>{const ix=Number((sceneChoice.value.match(/\d+/)||[])[0])-1;preview.textContent=ix>=0?'原稿已填寫內容：\n'+(scenes[ix]?.content||'待補充'):'請選擇負責幕次';};sceneChoice.onchange=()=>{show();if(!myDoc.content&&!details.value.trim()){const ix=Number((sceneChoice.value.match(/\d+/)||[])[0])-1;if(ix>=0)details.value=scenes[ix]?.content||'';}};show();
 const assigned=input(personal,'我的具體分工（例如：第 2 幕台詞、分鏡、攝影）',myDoc.task||'',2);
 const details=input(personal,'我負責完成的內容（可直接依原稿接續修改）',myDoc.content||'',6);
 btn(personal,'📥 將選定幕次的舊討論帶入我的欄位',()=>{const ix=Number((sceneChoice.value.match(/\d+/)||[])[0])-1;if(ix<0){msg('請先選擇負責幕次');return;}if(details.value.trim()&&!confirm('個人欄位已有文字，確定要用原稿取代？'))return;details.value=scenes[ix]?.content||'';msg('已帶入小組原稿。請修改成自己負責完成的部分，再按儲存。');});
 if(!myDoc.content&&myDoc.scene){const ix=Number((myDoc.scene.match(/\d+/)||[])[0])-1;if(ix>=0)details.value=scenes[ix]?.content||'';}
 const workStatus=select(personal,'進度',['未開始','進行中','已完成'],myDoc.status||'未開始');
 btn(personal,'💾 儲存我的工作',async()=>{try{if(!role.value||!sceneChoice.value||!assigned.value.trim())throw Error('請先選職務、幕次與具體工作');
 await fs.setDoc(fs.doc(db,'filmGroups',groupId,'contributions',uid),{uid,seatNo:membership.seatNo,name:membership.name,role:role.value,scene:sceneChoice.value,task:assigned.value.slice(0,1000),content:details.value.slice(0,15000),status:workStatus.value,updatedAt:fs.serverTimestamp()});
 await fetchMine();await renderSummary();msg('✅ 已存入小組的個人任務；其他組員和教師可以查看。');}catch(e){msg('個人儲存失敗：'+(e.code||e.message))}});
 const summary=mk('section',container);summary.id='filmGroupSummary';mk('h3',summary,'③ 小組劇本彙整與各人進度');
 btn(summary,'🔄 更新全組成果',renderSummary);renderSummary();
}
async function renderSummary(){const box=document.getElementById('filmGroupSummary');if(!box)return;box.querySelectorAll('.film-contrib').forEach(n=>n.remove());
 try{const snap=await fs.getDocs(fs.collection(db,'filmGroups',groupId,'contributions'));
  const list=snap.docs.map(s=>s.data()).sort((a,b)=>Number(a.seatNo)-Number(b.seatNo));
  for(const r of list){const card=mk('div',box);card.className='film-contrib';card.style.cssText='border:1px solid #cbd5e1;border-radius:8px;padding:10px;margin:8px 0';
   mk('strong',card,String(r.seatNo).padStart(2,'0')+(r.name?' '+r.name:'')+(r.isLeader?'（組長）':'')+'｜'+r.scene+'｜'+r.role+'（'+r.status+'）');mk('p',card,r.task);const detail=mk('p',card,r.content||'尚未填寫內容');detail.style.whiteSpace='pre-wrap';}
  if(!list.length)mk('p',box,'尚無組員交件').className='film-contrib';
 }catch(e){msg('讀取小組成果失敗：'+(e.code||e.message));}}
window.addEventListener('courseauth:stable',()=>{if(authListenerInstalled)loadStudent();else init();});window.addEventListener('coursedb:ready',init);init();
})();
