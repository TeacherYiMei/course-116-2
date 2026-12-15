/* V18.33: pure, conservative recovery planner. No network or database writes. */
(function(root){'use strict';
 const clone=x=>JSON.parse(JSON.stringify(x));
 const text=x=>typeof x==='string'&&x.trim().length>0;
 const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
 const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
 const seat=x=>/^\d{1,3}$/.test(String(x??''))&&Number(x)>0?String(Number(x)).padStart(2,'0'):'';
 function roster(d){if(!Array.isArray(d?.members)||!d.members.length)return null;const ids=d.members.map(m=>seat(m?.seatNo));return ids.every(Boolean)&&new Set(ids).size===ids.length?ids.sort():null;}
 function scenes(value){if(value==null)return [];if(!Array.isArray(value)||value.length>3)return null;let nums=new Set();const arr=[];for(let i=0;i<value.length;i++){const v=value[i];if(!v||typeof v!=='object'||Array.isArray(v))return null;const n=v.number==null?i+1:Number(v.number);if(!Number.isInteger(n)||n<1||n>3||nums.has(n)||n!==i+1)return null;nums.add(n);arr.push({n,obj:{...v}});}return arr;}
 function plan(id,current,backup){
  const result={id,patch:{},changes:[],conflicts:[],blocked:''};
  const cls=String(current?.className??''),group=String(current?.groupLabel??'');
  if(!/^\d{3}_[\w-]+$/.test(id)||!current||!backup||id!==cls+'_'+group||String(backup.className)!==cls||String(backup.groupLabel)!==group){result.blocked='小組識別不一致或缺少資料';return result;}
  const a=roster(current),b=roster(backup);
  if(!a||!b||!same(a,b)||seat(current.leaderSeatNo)!==seat(backup.leaderSeatNo)){result.blocked='小組成員或組長與備份不同；不自動復原';return result;}
  const rosterSet=new Set(a);
  const add=(path,old,value)=>result.changes.push({path,old:old??null,value:clone(value)});
  const conflict=(path,why)=>result.conflicts.push({path,why});
  const isEmpty=x=>x==null||typeof x==='string'&&!x.trim();
  for(const field of ['scenes','finalizedScenes']){
   const live=scenes(current[field]),old=scenes(backup[field]);
   if(!live||!old){conflict(field,'場景格式異常，不自動重排');continue;}
   const arr=live.map(x=>({n:x.n,obj:{...x.obj}}));const before=result.changes.length;
   for(const source of old){
    const n=source.n,src=source.obj;let dest=arr.find(x=>x.n===n)?.obj;const placeholder=!dest;if(!dest)dest={number:n};
    const path=field+' / 第 '+n+' 幕 / ';
    const roleFields=['directorSeatNo','cameraSeatNo','actors'];
    const actorValid=x=>Array.isArray(x)&&x.length>0&&x.every(t=>rosterSet.has(seat(t?.seatNo))&&text(t.character))&&new Set(x.map(t=>seat(t.seatNo))).size===x.length;
    // Existing different role assignments signal intentional changes; do not combine old role tuples.
    let roleConflict=false;
    if(field==='scenes'){
     for(const k of roleFields){const cur=dest[k],prev=src[k];const has=k==='actors'?Array.isArray(cur)&&cur.length>0:!isEmpty(cur);const hasOld=k==='actors'?Array.isArray(prev)&&prev.length>0:!isEmpty(prev);if(has&&hasOld&&!same(k==='actors'?cur:seat(cur),k==='actors'?prev:seat(prev))){roleConflict=true;conflict(path+k,'現有分工與備份不同，保留現有值');}}
     if(!roleConflict){for(const k of roleFields){const cur=dest[k],prev=src[k];const empty=k==='actors'?(cur==null||(Array.isArray(cur)&&cur.length===0)):isEmpty(cur);if(!empty)continue;if(k==='actors'?actorValid(prev):rosterSet.has(seat(prev))){dest[k]=clone(prev);add(path+k,cur,prev);}else if(k==='actors'?Array.isArray(prev)&&prev.length:!isEmpty(prev))conflict(path+k,'備份分工格式或座號不符，跳過');}}
    }
    for(const k of (field==='scenes'?['content','dialogue','promptIdea']:['content','dialogue'])){
     if(!text(src[k]))continue;if(isEmpty(dest[k])){dest[k]=src[k];add(path+k,current[field]?.find?.(x=>Number(x.number)===n)?.[k],src[k]);}else if(!same(dest[k],src[k]))conflict(path+k,'現有文字與備份不同，保留現有文字');
    }
    // Preserve all unknown fields. Do not transfer duration/author or change timestamps.
    if(placeholder&&Object.keys(dest).length>1){while(arr.length<n-1)arr.push({n:arr.length+1,obj:{number:arr.length+1}});arr.push({n,obj:dest});}
   }
   if(result.changes.length>before){result.patch[field]=arr.map(x=>x.obj);}
  }
  if(text(backup.sourceText)&&isEmpty(current.sourceText)){result.patch.sourceText=backup.sourceText;add('sourceText',current.sourceText,backup.sourceText);}else if(text(backup.sourceText)&&text(current.sourceText)&&backup.sourceText!==current.sourceText)conflict('sourceText','現有討論與備份不同，保留現有文字');
  return result;
 }
 const api={plan,same};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FilmRestorePlanner=api;
})(typeof globalThis!=='undefined'?globalThis:this);
