from pathlib import Path
import sys, shutil, subprocess
root=Path(sys.argv[1] if len(sys.argv)>1 else '.')
p=root/'shared/film-script-evaluation.js'
s=p.read_text(encoding='utf-8')
marker='/* role-export-v1 */'
if marker in s: sys.exit('Already patched')
def insert(anchor,new):
 global s
 if s.count(anchor)!=1: sys.exit('Version mismatch: '+anchor[:100])
 s=s.replace(anchor,new+anchor,1)
helper=r'''/* role-export-v1 */
function roleExport(parent, load, label){
 const panel=make('details',parent);make('summary',panel,'🎭 '+label+'｜完整／角色劇本');
 const status=notice(panel,'請先讀取已儲存的劇本。');
 const select=make('select',panel);let data=null,roles=[];
 const clean=x=>String(x||'').replace(/[\\/:*?"<>|]/g,'_');
 function build(){
  const result=new Map();let scene='未標明場景',cue='', previous='';
  for(const line of data.text.replace(/\r/g,'').split('\n')){
   if(/^\s*場景\s*[123一二三](?:\s|[：:]|$)/.test(line)){scene=line.trim();cue='';previous='';continue;}
   const m=line.match(/^\s*([^：:\n]{1,30})[：:]\s*(.+)$/);
   if(!m){if(line.trim())cue+=(cue?'\n':'')+line;continue;}
   const name=m[1].trim();if(/^(班級|組長|組員|導演|拍攝者|演員|預估時間|預估秒數|時間|劇本|台詞|地點|場景|動作|鏡頭|旁白提示|主題|片名|接話提示|音效|備註)/.test(name)){cue+=(cue?'\n':'')+line;continue;}
   if(!result.has(name))result.set(name,[]);
   result.get(name).push({scene,cue,previous,line:line.trim()});previous=line.trim();cue='';
  }
  return result;
 }
 async function refresh(){try{data=await load();if(!data?.text?.trim())throw Error('尚無已儲存劇本');roles=build();select.replaceChildren();for(const name of roles.keys()){const o=make('option',select,name);o.value=name;}status.textContent='已讀取 '+data.label+'；辨識到 '+roles.size+' 個台詞標籤。請核對角色名稱。未辨識的內容仍保留於完整劇本。';}catch(e){data=null;roles=new Map();select.replaceChildren();status.textContent='無法讀取：'+(e.code||e.message);}}
 function roleText(name){return ['角色劇本：'+name,'來源：'+data.label,'依原稿順序擷取；未辨識動作請對照完整劇本。',...roles.get(name).flatMap(x=>['',x.scene,x.previous?'接話提示：'+x.previous:'',x.cue?'前段原稿：'+x.cue:'',x.line])].join('\n');}
 function withData(fn){if(!data){status.textContent='請先讀取劇本。';return;}fn();}
 button(panel,'🔄 讀取最新存檔',refresh);
 button(panel,'📥 完整劇本 TXT',()=>withData(()=>download(clean(data.label)+'_完整劇本.txt',data.text)));
 button(panel,'📥 個人角色 TXT',()=>withData(()=>{if(!roles.has(select.value)){status.textContent='沒有可辨識角色；請使用「角色：台詞」格式。';return;}download(clean(data.label+'_'+select.value)+'.txt',roleText(select.value));}));
 button(panel,'📥 全組角色 TXT',()=>withData(()=>{if(!roles.size){status.textContent='沒有可辨識角色。';return;}download(clean(data.label)+'_全組角色.txt',[...roles.keys()].map(roleText).join('\n\n==========\n\n'));}));
 button(panel,'🖨️ 列印／PDF',()=>withData(()=>{const w=window.open('','_blank');if(!w){status.textContent='請允許彈出視窗';return;}const d=w.document;d.title='劇本列印';const style=d.createElement('style');style.textContent='@page{size:A4;margin:16mm}body{font:14px/1.65 sans-serif}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}section+section{break-before:page}';d.head.append(style);const add=t=>{const sec=d.createElement('section'),pre=d.createElement('pre');pre.textContent=t;sec.append(pre);d.body.append(sec);};if(roles.has(select.value))add(roleText(select.value));else add(data.text);w.focus();w.print();}));
}
'''
# fix initial roles map and permit exact narrator, avoid duplicate labels from script and dialogue only when exact consecutive duplicate not assumed
helper=helper.replace('roles=[]','roles=new Map()')
insert('// v18.09：下載 TXT',helper+'\n')
insert(" const uploadStatus=notice(studentHost,'');",r''' roleExport(studentHost,async()=>{const snap=await fs.getDocFromServer(fs.doc(db,'filmGroups',groupId));if(!snap.exists())throw Error('無小組資料');const fresh=snap.data();if(!(fresh.memberEmails||[]).includes(String(auth.currentUser?.email||'').toLowerCase()))throw Error('非本組成員');return {text:docScript(fresh),label:fresh.className+'_第'+fresh.groupLabel+'組_共享稿'};},'雲端共享劇本');
 roleExport(studentHost,async()=>{const snap=await fs.getDocFromServer(uploadRef);if(!snap.exists())throw Error('尚未上傳 TXT');const d=snap.data();return {text:d.fileText,label:g.className+'_第'+g.groupLabel+'組_上傳稿'};},'已上傳劇本');
''')
insert(" button(teacherHost,'🔄 更新送審與評分資料',refresh);",r''' const archive=make('details',teacherHost);make('summary',archive,'📚 所有小組存檔下載（含未送審）');const archiveStatus=notice(archive,'按下方按鈕載入。');const archiveContent=make('div',archive);
 button(archive,'🔄 讀取有權限的小組',async()=>{archiveContent.replaceChildren();try{const u=auth.currentUser;if(!u)throw Error('請先登入');const p=await fs.getDoc(fs.doc(db,'teachers',u.uid));if(!p.exists()||!['teacher','admin'].includes(p.data().role))throw Error('沒有教師權限');const profile=p.data();const classes=(profile.classes||[]).map(String);const col=fs.collection(db,'filmGroups');const queries=profile.role==='admin'?[fs.getDocs(col)]:classes.map(c=>fs.getDocs(fs.query(col,fs.where('className','==',c))));const groups=(await Promise.all(queries)).flatMap(x=>x.docs);for(const doc of groups){const g=doc.data(),gid=doc.id;const box=make('section',archiveContent);make('h4',box,g.className+' 班 第 '+g.groupLabel+' 組');roleExport(box,async()=>{const snap=await fs.getDocFromServer(fs.doc(db,'filmGroups',gid));if(!snap.exists())throw Error('無小組資料');return {text:docScript(snap.data()),label:g.className+'_第'+g.groupLabel+'組_共享稿'};},'雲端共享劇本');roleExport(box,async()=>{const snap=await fs.getDocFromServer(fs.doc(db,'filmScriptUploads',gid));if(!snap.exists())throw Error('尚未上傳 TXT');return {text:snap.data().fileText,label:g.className+'_第'+g.groupLabel+'組_上傳稿'};},'已上傳劇本');}archiveStatus.textContent='已列出 '+groups.length+' 組；不影響正式評分清單。';}catch(e){archiveStatus.textContent='讀取失敗：'+(e.code||e.message);}});
''')
insert(" const detail=make('details',card);make('summary',detail,'📖 查看送審三場景快照');",r''' roleExport(card,async()=>({text:['正式送審快照',...((d.scenes||[]).map((x,i)=>'場景 '+(i+1)+'\n預估時間：'+(x.durationSeconds??'未填')+' 秒\n劇本：\n'+(x.script||'')+'\n台詞：\n'+(x.dialogue||'')))].join('\n'),label:d.className+'_第'+d.groupLabel+'組_送審快照'}),'正式送審快照');
''')
# write only after syntax check
out=p.with_suffix('.candidate.js');out.write_text(s,encoding='utf-8')
if shutil.which('node'):
 try: subprocess.run(['node','--check',str(out)],check=True)
 except subprocess.CalledProcessError: out.unlink();sys.exit('Syntax check failed; original untouched')
backup=p.with_suffix('.js.backup');
if backup.exists(): out.unlink();sys.exit('Backup already exists; original untouched')
shutil.copy2(p,backup);out.replace(p);print('Updated:',p,'Backup:',backup)
