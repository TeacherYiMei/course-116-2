// v17.86 教師 TXT 名單以班級+座號建立分組；不依賴舊 students 文件的唯一性。
(async()=>{'use strict';
const root=document.getElementById('filmGroupTeacher');if(!root)return;
const mk=(tag,parent,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;parent.append(e);return e};
const say=t=>{info.textContent=t};let db,auth,fs,profile=null,pending=[];
mk('h2',root,'🎬 微電影｜分組與個人任務管理（v17.86）');mk('p',root,'本區顯示分組資料；下方「畢旅微電影核心價值與影片企畫」是原本的個人星星評分，兩者不同。');mk('p',root,'可直接使用「904」換行「第一組：2、5、6 組長：2」的格式，不需要姓名；也相容原本的「班級,組別,座號,姓名」CSV／Tab。姓名可留空；分組以班級＋座號為準，不需學生先建立雲端紀錄，也不修改原本星星或個人資料。');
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
const results=mk('div',root);results.style.cssText='white-space:normal;max-height:680px;overflow:auto;padding:8px 0';
const viewInfo=mk('p',root,'⚠️ 尚未從 Firebase 讀取分組。請先登入教師帳號。');viewInfo.style.fontWeight='700';
view.onclick=async()=>{if(!profile){say('請先登入教師帳號');return;}results.replaceChildren();viewInfo.textContent='讀取 Firebase 小組資料中…';try{
 const classes=profile.role==='admin'?null:((profile.classes||[]).map(String));
 if(classes&& !classes.length){viewInfo.textContent='此教師帳號尚未設定授權班級';return;}
 const groupDocs=classes? (await Promise.all(classes.map(cls=>fs.getDocs(fs.query(fs.collection(db,'filmGroups'),fs.where('className','==',cls)))))).flatMap(x=>x.docs): (await fs.getDocs(fs.collection(db,'filmGroups'))).docs;
 const ordered=[...groupDocs].sort((a,b)=>String(a.data().className).localeCompare(String(b.data().className))||Number(a.data().groupLabel)-Number(b.data().groupLabel));
 let groupCount=0;for(const doc of ordered){const g=doc.data(),cls=String(g.className||'');groupCount++;{mk('h3',results,cls+'班 第'+g.groupLabel+'組：'+(g.members||[]).map(m=>m.seatNo+' '+(m.name||'')+(m.isLeader?'（組長）':'')).join('、'));
 const contributions=await fs.getDocs(fs.collection(db,'filmGroups',doc.id,'contributions'));
 const bySeat=new Map(contributions.docs.map(c=>{const d=c.data();return [String(Number(d.seatNo||0)),d]}));
 const table=mk('table',results);table.style.cssText='width:100%;border-collapse:collapse;margin:8px 0 18px;font-size:.94rem';
 const head=mk('tr',table);['座號','身分','職務','負責幕次','工作狀態'].forEach(x=>mk('th',head,x).style.cssText='padding:8px;border:1px solid #d3e4ea;background:#e5f4f8;text-align:left');
 for(const m of g.members||[]){const d=bySeat.get(String(Number(m.seatNo)));const tr=mk('tr',table);
 [String(m.seatNo).padStart(2,'0'),m.isLeader?'組長':'組員',d?.role||'尚未認領',d?.scene||'—',d?.status||'未開始'].forEach(x=>mk('td',tr,x).style.cssText='padding:7px;border:1px solid #d3e4ea');}
 }}
 viewInfo.textContent=groupCount?'✅ Firebase 已建立 '+groupCount+' 組，資料如下（若找不到預期班級，請確認匯入成功及教師帳號權限）。':'⚠️ Firebase 尚未找到分組資料，請先上傳 TXT，點「核對無誤，寫入小組名單」，看到成功訊息後再重新讀取。';
 }catch(e){viewInfo.textContent='❌ Firebase 查詢失敗：'+(e.code||e.message);say('查詢失敗：'+(e.code||e.message));}};
send.onclick=async()=>{if(!profile||!pending.length)return;send.disabled=true;try{
 const errors=[];
 for(const r of pending){if(profile.role!=='admin'&&!(Array.isArray(profile.classes)&&profile.classes.map(String).includes(r.cls))){errors.push(r.cls+' 班無授權');}}
 if(errors.length)throw Error(errors.join('；'));
 // 舊學生資料可能有重複 uid 或尚未同步。分組以正式班級+座號作唯一鍵，不阻止匯入。
 const memberships=pending.map(r=>({...r,groupId:r.cls+'_'+r.group,membershipId:r.cls+'_'+r.seat}));
 // 不讀取不存在的學生紀錄；直接按班級、座號更新對應分組。
 // 若重分組，原小組劇本與個人作品仍保留，不自動移轉。
 if(!confirm('確認匯入 '+memberships.length+' 人、'+new Set(memberships.map(x=>x.groupId)).size+' 組？只寫入小組名單，不影響原有學習資料。'))return;
 const byGroup=new Map();for(const m of memberships){if(!byGroup.has(m.groupId))byGroup.set(m.groupId,[]);byGroup.get(m.groupId).push(m);}
 // 不刪除舊組成員作品；對原 group metadata 更新每次教師名單。
 for(const [id,ms] of byGroup){const ref=fs.doc(db,'filmGroups',id);const data={className:ms[0].cls,groupLabel:ms[0].group,members:ms.map(x=>({seatNo:x.seat,name:x.name||'',isLeader:x.leaderSeat===x.seat})),memberEmails:ms.map(x=>'python1151-'+x.cls+'-'+x.seat+'@student.course115.local'),leaderSeatNo:ms.find(x=>x.leaderSeat)?.leaderSeat||'',updatedAt:fs.serverTimestamp()};
 await fs.setDoc(ref,data,{merge:true});}
 for(const m of memberships)await fs.setDoc(fs.doc(db,'filmSeatMemberships',m.membershipId),{className:m.cls,seatNo:m.seat,name:m.name||'',isLeader:m.leaderSeat===m.seat,groupId:m.groupId,groupLabel:m.group,updatedAt:fs.serverTimestamp()});
 say('✅ Firebase 寫入完成：'+memberships.length+' 人、'+byGroup.size+' 組。下方已重新讀取分組結果。');await view.onclick();
 }catch(e){say('匯入未完成：'+(e.code||e.message)+'（若網路途中中斷，可能有部分寫入，請重新核對）')}finally{send.disabled=false;}};
})();
