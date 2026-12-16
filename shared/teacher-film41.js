const $=id=>document.getElementById(id),cls=$('classFilter'),pick=$('pick40'),run=$('run40'),stop=$('stop40'),csv=$('csv40'),list=$('list40'),status=$('status40')
const el=(parent,tag,text='',c='')=>{const e=document.createElement(tag);e.textContent=text;e.className=c;parent.append(e);return e}
const btn=(p,t,f,c='')=>{const b=el(p,'button',t,c);b.type='button';b.onclick=f;return b}
const details=(p,t)=>{const d=el(p,'details');el(d,'summary',t);return d}
function download(n,t){const a=el(document.body,'a');a.download=n;a.href=URL.createObjectURL(new Blob(['\ufeff',t],{type:'text/plain;charset=utf-8'}));a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
let gen=0,rows=[],halt=false,auth,fs,db,call,busy=false
function lock(v){$("trial").disabled=v;busy=v;run.disabled=pick.disabled=v;stop.disabled=!v;csv.disabled=v||!rows.length}
function reset(){gen++;halt=true;rows=[];list.replaceChildren();lock(false);status.textContent=cls.value?'已選 '+cls.value+' 班':'請先選擇一個班級'}
cls.addEventListener('change',reset);pick.onchange=reset;stop.onclick=()=>{halt=true;stop.disabled=true;status.textContent='本組完成後停止'}
const label=r=>r.cls+' 班 第 '+r.group+' 組'
const ok=r=>r.gen===gen&&r.cls===cls.value&&auth.currentUser?.uid===r.uid
const error=e=>e.code?.endsWith('permission-denied')?'請確認此班授權':e.code?.endsWith('failed-precondition')?e.message:'服務連線失敗，請確認教師 AI 服務已部署後再試'
const cache=new Map()
const judges=['時間不足','地點不符','演出不可行','不雅用語']
function gate(r){
 const needed=[...document.querySelectorAll('#needs input')].map(x=>x.checked),miss=[],tips=[],check=[]
 for(const a of r.review.acts){
 const n='第'+a.number+'幕 '
 if(!a.exists){miss.push(n+'缺稿');continue}
 if(a.language==='待確認'||a.place==='未明'||a.flag)check.push(n+(a.flag?'情節需複核':'請核對場地或用語'))
 ;[a.seconds<90,a.place!=='未明'&&!a.parts[1],!a.possible,a.language==='有不雅用語'].forEach((v,i)=>{if(v)(needed[i]?miss:tips).push(n+judges[i])})
 }
 return {miss,tips,check,status:check.length?'待教師確認':miss.length?'需修改':'通過'}
}
function updateGate(r){
 if(!r.review)return
 const a=gate(r);r.badge.textContent=a.status;r.badge.className=a.status==='通過'?'':'warn'
 r.notes.textContent=[['必要修改',a.miss],['請複核',a.check],['改善建議',a.tips]].filter(t=>t[1].length).map(t=>t[0]+'　'+t[1].join('、')).join(' ｜ ')
}
$('needs').onchange=()=>{rows.forEach(updateGate);if(!busy&&rows.length)summary()}
const invoke=(r,mode,answers=[])=>call({mode,id:r.id,cls:r.cls,pick:mode==='review'?r.pick:r.source,answers,version:r.version||'',known:mode==='review'?cache.get(r.id)?.version||'':''}).then(v=>v.data)
function revise(r,parent){
 const form=el(parent,'form');el(form,'h3','改稿前，請回答三題')
 const q=(t,ph)=>{const a=el(el(form,'label',t),'textarea');a.placeholder=ph;a.required=true;a.maxLength=500;return a}
 const first=q('1. 哪個核心價值、角色或情節一定要保留？','例如保留兩人因分工爭執、最後互相理解的轉折。')
 const loc=el(form,'fieldset');el(loc,'legend','2. 這組實際能在哪些地方拍攝？')
 const choices=['校門口','中廊','草地'].map(t=>{const l=el(loc,'label');l.style.display='inline-block';const x=el(l,'input');x.type='checkbox';x.value=t;x.checked=true;l.append(t+'　');return x})
 const last=q('3. 演員人數、可用道具和希望的語氣是什麼？','例如 4 人、書包和紙筆，輕鬆自然，不增加臨時演員。')
 const go=el(form,'button','產生三幕建議稿','primary');go.type='submit'
 const info=el(form,'p'),out=el(parent,'div')
 form.onsubmit=async e=>{e.preventDefault();const a=[first.value.trim(),choices.filter(x=>x.checked).map(x=>x.value).join('、'),last.value.trim()]
 if(a.some(x=>!x)){info.textContent='請答完三題，並勾選至少一個場地。';return}
 if(!ok(r))return;go.disabled=true;info.textContent='正在改寫…'
 try{const {draft:d}=await invoke(r,'rewrite',a);if(!ok(r))return;if(!d)throw Error()
 const text=[d.title,...d.acts.map(x=>'第 '+x.number+' 幕｜'+x.location+'\n'+x.script+'\n修改說明：'+x.change)].join('\n\n')
 const block=el(out,'section');out.prepend(block);el(block,'h3','教師建議稿 · '+d.title);el(block,'pre',text);btn(block,'只印新劇本',()=>window.FilmPaper41.single(label(r)+' · '+d.title,d.acts.map(x=>'第 '+x.number+' 幕｜'+x.location+'\n'+x.script).join('\n')));btn(block,'下載建議稿 TXT' ,()=>download(label(r)+'_建議稿_'+Date.now()+'.txt',text));info.textContent='建議稿已產生，請排演確認時間與現場條件。'
 }catch(e){info.textContent=error(e)}finally{go.disabled=false}}
}
function draw(r){
 const p=r.node;p.replaceChildren();const head=el(p,'div','','tools');el(head,'h3',label(r))
 if(!r.review){el(head,'span',r.state,'warn');if(r.retry)btn(head,'重試本組',async()=>{if(busy||!ok(r))return;lock(true);stop.disabled=true;await review(r);if(ok(r)){lock(false);summary()}});return}
 const v=r.review;el(head,'strong',v.total===null?'缺幕，暫不計總分':v.total+' / 100');el(head,'span',r.source+(r.reused?' · 沿用評分':''));r.badge=el(head,'strong');r.notes=el(p,'p');updateGate(r)
 const d=details(p,v.acts.map(x=>!x.exists?'第'+x.number+'幕待補':'第'+x.number+'幕 '+x.seconds+' 秒'+(x.seconds<90?'（不足）':'')).join('　')+'　查看評語')
 const alerts=v.acts.filter(x=>x.exists&&(x.parts[1]===0||!x.possible||x.language!=='未發現')).map(x=>'第'+x.number+'幕 '+[x.parts[1]===0?'地點待改':'',!x.possible?'執行有困難':'',x.language!=='未發現'?x.language:''].filter(Boolean).join('、'))
 if(alerts.length)el(head,'span',alerts.join('；'),'warn')
 el(d,'p','故事 '+v.story+'/10　'+v.storyWhy)
 const acts=el(d,'div','','acts')
 for(const x of v.acts){const a=el(acts,'section');el(a,'strong','第 '+x.number+' 幕　'+(x.exists?x.points+'/30':'待補稿'))
 if(!x.exists){el(a,'p',x.tip);continue}
 const n=x.seconds-90
 for(const t of ['時間 '+x.parts[0]+'/10　'+x.seconds+' 秒（'+(n===0?'剛好':n>0?'多 '+n+' 秒':'差 '+(-n)+' 秒')+'）','台詞約 '+x.chars+' 字，動作 '+x.action+' 秒，停頓轉場 '+x.pause+' 秒。'+x.evidence,'地點 '+x.parts[1]+'/5　'+x.location+'（'+x.place+'）','執行 '+x.parts[2]+'/10　'+(x.possible?'可行':'需修改')+'。'+x.why,'用語 '+x.parts[3]+'/5　'+x.language+'。'+x.languageNote,'修改建議　'+x.tip])el(a,'p',t)}
 btn(head,'只印劇本',()=>window.FilmPaper41.single(label(r),r.raw));el(details(p,'查看評閱原稿'),'pre',r.raw)
 const edit=details(p,'AI 協助改稿 · 回答三題');revise(r,edit)
}
async function review(r){
 r.state='評閱中…';r.retry=false;draw(r)
 try{let d=await invoke(r,'review');if(!ok(r))return;if(d.unchanged)d={...cache.get(r.id),reused:true};else if(d.review)cache.set(r.id,d);Object.assign(r,d);r.state=d.empty?'待補稿':d.review.total===null?'缺幕':'已評分'}
 catch(e){r.retry=true;r.state=error(e)}
 if(ok(r))draw(r)
}
function summary(){status.textContent='通過 '+rows.filter(r=>r.review&&gate(r).status==='通過').length+' 組，待教師確認 '+rows.filter(r=>r.review&&gate(r).status==='待教師確認').length+' 組。共 '+rows.length+' 組，已評分 '+rows.filter(r=>r.review?.total!=null).length+' 組，缺幕或待補稿 '+rows.filter(r=>r.empty||r.review?.total===null).length+' 組，失敗 '+rows.filter(r=>r.retry).length+' 組，未處理 '+rows.filter(r=>r.state==='等待評分').length+' 組。'}
run.onclick=()=>start('')
$('trial').onclick=()=>{const n=$('trialN').value;if(!/^[1-9]\d?$/.test(n)){status.textContent='請輸入組別';return}start(n)}
async function start(n){
 const c=cls.value,uid=auth?.currentUser?.uid;if(!/^\d{3}$/.test(c)||!uid){status.textContent='請先登入並選擇一個班級';return}
 if(rows.length&&!confirm('重新評閱會清除本頁上次結果與建議稿，已下載需要的資料嗎？'))return
 reset();halt=false;lock(true);const token=gen;status.textContent='讀取小組中…'
 try{const snap=await fs.getDocsFromServer(fs.query(fs.collection(db,'filmGroups'),fs.where('className','==',c)))
 if(gen!==token||c!==cls.value||uid!==auth.currentUser?.uid)return
 for(const doc of snap.docs.filter(d=>d.data().members?.length&&(!n||Number(d.data().groupLabel)===Number(n))).sort((a,b)=>String(a.data().groupLabel).localeCompare(String(b.data().groupLabel),'zh',{numeric:true}))){
 const r={node:el(list,'article'),id:doc.id,group:doc.data().groupLabel,cls:c,gen:token,uid,pick:pick.value,state:'等待評分'};rows.push(r);draw(r)}
 for(const [i,r] of rows.entries()){if(halt||!ok(r))break;status.textContent='評閱中 '+(i+1)+' / '+rows.length+'　'+label(r);await review(r)}
 if(gen===token)summary()
 }catch(e){if(gen===token)status.textContent=error(e)}finally{if(gen===token)lock(false)}
}
csv.onclick=()=>{
 const table=[['班級','組別','來源','狀態','判定','必要修改','教師複核','改善建議','總分','故事','故事說明','幕','預估秒數','距90秒差值','時間分','時間依據','地點','地點分','可執行','執行分','原因','不雅用語檢查','用語分','用語建議','修改建議']]
 for(const r of rows)for(const x of r.review?.acts||[{}])table.push([r.cls,r.group,r.source,r.state,...(r.review?[gate(r).status,...['miss','check','tips'].map(k=>gate(r)[k].join('、'))]:['','','','']),r.review?.total,r.review?.story,r.review?.storyWhy,x.number,x.seconds,x.exists?x.seconds-90:'',x.parts?.[0],x.evidence,x.location,x.parts?.[1],x.exists?(x.possible?'可行':'需修改'):'',x.parts?.[2],x.why,x.language,x.parts?.[3],x.languageNote,x.tip])
 download(cls.value+'_微電影評閱.csv',table.map(row=>row.map(v=>'"'+String(v??'').replace(/^\s*[=+@-]/,m=>typeof v==='string'?"'"+m:m).replaceAll('"','""')+'"').join(',')).join('\r\n'))
}
async function init(){
 const base='https://www.gstatic.com/firebasejs/12.19.0/'
 const [app,au,f,fn]=await Promise.all(['app','auth','firestore','functions'].map(k=>import(base+'firebase-'+k+'.js')))
 const a=app.getApps().length?app.getApp():app.initializeApp(window.COURSE115_FIREBASE_CONFIG)
 auth=au.getAuth(a);fs=f;db=f.getFirestore(a);call=fn.httpsCallable(fn.getFunctions(a,'asia-east1'),'teacherFilm40',{timeout:250000});au.onAuthStateChanged(auth,()=>{cache.clear();reset()})
}
init().catch(()=>{status.textContent='評閱工具暫時無法載入，請稍後再試。'})
