(()=>{
const text=x=>String(x??'').trim()
const clean=t=>text(t).split(/\n第二部分：角色劇本（自動辨識/)[0].replace(/\r/g,'').split('\n').map(l=>l.trim()).filter(l=>l&&!/^(班級|座號|場景導演|演員分工|預估秒數|預估時間)[：:]|^(?:導演|組長|組員|拍攝者|演員)[：:]\s*\d{1,2}號|^說明：本檔案是匯出|^（尚未(儲存|整理)）$/.test(l)).join('\n')
function act(a,n){return a?.find?.(v=>Number(v?.number)===n)||(!a?.[n-1]?.number?a?.[n-1]:null)||{}}
function body(a){const s=text(a.script||a.content),d=text(a.dialogue);return [s,d&&!s.includes(d)?d:''].filter(Boolean).join('\n')}
function render(doc,title,parts){
 doc.documentElement.lang='zh-Hant';doc.title=title
 const style=doc.createElement('style')
 style.textContent='@page{size:A4;margin:11mm 13mm}body{margin:0;color:#111;font:11pt/1.36 "Noto Sans CJK TC","Microsoft JhengHei",sans-serif}h1{font-size:13pt;margin:0 0 5pt;border-bottom:1px solid #999;padding-bottom:3pt}h2{font-size:11.5pt;margin:6pt 0 2pt}h1,h2{break-after:avoid}div{white-space:pre-wrap;overflow-wrap:anywhere;orphans:2;widows:2}'
 doc.head.append(style)
 function add(tag,v){const e=doc.createElement(tag);e.textContent=v;doc.body.append(e)}
 add('h1',title)
 for(const p of parts)if(p.text.trim()){if(p.title)add('h2',p.title);add('div',p.text.trim())}
}
function open(title,sets){
 const dlg=document.createElement('dialog');document.body.append(dlg)
 dlg.style.cssText='width:min(760px,92vw);max-height:86vh;border:none;padding:20px;border-radius:16px;color:#17364b;box-shadow:0 8px 40px #22334433;overflow:auto'
 dlg.onclose=()=>dlg.remove()
 const add=(tag,t,par=dlg)=>{const e=document.createElement(tag);e.textContent=t;par.append(e);return e}
 const btn=(t,f)=>{const e=add('button',t);e.type='button';e.onclick=f;e.style.margin='4px';return e}
 add('h3',title+'｜列印預覽');add('p','只印下方文字。可直接刪減，不會更改原稿。')
 const area=add('section','')
 const setsMenu=add('select','');setsMenu.setAttribute('aria-label','選擇稿件');dlg.insertBefore(setsMenu,area)
 sets.forEach((s,i)=>setsMenu.add(new Option(s.name,i)));setsMenu.hidden=sets.length<2
 const edits=new Map()
 function show(){
 area.replaceChildren()
 const set=sets[+setsMenu.value]
 set.parts.forEach((p,i)=>{
 const row=add('div','',area);row.style.margin='12px 0'
 const l=add('label',p.title+'　',row),sel=add('select','',l)
 for(const [k,v] of Object.entries(p.choices))sel.add(new Option(k,k))
 const t=add('textarea','',row);t.setAttribute('aria-label',p.title||set.name);t.style.cssText='display:block;width:100%;font:15px/1.5 sans-serif;box-sizing:border-box;padding:10px;margin-top:6px';t.rows=set.parts.length>1?6:16
 const key=()=>setsMenu.value+'-'+i+'-'+sel.value
 const update=()=>{t.value=edits.get(key())??clean(p.choices[sel.value]);t.placeholder='此幕沒有文字，不會列印。'}
 t.oninput=()=>edits.set(key(),t.value);sel.onchange=update;update();sel.hidden=sel.options.length<2
 })
 }
 setsMenu.onchange=show;show()
 btn('列印／另存 PDF',()=>{
 const parts=[...area.querySelectorAll('textarea')].map((t,i)=>({title:sets[+setsMenu.value].parts[i].title,text:t.value}))
 if(!parts.some(p=>p.text.trim())){alert('尚無劇本文字，請選擇其他稿件。');return}
 const frame=add('iframe','');frame.style.cssText='position:fixed;left:-200vw;top:0;width:210mm;height:297mm;border:0'
 render(frame.contentDocument,title,parts)
 const w=frame.contentWindow;w.onafterprint=()=>frame.remove();w.focus();w.print()
 })
 btn('關閉',()=>dlg.close());dlg.showModal()
}
const single=(name,raw)=>({name,parts:[{title:'',choices:{[name]:raw}}]})
window.FilmPaper41={single:(label,raw)=>open(label,[single('本次稿件',raw)]),
group:(label,g,parts)=>{
const acts=[1,2,3].map(i=>{
 const f=body(act(g.finalizedScenes,i)),s=act(g.scenes,i),d=body(s),choices={}
 if(f){choices['組長稿']=f;if(text(s.dialogue)&&!f.includes(text(s.dialogue)))choices['組長稿＋導演台詞']=f+'\n'+s.dialogue}
 if(d&&d!==f)choices['導演稿']=d
 if(!f&&!d)choices['未填寫']=''
 return {title:'第 '+i+' 幕',choices}
})
const sets=[]
if(acts.some(a=>Object.values(a.choices).some(Boolean)))sets.push({name:'三幕劇本',parts:acts})
for(const name of ['小組上傳的劇本','小組討論原稿','組員編寫內容']){
 const item=parts.find(p=>p.label===name)
 if(item)sets.push(single(name,item.text))
}
if(!sets.length){alert('目前沒有可列印的劇本。');return}
open(label,sets)
}}
})()
