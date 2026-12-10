// v17.86 教師 TXT 名單以班級+座號建立分組；不依賴舊 students 文件的唯一性。
(async()=>{'use strict';
const root=document.getElementById('filmGroupTeacher');if(!root)return;
const mk=(tag,parent,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;parent.append(e);return e};
const say=t=>{info.textContent=t};let db,auth,fs,profile=null,pending=[];
mk('h2',root,'🎬 微電影｜分組與個人任務管理（v17.88）');mk('p',root,'本區顯示分組資料；下方「畢旅微電影核心價值與影片企畫」是原本的個人星星評分，兩者不同。');mk('p',root,'可直接使用「904」換行「第一組：2、5、6 組長：2」的格式，不需要姓名；也相容原本的「班級,組別,座號,姓名」CSV／Tab。姓名可留空；分組以班級＋座號為準，不需學生先建立雲端紀錄，也不修改原本星星或個人資料。');
const file=mk('input',root);file.type='file';file.accept='.txt,text/plain';file.style.margin='10px';
const preview=mk('pre',root,'尚未選擇檔案');preview.style.cssText='white-space:pre-wrap;max-height:230px;overflow:auto';
const info=mk('p',root,'請先登入教師帳號');const send=mk('button',root,'✅ 核對無誤，寫入小組名單');send.type='button';send.disabled=true;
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
 am.onAuthStateChanged(auth,async u=>{profile=null;send.disabled=true;if(!u){say('請先登入教師端');return;}try{const s=await f.getDoc(f.doc(db,'teachers',u.uid));if(s.exists()&&['teacher','admin'].includes(s.data().role)){profile=s.data();send.disabled=!pending.length;say('教師身分驗證成功；正在讀取分組…');setTimeout(()=>view.click(),0);}else say('此帳號無教師權限');}catch(e){say('教師權限驗證失敗：'+e.message)}});
}catch(e){say('Firebase 初始化失敗：'+e.message)}
// 教師可從同一畫面查看已匯入分組與學生個人進度。
const view=mk('button',root,'🔄 重新讀取已匯入分組與個人進度');view.type='button';view.style.margin='10px';
// 單獨修復 910-36 替代帳號，不需要覆蓋全班分組或學生進度。
const aliasButton=mk('button',root,'🔗 修正 910 班 36 號 → 30 號同組（保留組長權限）');
aliasButton.type='button';aliasButton.style.cssText='margin:8px;background:#276b72;color:white;padding:10px;border-radius:9px';
aliasButton.onclick=async()=>{
 if(!profile){say('請先登入教師帳號');return;}
 if(profile.role!=='admin'&&!(profile.classes||[]).map(String).includes('910')){say('目前教師帳號沒有 910 班權限');return;}
 aliasButton.disabled=true;
 try{
  const groupRef=fs.doc(db,'filmGroups','910_6');
  const snap=await fs.getDoc(groupRef);
  if(!snap.exists())throw Error('找不到 910 班第六組，請先核對正式分組');
  const g=snap.data();
  if(String(g.className)!=='910'||String(g.leaderSeatNo)!=='30'||!(g.members||[]).some(m=>String(m.seatNo)==='30'))throw Error('910 第六組資料與原名單不一致，已停止避免寫錯組');
  const target='python1151-910-36@student.course115.local';
  const emails=Array.isArray(g.memberEmails)?g.memberEmails.slice():[];
  if(!emails.includes(target))emails.push(target);
  if(!confirm('確認 910 班 36 號與 30 號為同一人？\n只將 36 號帳號加入第六組登入權限；組員名單仍為 17、20、30，組長維持 30，兩個帳號的學習資料不刪除。'))return;
  const b=fs.writeBatch(db);
  b.update(groupRef,{memberEmails:emails,updatedAt:fs.serverTimestamp()});
  b.set(fs.doc(db,'filmSeatMemberships','910_36'),{className:'910',seatNo:'36',name:'',groupId:'910_6',groupLabel:String(g.groupLabel),isLeader:true,aliasOfSeatNo:'30',updatedAt:fs.serverTimestamp()});
  await b.commit();
  const read=await fs.getDocFromServer(fs.doc(db,'filmSeatMemberships','910_36'));
  if(!read.exists()||read.data().groupId!=='910_6')throw Error('已寫入但尚未確認回讀，請重新查詢');
  say('✅ 910-36 已對應第六組，正式組員仍是 17、20、30。若 36 號無法操作組長功能，請核對新版 Firestore 組長替代帳號規則。');
 }catch(e){say('❌ 910-36 修正失敗：'+(e.code||e.message));}
 finally{aliasButton.disabled=false;}
};
const results=mk('div',root);results.style.cssText='white-space:normal;max-height:680px;overflow:auto;padding:8px 0';
const viewInfo=mk('p',root,'⚠️ 尚未從 Firebase 讀取分組。請先登入教師帳號。');viewInfo.style.fontWeight='700';
view.onclick=async()=>{if(!profile){say('請先登入教師帳號');return;}results.replaceChildren();viewInfo.textContent='讀取 Firebase 小組資料中…';try{
 const classes=profile.role==='admin'?null:((profile.classes||[]).map(String));
 if(classes&& !classes.length){viewInfo.textContent='此教師帳號尚未設定授權班級';return;}
 const groupDocs=classes? (await Promise.all(classes.map(cls=>fs.getDocs(fs.query(fs.collection(db,'filmGroups'),fs.where('className','==',cls)))))).flatMap(x=>x.docs): (await fs.getDocs(fs.collection(db,'filmGroups'))).docs;
 const ordered=[...groupDocs].sort((a,b)=>String(a.data().className).localeCompare(String(b.data().className))||Number(a.data().groupLabel)-Number(b.data().groupLabel));
 let groupCount=0;for(const doc of ordered){const g=doc.data(),cls=String(g.className||'');groupCount++;{mk('h3',results,cls+'班 第'+g.groupLabel+'組：'+(g.members||[]).map(m=>m.seatNo+' '+(m.name||'')+(m.isLeader?'（組長）':'')).join('、'));
 const sourceBox=mk('details',results);const sourceHead=mk('summary',sourceBox,'📖 查看小組討論原稿與分幕');
 const raw=mk('pre',sourceBox,g.sourceText||'尚未上傳討論原稿');raw.style.cssText='white-space:pre-wrap;max-height:220px;overflow:auto';
 (g.scenes||[]).forEach((sc,i)=>{const d=mk('details',sourceBox);mk('summary',d,'第'+(i+1)+'幕');mk('pre',d,sc.content||'').style.whiteSpace='pre-wrap';});
 const contributions=await fs.getDocs(fs.collection(db,'filmGroups',doc.id,'contributions'));
 const bySeat=new Map(contributions.docs.map(c=>{const d=c.data();return [String(Number(d.seatNo||0)),d]}));
 const table=mk('table',results);table.style.cssText='width:100%;border-collapse:collapse;margin:8px 0 18px;font-size:.94rem';
 const head=mk('tr',table);['座號','身分','個人任務與內容','進度','更新時間'].forEach(x=>mk('th',head,x).style.cssText='padding:8px;border:1px solid #d3e4ea;background:#e5f4f8;text-align:left');
 for(const m of g.members||[]){const d=bySeat.get(String(Number(m.seatNo)));const tr=mk('tr',table);
 [String(m.seatNo).padStart(2,'0'),m.isLeader?'組長':'組員',
 d ? (Array.isArray(d.tasks) ? d.tasks.map(t=>[t.scene,t.role,t.task,t.content].filter(Boolean).join('｜')).join('\n\n') : [d.scene,d.role,d.task,d.content].filter(Boolean).join('｜')) : '尚未認領',
 d?.status||'未開始',d?.updatedAt?.toDate?.()?.toLocaleString('zh-TW')||'—'].forEach(x=>mk('td',tr,x).style.cssText='padding:7px;border:1px solid #d3e4ea;white-space:pre-wrap');}
 }}
 viewInfo.textContent=groupCount?'✅ Firebase 已建立 '+groupCount+' 組，資料如下（若找不到預期班級，請確認匯入成功及教師帳號權限）。':'⚠️ Firebase 尚未找到分組資料，請先上傳 TXT，點「核對無誤，寫入小組名單」，看到成功訊息後再重新讀取。';
 }catch(e){viewInfo.textContent='❌ Firebase 查詢失敗：'+(e.code||e.message);say('查詢失敗：'+(e.code||e.message));}};
send.onclick=async()=>{if(!profile||!pending.length)return;send.disabled=true;try{
 const errors=[];
 for(const r of pending){if(profile.role!=='admin'&&!(Array.isArray(profile.classes)&&profile.classes.map(String).includes(r.cls))){errors.push(r.cls+' 班無授權');}}
 if(errors.length)throw Error(errors.join('；'));
 // 以班級為單位完整替換名單：一次原子提交，並撤銷移出小組的舊權限。
 const classesInFile=[...new Set(pending.map(r=>r.cls))];
 const memberships=pending.map(r=>({...r,groupId:r.cls+'_'+r.group,membershipId:r.cls+'_'+r.seat}));
 // 910 班 36 號是 30 號的替代登入；維持第六組只有 17、20、30 三位學生。
 // 額外寫一筆登入身分對應，並不新增正式組員或更改原本 30 號進度。
 const aliasTarget=memberships.find(r=>r.cls==='910'&&r.seat==='30');
 if(aliasTarget){
   if(memberships.some(r=>r.cls==='910'&&r.seat==='36'))throw Error('名單不應重複列出 910-36；請只保留 30 號，系統會自動對應替代登入。');
   memberships.push({...aliasTarget,seat:'36',membershipId:'910_36',name:'',isAlias:true,aliasOfSeatNo:'30'});
 }

 const byGroup=new Map();for(const m of memberships.filter(m=>!m.isAlias)){if(!byGroup.has(m.groupId))byGroup.set(m.groupId,[]);byGroup.get(m.groupId).push(m);}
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
 memberEmails:[...ms.map(x=>'python1151-'+x.cls+'-'+x.seat+'@student.course115.local'),...(id==='910_'+(aliasTarget?.group||'')?['python1151-910-36@student.course115.local']:[])],
 leaderSeatNo:ms.find(x=>x.leaderSeat)?.leaderSeat||'',updatedAt:fs.serverTimestamp()
 },{merge:true});}
 for(const d of removedGroups)batch.update(d.ref,{members:[],memberEmails:[],leaderSeatNo:'',updatedAt:fs.serverTimestamp()});
 for(const d of missing)batch.delete(d.ref);
 for(const m of memberships)batch.set(fs.doc(db,'filmSeatMemberships',m.membershipId),{
 className:m.cls,seatNo:m.seat,name:m.name||'',isLeader:m.isAlias||m.leaderSeat===m.seat,
 groupId:m.groupId,groupLabel:m.group,...(m.isAlias?{aliasOfSeatNo:'30'}:{}),updatedAt:fs.serverTimestamp()});
 await batch.commit();
 say('✅ Firebase 寫入完成：'+memberships.length+' 人、'+byGroup.size+' 組。下方已重新讀取分組結果。');await view.onclick();
 }catch(e){say('匯入未完成：'+(e.code||e.message)+'（原子提交失敗不會留下半套異動，請確認權限及規則）')}finally{send.disabled=false;}};
})();
