// v18.12 教師匯入：910-30與910-36是兩個正式座號；36號可設為組長。
(async()=>{'use strict';
const root=document.getElementById('filmGroupTeacher');if(!root)return;
const mk=(tag,parent,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;parent.append(e);return e};
const say=t=>{info.textContent=t};let db,auth,fs,profile=null,pending=[],generation=0;
mk('h2',root,'微電影小組管理');
const settings=mk('details',root);mk('summary',settings,'匯入／調整分組名單');
mk('p',settings,'格式：班級,組別,座號,姓名（姓名可留空），或班級換行後填「第一組：2、5、6 組長：2」。');
const file=mk('input',settings);file.type='file';file.accept='.txt,text/plain';file.style.margin='10px';
const preview=mk('pre',settings,'尚未選擇檔案');preview.style.cssText='white-space:pre-wrap;max-height:230px;overflow:auto';
const info=mk('p',settings,'請先登入教師帳號');const send=mk('button',settings,'確認並儲存分組名單');send.type='button';send.disabled=true;
const normalize=s=>String(s||'').trim();
const chineseNums={'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10};
function parse(txt){
 const rows=[];let cls='';let leaderByGroup=new Map();
 const lines=txt.replace(/^\uFEFF/,'').split(/\r?\n/);
 for(const [i,original] of lines.entries()){
  const line=original.trim();if(!line)continue;
  if(/^\d{3}$/.test(line)){cls=line;continue;}
  const groupLine=line.match(/^第\s*([一二三四五六七八九十]|\d+)\s*組\s*[：:]\s*(.*)$/);
  if(groupLine){
   if(!cls)throw Error('第 '+(i+1)+' 行之前缺少班級（例如 904）');
   const group=String(chineseNums[groupLine[1]]||Number(groupLine[1]));
   const rest=groupLine[2].replace(/\s+/g,'');
   const found=rest.match(/組長[：:]?(\d{1,2})$/);
   if(!found)throw Error('第 '+(i+1)+' 行缺少組長座號：'+line);
   const leader=String(Number(found[1])).padStart(2,'0');
   const members=rest.slice(0,found.index).split(/[、,，;；]/).map(x=>x.trim()).filter(Boolean);
   if(!members.length||members.some(x=>!/^\d{1,2}$/.test(x)||Number(x)<1||Number(x)>99))throw Error('第 '+(i+1)+' 行座號清單格式錯誤：'+line);
   if(!members.some(x=>Number(x)===Number(leader)))throw Error('第 '+(i+1)+' 行組長 '+leader+' 不在組員名單內');
   const key=cls+'_'+group;
   if(leaderByGroup.has(key))throw Error('重複組別：'+cls+' 班第 '+group+' 組');
   leaderByGroup.set(key,leader);
   for(const seat of members)rows.push({cls,group,seat:String(Number(seat)).padStart(2,'0'),name:'',leaderSeat:leader});
   continue;
  }
  const a=line.split(/[\t,，]/).map(normalize);
  if(/^班級$/.test(a[0]))continue;
  if(a.length>=3&&/^\d{3}$/.test(a[0])&&/^[A-Za-z0-9_-]{1,30}$/.test(a[1])&&/^\d{1,2}$/.test(a[2])){
   rows.push({cls:a[0],group:a[1],seat:String(Number(a[2])).padStart(2,'0'),name:a[3]||'',leaderSeat:''});continue;
  }
  throw Error('第 '+(i+1)+' 行無法辨識：'+line);
 }
 if(!rows.length)throw Error('沒有可匯入的名單');
 const keys=new Set();for(const r of rows){const k=r.cls+'_'+r.seat;if(keys.has(k))throw Error('座號重複分組：'+k);keys.add(k);}
 return rows;
}
file.onchange=async()=>{send.disabled=true;pending=[];try{if(!file.files?.[0])return;if(file.files[0].size>1000000)throw Error('TXT 超過 1MB');pending=parse(await file.files[0].text());
 preview.textContent=pending.map(r=>`${r.cls}班 第${r.group}組 ${r.seat}號${r.name?" "+r.name:""}${r.leaderSeat===r.seat?" ★組長":""}`).join('\n');send.disabled=!profile;say('已解析 '+pending.length+' 人；核對後可寫入小組資料（不需要姓名，不核對舊學生紀錄）。');}catch(e){preview.textContent='格式錯誤';say(e.message)}};
try{const cfg=window.COURSE115_FIREBASE_CONFIG;const [app,am,f]=await Promise.all([import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js')]);
 const a=app.getApps().length?app.getApp():app.initializeApp(cfg);auth=am.getAuth(a);db=f.getFirestore(a);fs=f;
 am.onAuthStateChanged(auth,async u=>{profile=null;send.disabled=true;if(!u){generation++;results.replaceChildren();say('請先登入教師端');return;}try{const s=await f.getDoc(f.doc(db,'teachers',u.uid));if(s.exists()&&['teacher','admin'].includes(s.data().role)){profile=s.data();send.disabled=!pending.length;say('已登入');setTimeout(()=>view.click(),0);}else say('此帳號無教師權限');}catch(e){say('教師權限驗證失敗：'+e.message)}});
}catch(e){say('Firebase 初始化失敗：'+e.message)}
// 教師可從同一畫面查看已匯入分組與學生個人進度。
const view=mk('button',root,'更新小組資料');view.type='button';view.style.margin='10px';
const results=mk('div',root);results.style.cssText='white-space:normal;padding:8px 0';
const viewInfo=mk('p',root,'⚠️ 尚未從 Firebase 讀取分組。請先登入教師帳號。');viewInfo.style.fontWeight='700';
view.onclick=async()=>{
 const token=++generation, selected=String(document.getElementById('classFilter')?.value||'');
 const owner=auth?.currentUser?.uid;
 const current=()=>token===generation&&owner===auth?.currentUser?.uid&&selected===String(document.getElementById('classFilter')?.value||'');
 results.replaceChildren();if(!profile||!owner){viewInfo.textContent='請先登入教師帳號';return;}
 viewInfo.textContent='讀取'+(selected?selected+' 班':'授權班級')+'小組資料中…';
 try{
 const classes=profile.role==='admin'?null:(profile.classes||[]).map(String);
 if(classes&&(!classes.length||(selected&&!classes.includes(selected))))throw Error('沒有此班級權限');
 const col=fs.collection(db,'filmGroups');
 const queries=selected?[fs.getDocs(fs.query(col,fs.where('className','==',selected)))]:classes?classes.map(c=>fs.getDocs(fs.query(col,fs.where('className','==',c)))):[fs.getDocs(col)];
 const groupDocs=(await Promise.all(queries)).flatMap(x=>x.docs);
 if(!current())return;
 const ordered=groupDocs.filter(doc=>!selected||String(doc.data().className)===selected).sort((a,b)=>String(a.data().className).localeCompare(String(b.data().className))||String(a.data().groupLabel).localeCompare(String(b.data().groupLabel),undefined,{numeric:true}));
 const fragment=document.createDocumentFragment();
 for(const doc of ordered){
 if(!current())return;
 const g=doc.data(),cls=String(g.className||'');
 const members=Array.isArray(g.members)?g.members:[];
 const leader=m=>m.isLeader|| (String(g.leaderSeatNo||'').trim()!==''&&Number(m.seatNo)===Number(g.leaderSeatNo));
 const card=mk('section',fragment);card.style.cssText='border:1px solid #c9dce4;border-radius:12px;padding:12px;margin:10px 0;background:white';
 mk('h3',card,cls+' 班 第 '+g.groupLabel+' 組');
 mk('p',card,members.length?members.map(m=>String(m.seatNo).padStart(2,'0')+'號'+(m.name?' '+m.name:'')+(leader(m)?'（組長）':'')).join('、'):'尚無組員名單');
 const sourceBox=mk('details',card);mk('summary',sourceBox,'查看小組討論原稿與分幕');
 mk('pre',sourceBox,g.sourceText||'尚未上傳討論原稿').style.cssText='white-space:pre-wrap;max-height:220px;overflow:auto';
 (g.scenes||[]).forEach((sc,i)=>{const d=mk('details',sourceBox);mk('summary',d,'第'+(i+1)+'幕');mk('pre',d,sc.content||'').style.whiteSpace='pre-wrap';});
 let bySeat=new Map(),readError=false;
 try{const contributions=await fs.getDocs(fs.collection(db,'filmGroups',doc.id,'contributions'));bySeat=new Map(contributions.docs.map(c=>{const d=c.data();return [String(Number(d.seatNo||0)),d]}));}catch(e){readError=true;}
 if(!current())return;
 if(readError)mk('p',card,'個人任務暫時無法讀取，分組名單仍保留。');
 const table=mk('table',card);table.style.cssText='width:100%;border-collapse:collapse;margin:8px 0;font-size:.94rem';
 const head=mk('tr',table);['座號／姓名','身分','個人任務與內容','進度','更新時間'].forEach(x=>mk('th',head,x).style.cssText='padding:8px;border:1px solid #d3e4ea;background:#e5f4f8;text-align:left');
 for(const m of members){const d=bySeat.get(String(Number(m.seatNo)));const tr=mk('tr',table);
 [String(m.seatNo).padStart(2,'0')+(m.name?' '+m.name:''),leader(m)?'組長':'組員',readError?'無法讀取':d?(Array.isArray(d.tasks)?d.tasks.map(t=>[t.scene,t.role,t.task,t.content].filter(Boolean).join('｜')).join('\n\n'):[d.scene,d.role,d.task,d.content].filter(Boolean).join('｜')):'尚未認領',readError?'—':d?.status||'未開始',d?.updatedAt?.toDate?.()?.toLocaleString('zh-TW')||'—'].forEach(x=>mk('td',tr,x).style.cssText='padding:7px;border:1px solid #d3e4ea;white-space:pre-wrap');}
 }
 if(!current())return;
 results.replaceChildren(fragment);viewInfo.textContent=(selected?selected+' 班':'全部授權班級')+'｜共 '+ordered.length+' 組';
 }catch(e){if(current())viewInfo.textContent='讀取失敗：'+(e.code||e.message);}
};
document.getElementById('classFilter')?.addEventListener('change',()=>{if(profile)view.click();});
document.getElementById('refreshBtn')?.addEventListener('click',()=>{if(profile)view.click();});
send.onclick=async()=>{if(!profile||!pending.length)return;send.disabled=true;try{
 const errors=[];
 for(const r of pending){if(profile.role!=='admin'&&!(Array.isArray(profile.classes)&&profile.classes.map(String).includes(r.cls))){errors.push(r.cls+' 班無授權');}}
 if(errors.length)throw Error(errors.join('；'));
 // 以班級為單位完整替換名單：一次原子提交，並撤銷移出小組的舊權限。
 const classesInFile=[...new Set(pending.map(r=>r.cls))];
 const memberships=pending.map(r=>({...r,groupId:r.cls+'_'+r.group,membershipId:r.cls+'_'+r.seat}));
 const byGroup=new Map();for(const m of memberships){if(!byGroup.has(m.groupId))byGroup.set(m.groupId,[]);byGroup.get(m.groupId).push(m);}
 const oldGroups=(await Promise.all(classesInFile.map(c=>fs.getDocs(fs.query(fs.collection(db,'filmGroups'),fs.where('className','==',c)))))).flatMap(s=>s.docs);
 const oldMembers=(await Promise.all(classesInFile.map(c=>fs.getDocs(fs.query(fs.collection(db,'filmSeatMemberships'),fs.where('className','==',c)))))).flatMap(s=>s.docs);
 const missing=oldMembers.filter(d=>!memberships.some(m=>m.membershipId===d.id));
 const removedGroups=oldGroups.filter(d=>!byGroup.has(d.id));
 const nops=byGroup.size+memberships.length+missing.length+removedGroups.length;
 if(nops>450)throw Error('本次異動 '+nops+' 筆超過安全批次上限；請按班級分開上傳 TXT。');
 const changed=oldMembers.filter(d=>memberships.some(m=>m.membershipId===d.id&&m.groupId!==d.data().groupId));
 if(!confirm('這次將完整替換檔案內 '+classesInFile.join('、')+' 班分組\n'+memberships.length+' 人、'+byGroup.size+' 組；換組 '+changed.length+' 人，移出 '+missing.length+' 人。\n舊作品保留，但移出成員將失去舊組存取權。確定執行？'))return;
 // Firestore writeBatch 為原子提交，任何一筆規則或網路失敗則整批不寫入。
 const batch=fs.writeBatch(db);
 for(const [id,ms] of byGroup){batch.set(fs.doc(db,'filmGroups',id),{
 className:ms[0].cls,groupLabel:ms[0].group,
 members:ms.map(x=>({seatNo:x.seat,name:x.name||'',isLeader:x.leaderSeat===x.seat})),
 memberEmails:ms.map(x=>'python1151-'+x.cls+'-'+x.seat+'@student.course115.local'),
 leaderSeatNo:ms.find(x=>x.leaderSeat)?.leaderSeat||'',updatedAt:fs.serverTimestamp()
 },{merge:true});}
 for(const d of removedGroups)batch.update(d.ref,{members:[],memberEmails:[],leaderSeatNo:'',updatedAt:fs.serverTimestamp()});
 for(const d of missing)batch.delete(d.ref);
 for(const m of memberships)batch.set(fs.doc(db,'filmSeatMemberships',m.membershipId),{
 className:m.cls,seatNo:m.seat,name:m.name||'',isLeader:m.leaderSeat===m.seat,
 groupId:m.groupId,groupLabel:m.group,updatedAt:fs.serverTimestamp()});
 await batch.commit();
 say('✅ Firebase 寫入完成：'+memberships.length+' 人、'+byGroup.size+' 組。下方已重新讀取分組結果。');await view.onclick();
 }catch(e){say('匯入未完成：'+(e.code||e.message)+'（原子提交失敗不會留下半套異動，請確認權限及規則）')}finally{send.disabled=false;}};
})();
