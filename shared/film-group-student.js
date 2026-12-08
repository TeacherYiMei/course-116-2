// v17.80 微電影小組共用資料 / 個人任務；不操作原有星星與個人企畫。
(async()=>{
'use strict';
const root=document.getElementById('filmGroupWorkspace'); if(!root)return;
const h=(tag,text,parent)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent?.append(e);return e};
const msg=(t)=>{status.textContent=t};
const status=h('p','讀取分組資料中…',root);
const container=h('div','',root);
const mk=(tag,parent,text)=>h(tag,text,parent);
let auth,db,fs,groupId='',membership=null,group=null,uid='',myDoc=null;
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
async function init(){try{
  const cfg=window.COURSE115_FIREBASE_CONFIG;if(!cfg?.enabled)throw Error('Firebase 尚未啟用');
  const [am,au,f]=await Promise.all([import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js')]);
  const app=am.getApps().length?am.getApp():am.initializeApp(cfg);auth=au.getAuth(app);db=f.getFirestore(app);fs=f;
  await new Promise(resolve=>{let stop=()=>{};stop=au.onAuthStateChanged(auth,()=>{stop();resolve()})});
  const user=auth.currentUser;if(!user||user.isAnonymous){msg('請先以正式學生帳號登入，再進入微電影小組工作室。');return;}
  uid=user.uid;
  const s=await fs.getDoc(fs.doc(db,'filmMemberships',uid));if(!s.exists()){msg('尚未有你的分組。請教師先在教師端匯入 TXT 分組名單。');return;}
  membership=s.data();groupId=String(membership.groupId||'');if(!/^[0-9]{3}_[A-Za-z0-9_-]{1,30}$/.test(groupId))throw Error('小組代碼格式錯誤');
  const me=window.STORE?.me?.();if(me&&(String(me.cls)!==String(membership.className)||Number(me.seat)!==Number(membership.seatNo)))throw Error('登入身分與分組資料不符');
  await Promise.all([fetchGroup(),fetchMine()]);render();
}catch(e){msg('小組載入失敗：'+(e.code||e.message));}}
function render(){container.replaceChildren();msg('已讀取雲端小組資料；個人編輯只有按下「儲存我的工作」才會送出。');
 const header=mk('div',container);mk('h3',header,'🎬 '+membership.className+' 班｜第 '+membership.groupLabel+' 組');
 const roster=(group.members||[]).map(r=>String(r.seatNo).padStart(2,'0')+' '+r.name).join('、');mk('p',header,'組員：'+roster);
 const source=mk('section',container);mk('h3',source,'① 小組討論資料（全組共用）');
 mk('p',source,'由任一位組員上傳原本 TXT／Word 或貼上 Google 文件文字。匯入前保留原內容，其他組員登入會看到相同資料。');
 const raw=input(source,'之前討論的文字',group.sourceText||'',7);
 const file=mk('input',source);file.type='file';file.accept='.txt,.docx,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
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
 await fs.runTransaction(db,async tx=>{const ref=fs.doc(db,'filmGroups',groupId);const existing=await tx.get(ref);if(!existing.exists()||(existing.data().sourceText||'')!==(group.sourceText||''))throw Error('其他組員已更新資料，請先重新整理以免覆蓋。');tx.update(ref,{sourceText:raw.value.slice(0,30000),scenes,updatedAt:fs.serverTimestamp(),sourceUpdatedBy:uid});});await fetchGroup();render();msg('✅ 原始討論與分幕已儲存，全組登入即可讀取。');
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
   mk('strong',card,String(r.seatNo).padStart(2,'0')+' '+r.name+'｜'+r.scene+'｜'+r.role+'（'+r.status+'）');mk('p',card,r.task);const detail=mk('p',card,r.content||'尚未填寫內容');detail.style.whiteSpace='pre-wrap';}
  if(!list.length)mk('p',box,'尚無組員交件').className='film-contrib';
 }catch(e){msg('讀取小組成果失敗：'+(e.code||e.message));}}
window.addEventListener('courseauth:stable',init);window.addEventListener('coursedb:ready',init);init();
})();
