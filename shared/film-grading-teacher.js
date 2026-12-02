import {initializeApp,getApps,getApp} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,signOut} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import {getFirestore,doc,getDoc,collection,query,where,getDocs,setDoc,serverTimestamp} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
const $=id=>document.getElementById(id),cfg=window.COURSE115_FIREBASE_CONFIG;
const criteria=['組員名單完整性','角色與拍攝分工明確性','任務具體且可執行','合作與工作時程安排'];
const levels=[['優秀',25],['良好',20],['符合',15],['待加強',10],['需補交',5]];
const app=getApps().length?getApp():initializeApp(cfg),auth=getAuth(app),db=getFirestore(app);
let teacher=null,rows=[],grades=new Map(),selected=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalSeat=s=>String(parseInt(String(s),10)||'');
const ownClasses=()=>teacher?.role==='admin'?null:Array.isArray(teacher?.classes)?teacher.classes.map(String):[];
function teamOf(row){
 const src=row.courseProgress?.['11601']?.modules?.filmPrep?.levels||{};
 const direct=src.FP_TEAM?.extra?.filmTeam||{};
 const compiled=src.FP_PLAN?.extra?.compiledPlan||{};
 return {members:direct.teamMembers||compiled.teamMembers||findText(compiled.storyText,'組員名單'),roles:direct.roles||compiled.roles||findText(compiled.storyText,'拍攝分工'),title:direct.title||compiled.title||'',type:direct.projectType||compiled.projectType||'',tasks:direct.crewTasks?.length?direct.crewTasks:compiled.crewTasks||[],updatedAt:src.FP_TEAM?.updatedAt||compiled.updatedAt};
}
function findText(story,label){const line=String(story||'').split('\n').find(s=>s.startsWith(label+'：'));return line?line.slice(label.length+1):''}
const score=g=>g?g.criteria?.reduce((sum,x)=>sum+Number(x||0),0):null;
function setStatus(id,msg){$(id).textContent=msg}
function refreshTable(){
 const body=$('students');body.replaceChildren();
 for(const r of rows){const team=teamOf(r),g=grades.get(r.id);const tr=document.createElement('tr');
  for(const value of [normalSeat(r.seatNo),r.name,team.title||'尚未命名',team.members||team.roles?'已提交':'尚未提交',g?String(g.score)+' 分':'未評分']){const td=document.createElement('td');td.textContent=value;tr.append(td)}
  const td=document.createElement('td'),button=document.createElement('button');button.textContent='查看／評分';button.onclick=()=>selectStudent(r);td.append(button);tr.append(td);body.append(tr);
 }
}
async function load(){
 const cl=$('classes').value;if(!cl){rows=[];refreshTable();return}
 setStatus('loadStatus','讀取班級企畫與評分中…');
 try{const snaps=await Promise.all([getDocs(query(collection(db,'students'),where('className','==',cl))),getDocs(query(collection(db,'filmPlanGrades'),where('className','==',cl)))]);
  rows=snaps[0].docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>Number(a.seatNo)-Number(b.seatNo));
  grades=new Map(snaps[1].docs.map(d=>[d.id,d.data()]));refreshTable();
  setStatus('loadStatus',`已讀取 ${rows.length} 位學生，${grades.size} 筆評分。`);
  if(selected){const r=rows.find(x=>x.id===selected.id);if(r)selectStudent(r)}
 }catch(err){setStatus('loadStatus','讀取失敗：'+(err.code||err.message))}
}
function rubricTotal(){const vals=criteria.map((_,i)=>Number($('criterion'+i).value)||0);$('total').textContent=vals.every(Boolean)?vals.reduce((a,b)=>a+b,0):'—'}
function selectStudent(r){selected=r;const team=teamOf(r),g=grades.get(r.id);$('gradeCard').classList.remove('hidden');
 $('selectedTitle').textContent=`${r.className} 班 ${normalSeat(r.seatNo)} 號 ${r.name||''}｜${team.title||'微電影企畫'}`;
 $('members').textContent=team.members||'尚未同步組員名單';$('roles').textContent=team.roles||'尚未同步工作分工';
 $('tasks').textContent=team.tasks.map(t=>[t.member,t.role,t.task,t.due,t.done?'已完成':'進行中'].filter(Boolean).join('｜')).join('\n')||'尚未同步幕後工作明細';
 const host=$('rubric');host.replaceChildren();criteria.forEach((name,i)=>{const label=document.createElement('label'),sel=document.createElement('select');sel.id='criterion'+i;sel.append(new Option('請評分',''));levels.forEach(([n,v])=>sel.append(new Option(`${n}｜${v} 分`,String(v))));sel.value=g?.criteria?.[i]||'';sel.onchange=rubricTotal;label.append(name,sel);host.append(label)});
 $('feedback').value=g?.feedback||'';$('groupApply').checked=false;rubricTotal();showTargets();setStatus('saveStatus','');$('gradeCard').scrollIntoView({behavior:'smooth',block:'start'});
}
function groupTargets(){const team=teamOf(selected);const members=String(team.members||'').split(/[\n、，,；;]/).map(s=>s.trim()).filter(Boolean);
 const candidates=[];
 for(const line of members){const m=line.match(/(?:^|\s)(\d{1,2})\s*(?:號|[.、．:]|\s)\s*(.+)/);if(!m)continue;const seat=normalSeat(m[1]),name=m[2].trim();const match=rows.filter(r=>normalSeat(r.seatNo)===seat&&String(r.name||'').trim()===name&&String(r.className)===String(selected.className));if(match.length===1&&!candidates.some(x=>x.id===match[0].id))candidates.push(match[0]);}
 if(!candidates.some(x=>x.id===selected.id))candidates.unshift(selected);
 return candidates;
}
function showTargets(){const team=groupTargets();$('groupTargets').textContent='同組可對應的學生：'+team.map(x=>`${normalSeat(x.seatNo)} ${x.name}`).join('、')+'。未能精確比對者不會自動評分。'}
async function saveGrade(){if(!selected)return;const vals=criteria.map((_,i)=>Number($('criterion'+i).value));if(vals.some(x=>!levels.some(([,v])=>v===x))){setStatus('saveStatus','請完成四項五等第評分。');return}
 const targets=$('groupApply').checked?groupTargets():[selected];if(targets.length>1&&!confirm(`要將相同評分套用到 ${targets.map(x=>x.seatNo+' '+x.name).join('、')} 嗎？`))return;
 $('saveGrade').disabled=true;setStatus('saveStatus','評分儲存中…');
 let n=0;
 try{for(const r of targets){const data={studentUid:r.id,className:String(r.className),criteria:vals,score:vals.reduce((a,b)=>a+b,0),feedback:$('feedback').value.slice(0,1000),gradedBy:auth.currentUser.uid,gradedAt:serverTimestamp()};
  await setDoc(doc(db,'filmPlanGrades',r.id),data);grades.set(r.id,{...data,gradedAt:new Date()});n++}
  refreshTable();setStatus('saveStatus',`已安全儲存 ${n} 位學生的教師評分。`);
 }catch(e){setStatus('saveStatus',`已儲存 ${n} 位；其餘失敗：${e.code||e.message}。請確認已發布附帶的 Firestore 規則。`)}finally{$('saveGrade').disabled=false}
}
function exportExcel(){if(!rows.length)return;const out=rows.map(r=>{const t=teamOf(r),g=grades.get(r.id);return {'班級':r.className,'座號':r.seatNo,'姓名':r.name,'片名':t.title,'主要主題':t.type,'組員名單':t.members,'拍攝分工':t.roles,'幕後任務':t.tasks.map(x=>`${x.member}：${x.task}`).join('；'),...Object.fromEntries(criteria.map((c,i)=>[c,g?.criteria?.[i]||''])),'總分':g?.score??'','教師回饋':g?.feedback||''}});
 const headers=Object.keys(out[0]),csv='\ufeff'+[headers.join(','),...out.map(row=>headers.map(k=>'"'+String(row[k]??'').replaceAll('"','""')+'"').join(','))].join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download=$('classes').value+'_微電影企畫五等第評分.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('login').onclick=async()=>{try{await signInWithEmailAndPassword(auth,$('email').value.trim(),$('password').value)}catch(e){setStatus('loginStatus','登入失敗：'+(e.code||e.message))}};
$('classes').onchange=load;$('refresh').onclick=load;$('saveGrade').onclick=saveGrade;$('export').onclick=exportExcel;$('logout').onclick=()=>signOut(auth);
onAuthStateChanged(auth,async user=>{if(!user){teacher=null;$('signin').classList.remove('hidden');$('workspace').classList.add('hidden');return}
 try{const snap=await getDoc(doc(db,'teachers',user.uid)),p=snap.data();if(!snap.exists()||!['teacher','admin'].includes(p.role)){setStatus('loginStatus','帳號未獲授權使用教師評分。');return}teacher=p;$('signin').classList.add('hidden');$('workspace').classList.remove('hidden');$('teacherName').textContent=(p.displayName||'教師')+'｜'+(p.role==='admin'?'管理者':'授權班級');
 const classes=p.role==='admin'?Array.from({length:0}):ownClasses();
 if(p.role==='admin'){const all=await getDocs(collection(db,'students'));classes.push(...new Set(all.docs.map(x=>String(x.data().className||'')).filter(Boolean)))}
 $('classes').replaceChildren(new Option('選擇班級',''));classes.sort().forEach(c=>$('classes').append(new Option(c,c)));
 }catch(e){setStatus('loginStatus','教師權限讀取失敗：'+(e.code||e.message))}
});
