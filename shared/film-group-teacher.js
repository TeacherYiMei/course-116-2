// v17.80 教師 TXT 分組名單匯入：只新增分組資料，不修改 students 或星星。
(async()=>{'use strict';
const root=document.getElementById('filmGroupTeacher');if(!root)return;
const mk=(tag,parent,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;parent.append(e);return e};
const say=t=>{info.textContent=t};let db,auth,fs,profile=null,pending=[];
mk('h2',root,'🎬 微電影｜TXT 小組名單匯入');mk('p',root,'格式：班級,組別,座號,姓名（也接受 Tab 分隔）；預覽後才匯入，不會更改舊星星與學生紀錄。');
const file=mk('input',root);file.type='file';file.accept='.txt,text/plain';file.style.margin='10px';
const preview=mk('pre',root,'尚未選擇檔案');preview.style.cssText='white-space:pre-wrap;max-height:230px;overflow:auto';
const info=mk('p',root,'請先登入教師帳號');const send=mk('button',root,'✅ 核對無誤，寫入小組名單');send.type='button';send.disabled=true;
const normalize=s=>String(s||'').trim();
function parse(txt){const rows=[];for(const [i,line] of txt.replace(/^\uFEFF/,'').split(/\r?\n/).entries()){
  if(!line.trim())continue;const a=line.split(/[\t,，]/).map(normalize);
  if(i===0&&/班級/.test(a[0]))continue;
  if(a.length!==4||!/^\d{3}$/.test(a[0])||!/^[A-Za-z0-9_-]{1,30}$/.test(a[1])||!/^\d{1,2}$/.test(a[2])||!a[3])throw Error('第 '+(i+1)+' 行格式錯誤。請使用：班級,組別,座號,姓名');
  rows.push({cls:a[0],group:a[1],seat:String(Number(a[2])).padStart(2,'0'),name:a[3]});}
 if(!rows.length)throw Error('沒有可匯入的名單');const keys=new Set();for(const r of rows){const k=r.cls+'_'+r.seat;if(keys.has(k))throw Error('名單重複：'+k);keys.add(k);}return rows;}
file.onchange=async()=>{send.disabled=true;pending=[];try{if(!file.files?.[0])return;if(file.files[0].size>1000000)throw Error('TXT 超過 1MB');pending=parse(await file.files[0].text());
 preview.textContent=pending.map(r=>`${r.cls}班 第${r.group}組 ${r.seat}號 ${r.name}`).join('\n');send.disabled=!profile;say('已解析 '+pending.length+' 人；匯入前將再次核對學生帳號及授權班級。');}catch(e){preview.textContent='格式錯誤';say(e.message)}};
try{const cfg=window.COURSE115_FIREBASE_CONFIG;const [app,am,f]=await Promise.all([import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js')]);
 const a=app.getApps().length?app.getApp():app.initializeApp(cfg);auth=am.getAuth(a);db=f.getFirestore(a);fs=f;
 am.onAuthStateChanged(auth,async u=>{profile=null;send.disabled=true;if(!u){say('請先登入教師端');return;}try{const s=await f.getDoc(f.doc(db,'teachers',u.uid));if(s.exists()&&['teacher','admin'].includes(s.data().role)){profile=s.data();send.disabled=!pending.length;say('教師登入成功，請匯入 TXT');}else say('此帳號無教師權限');}catch(e){say('教師權限驗證失敗：'+e.message)}});
}catch(e){say('Firebase 初始化失敗：'+e.message)}
// 教師可從同一畫面查看已匯入分組與學生個人進度。
const view=mk('button',root,'🔎 查看已建立小組與個人進度');view.type='button';view.style.margin='10px';
const results=mk('div',root);results.style.cssText='white-space:pre-wrap;max-height:450px;overflow:auto';
view.onclick=async()=>{if(!profile){say('請先登入教師帳號');return;}results.replaceChildren();try{
 const classes=profile.role==='admin'?[...new Set(pending.map(x=>x.cls))]:profile.classes.map(String);
 if(!classes.length){say('請先匯入名單，或選擇授權班級');return;}
 for(const cls of classes){const snap=await fs.getDocs(fs.query(fs.collection(db,'filmGroups'),fs.where('className','==',cls)));
 for(const doc of snap.docs){const g=doc.data();mk('h3',results,cls+'班 第'+g.groupLabel+'組：'+(g.members||[]).map(m=>m.seatNo+' '+m.name).join('、'));
 const contributions=await fs.getDocs(fs.collection(db,'filmGroups',doc.id,'contributions'));
 const done=new Map(contributions.docs.map(c=>[c.id,c.data()]));
 for(const m of g.members||[]){const d=done.get(m.uid);mk('p',results,(m.seatNo+' '+m.name)+'｜'+(d?.role||'尚未認領')+'｜'+(d?.scene||'未選幕次')+'｜'+(d?.status||'未開始')+'｜'+(d?.task||''));}
 }}if(!results.childNodes.length)say('目前查無已建立的小組。');
 }catch(e){say('查詢失敗：'+(e.code||e.message));}};
send.onclick=async()=>{if(!profile||!pending.length)return;send.disabled=true;try{
 const groups=new Map();const memberships=[];const errors=[];
 for(const r of pending){if(profile.role!=='admin'&&!(Array.isArray(profile.classes)&&profile.classes.map(String).includes(r.cls))){errors.push(r.cls+' 班無授權');continue;}
 // 同班學生使用全班查詢再核對座號與姓名，以兼容歷史座號格式。
 if(!groups.has(r.cls))groups.set(r.cls,new Map());
 }
 if(errors.length)throw Error(errors.join('；'));
 for(const cls of groups.keys()){const s=await fs.getDocs(fs.query(fs.collection(db,'students'),fs.where('className','==',cls)));
 const map=groups.get(cls);for(const d of s.docs){const x=d.data();const key=String(Number(x.seatNo));if(!map.has(key))map.set(key,[]);map.get(key).push({uid:d.id,...x});}}
 for(const r of pending){const matches=(groups.get(r.cls)?.get(String(Number(r.seat)))||[]).filter(x=>normalize(x.name)===r.name);
 if(matches.length!==1){errors.push(`${r.cls}-${r.seat} ${r.name}：${matches.length?'找到多筆歷史帳號':'找不到完全相符帳號'}`);continue;}
 const uid=matches[0].uid;memberships.push({...r,uid,groupId:r.cls+'_'+r.group});}
 if(errors.length)throw Error('未寫入任何資料，請先處理：\n'+errors.join('\n'));
 const existing=await Promise.all(memberships.map(m=>fs.getDoc(fs.doc(db,'filmMemberships',m.uid))));
 const moves=memberships.filter((m,i)=>existing[i].exists()&&existing[i].data().groupId!==m.groupId);
 if(moves.length&&!confirm('有 '+moves.length+' 人原本在其他組；重新分組不會刪除舊小組劇本。確定繼續？'))return;
 if(!confirm('確認匯入 '+memberships.length+' 人、'+new Set(memberships.map(x=>x.groupId)).size+' 組？只寫入小組名單，不影響原有學習資料。'))return;
 const byGroup=new Map();for(const m of memberships){if(!byGroup.has(m.groupId))byGroup.set(m.groupId,[]);byGroup.get(m.groupId).push(m);}
 // 不刪除舊組成員作品；對原 group metadata 更新每次教師名單。
 for(const [id,ms] of byGroup){const ref=fs.doc(db,'filmGroups',id);const old=await fs.getDoc(ref);const data={className:ms[0].cls,groupLabel:ms[0].group,members:ms.map(x=>({uid:x.uid,seatNo:x.seat,name:x.name})),updatedAt:fs.serverTimestamp()};
 if(old.exists())await fs.updateDoc(ref,data);else await fs.setDoc(ref,{...data,sourceText:'',scenes:[]});}
 for(const m of memberships)await fs.setDoc(fs.doc(db,'filmMemberships',m.uid),{className:m.cls,seatNo:m.seat,name:m.name,groupId:m.groupId,groupLabel:m.group,uid:m.uid,updatedAt:fs.serverTimestamp()});
 say('✅ 匯入完成：'+memberships.length+' 人、'+byGroup.size+' 組。請學生重新登入微電影頁面確認。');
 }catch(e){say('匯入未完成：'+(e.code||e.message)+'（若網路途中中斷，可能有部分寫入，請重新核對）')}finally{send.disabled=false;}};
})();
