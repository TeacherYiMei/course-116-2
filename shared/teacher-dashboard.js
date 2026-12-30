(function(){
  const cfg=window.COURSE115_FIREBASE_CONFIG||{};
  let auth,db,mods;
  let teacherProfile=null;
  let currentRows=[];
  let manageRow=null;
  let currentAccountRecord=null;
  let legacyKnowledgeDocs=[];
  let legacyKnowledgeError="";
  // 旅拍技術檢測由獨立唯讀模組載入；僅用於顯示及匯出，絕不當成星星或教師認證成績。
  let travelChecksByUid=new Map();
  window.addEventListener('travel:records',event=>{
    const list=Array.isArray(event.detail?.records)?event.detail.records:[];
    travelChecksByUid=new Map(list.map(row=>[String(row.id||row.studentUid||''),row]));
    if(currentUnit==='media'&&teacherProfile)render();
  });
  let currentUnit="unit1"; // 與目前 HTML 預設單元一致
  let currentTerm="11601"; // 教師選擇，與學生進度所屬學期分開管理
  const FIRST_UNITS=["unit1","python","unit3","aiot","extension","knowledge","filmPrep"];
  const SECOND_UNITS=["media","network","data","sheet","cipher","arduino2"];
  const $=s=>document.querySelector(s);

  const UNIT_CONFIG = {
    all:    { name: "全學期四單元總覽", maxStars: 93, title: "📊 116 資訊科技｜四單元總覽" },
    unit1:  { name: "單元一：數位時代", maxStars: 24, title: "💾 單元一：數位時代｜教師端" },
    python: { name: "單元二：進入 Python 的世界", maxStars: 30, title: "👩‍🏫 Python 學習進度｜教師端" },
    unit3:  { name: "單元三：系統平臺大冒險", maxStars: 24, title: "🖥️ 單元三：系統平臺大冒險｜教師端" },
    aiot:   { name: "延伸專題：5016B AIoT 守護站", maxStars: 15, title: "💡 5016B AIoT 智慧教室守護站｜教師端" },
    extension: { name:"跨章延伸｜數位科技任務中心", maxStars:18, title:"🧭 數位科技任務中心｜教師端" },
    knowledge: { name:"知識闖關特攻隊", maxStars:12, title:"🚀 知識闖關特攻隊｜教師端" },
    filmPrep: { name:"畢旅微電影核心價值、企畫與 AI 提示詞", maxStars:14, title:"🎬 畢旅影片企畫｜教師端" },
    media: {name:"單元四：4 分 40 秒影片剪輯與 AI",maxStars:30},
    network: {name:"單元五：網路世界",maxStars:30},
    data: {name:"單元六：資料偵探",maxStars:12},
    sheet: {name:"單元六：試算表實作",maxStars:15},
    cipher: {name:"單元六：密碼特務",maxStars:18},
    arduino2: {name:"下學期：5016B 守護站 2.0",maxStars:15},
    year: {name:"116 全學年學習總覽",maxStars:257}
  };

  const configured=()=>!!(
    cfg.enabled &&
    cfg.apiKey &&
    !String(cfg.apiKey).startsWith("PASTE_")
  );

  function esc(x){
    return String(x??"").replace(/[&<>"']/g,m=>({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    }[m]));
  }

  function fmtTime(v){
    try{
      return v&&typeof v.toDate==="function"
        ? v.toDate().toLocaleString("zh-TW")
        : "";
    }catch(e){return ""}
  }

  function seatSort(a,b){
    return Number(a.seatNo||999)-Number(b.seatNo||999) ||
      String(a.name||"").localeCompare(String(b.name||""),"zh-Hant");
  }

  function progressSum(progress){
    return Object.values(progress||{}).reduce((n,v)=>n+Number(v||0),0);
  }

  // 同班同座號不同姓名不合併。跨 UID 同姓名只供教師核對，不寫回任何帳號。
  function mergeDuplicateStudents(rows){
    const groups=new Map();
    const normSeat=s=>String(parseInt(String(s||""),10)||String(s||"").trim());
    for(const row of rows){
      const key=`${String(row.className||"").trim()}::${normSeat(row.seatNo)}::${String(row.name||"").trim()}`;
      if(!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(row);
    }
    return [...groups.values()].map(group=>{
      group.sort((a,b)=>
        unitSnapshot(b,"python")-unitSnapshot(a,"python") ||
        Number(b.stars||0)-Number(a.stars||0)
      );
      const best={...group[0]};
      best.duplicateCount=group.length;
      best.sourceRecords=group.map(r=>({...r}));
      return best;
    });
  }

  function isAdmin(){
    return teacherProfile?.role==="admin";
  }

  function allowedClasses(){
    if(isAdmin()) return null;
    return Array.isArray(teacherProfile?.classes)
      ? teacherProfile.classes.map(String).filter(Boolean).sort()
      : [];
  }

  function filtered(){
    const cls=$("#classFilter").value;
    return currentRows
      .filter(r=>!cls || String(r.className)===cls)
      .sort(seatSort);
  }

  // v16.66：同一 UID 跨版本讀取；只影響教師版顯示，不寫入 Firestore。
  const safeStars=(v,max=3)=>Math.max(0,Math.min(max,Number(v)||0));
  const obj=v=>v && typeof v==="object" && !Array.isArray(v)?v:{};
  // 舊站紀錄唯讀，絕不直接寫入或覆蓋。
  function legacyKnowledgeStar(row,id){
    const item=obj(obj(row._legacyKnowledge).stations)[id];
    if(!item)return 0;
    if(item.completed)return 3;
    const first=Number(item.firstRoundCorrect||0);
    return Math.max(0,Math.min(2,Math.floor(first/4)));
  }

  function moduleSources(r,kind){
    if(SECOND_UNITS.includes(kind)){
      // 下學期只能採信有 11602 學期標記的雲端紀錄；絕不混入舊版 _mods。
      const modules=obj(obj(obj(r.courseProgress)["11602"]).modules);
      return [obj(modules[kind==="arduino2"?"arduino":kind])];
    }
    const p=obj(r.progress), mods=obj(r.modules), old=obj(p._mods);
    const cp=obj(obj(obj(r.courseProgress)["11601"]).modules);
    const aliases=kind==="digital"?["digital","unit1"]:
      kind==="platform"?["platform","unit3"]:
      kind==="arduino"?["arduino","aiot"]:kind==="extension"?["extension"]:kind==="knowledge"?["knowledge"]:kind==="filmPrep"?["filmPrep"]:["python"];
    return aliases.flatMap(key=>[obj(mods[key]),obj(old[key]),obj(cp[key])]);
  }
  function unitSnapshot(r,unitKey){
    if(unitKey==="filmPrep"){
      const sources=moduleSources(r,"filmPrep");
      const previousIds=["FP_C1","FP_C2","FP_C3","FP_C4","FP1","FP2","FP3","FP4","FP5"];
      const promptIds=["FP_PROMPT1","FP_PROMPT2","FP_PROMPT3","FP_PROMPT4","FP_PROMPT5"];
      const points=ids=>ids.reduce((n,id)=>n+Math.max(0,...sources.map(s=>safeStars(obj(obj(s.levels)[id]).stars,1))),0);
      // 保留既有 9 顆的歷史計算方式；新 5 顆只能從實際提示詞關卡讀取，不能用模組總星數推估。
      const priorFromSummary=sources.map(s=>{
        const promptInSource=promptIds.reduce((n,id)=>n+safeStars(obj(obj(s.levels)[id]).stars,1),0);
        return Math.max(0,safeStars(s.stars,99)-promptInSource);
      });
      const previous=Math.min(9,Math.max(points(previousIds),...priorFromSummary));
      return Math.min(14,previous+points(promptIds));
    }
    if(SECOND_UNITS.includes(unitKey)){
      const conf=UNIT_CONFIG[unitKey];
      const levels=obj(moduleSources(r,unitKey)[0].levels);
      const ids=SUBUNITS[unitKey].filter(sub=>sub.max>0).flatMap(sub=>sub.parts);
      const detailed=ids.reduce((n,id)=>n+safeStars(obj(levels[id]).stars),0);
      // 下學期不得從未分學期的舊總星數推估，以免挪用上學期資料。
      const summary=safeStars(moduleSources(r,unitKey)[0].stars,conf.maxStars);
      return Math.min(conf.maxStars,Math.max(detailed,summary));
    }
    const kind=unitKey==="unit1"?"digital":unitKey==="unit3"?"platform":unitKey==="aiot"?"arduino":unitKey;
    const max=unitKey==="unit1"||unitKey==="unit3"?24:unitKey==="aiot"?15:unitKey==="extension"?18:unitKey==="knowledge"?12:30;
    const sources=moduleSources(r,kind);
    const ids=kind==="python"?Array.from({length:10},(_,i)=>`P${i+1}`):
      kind==="digital"?["x1","u1","x2","u2","x3","u3","x4","u4"]:
      kind==="platform"?Array.from({length:8},(_,i)=>`G${i+1}`):kind==="extension"?Array.from({length:6},(_,i)=>`E${i+1}`):kind==="knowledge"?Array.from({length:4},(_,i)=>`R${i+1}`):Array.from({length:5},(_,i)=>`S${i+1}`);
    const p=obj(r.progress);
    const byLevel=ids.map(id=>{
      const fromLevels=sources.map(s=>safeStars(obj(obj(s.levels)[id]).stars));
      if(kind==="knowledge")fromLevels.push(...(r.sourceRecords?.length?r.sourceRecords:[r]).map(x=>legacyKnowledgeStar(x,id)));
      if(kind==="python"){
        const k=id.toLowerCase();
        fromLevels.push(safeStars(p[k]));
        sources.forEach(s=>fromLevels.push(safeStars(obj(s.progress)[k])));
      }
      return Math.max(0,...fromLevels);
    }).reduce((a,b)=>a+b,0);
    const summary=Math.max(0,...sources.map(s=>safeStars(s.stars,max)));
    const root=kind==="python"?Math.max(safeStars(r.stars,max),
      ids.reduce((n,id)=>n+safeStars(p[id.toLowerCase()]),0)):0;
    // summary 是歷史總數的保底值；逐關缺失時不可拿 0 覆蓋它。
    return Math.min(max,Math.max(byLevel,summary,root));
  }
  function getStudentUnitData(r,unitKey){
    if(unitKey==="year"){
      const first=FIRST_UNITS.map(k=>getStudentUnitData(r,k));
      const second=SECOND_UNITS.map(k=>getStudentUnitData(r,k));
      const scores=first.concat(second);
      const stars=scores.reduce((n,v)=>n+v.stars,0),maxStars=257;
      return {stars,maxStars,score:Math.round(stars/maxStars*100),
        completed:scores.every(v=>v.completed),
        currentLevel:`上學期 ${first.reduce((n,v)=>n+v.stars,0)}★／137★；下學期 ${second.reduce((n,v)=>n+v.stars,0)}★／120★`};
    }
    if(unitKey==="all"){
      const pieces=["unit1","python","unit3","aiot"].map(k=>getStudentUnitData(r,k));
      const stars=pieces.reduce((n,s)=>n+s.stars,0),maxStars=93;
      return {stars,maxStars,score:Math.round(stars/maxStars*100),
        completed:pieces.every(p=>p.completed),currentLevel:`數位:${pieces[0].stars}★ | Py:${pieces[1].stars}★ | 系統:${pieces[2].stars}★ | AIoT:${pieces[3].stars}★`};
    }
    const maxStars=UNIT_CONFIG[unitKey]?.maxStars||30;
    const records=r.sourceRecords?.length?r.sourceRecords:[r];
    const scores=records.map(rec=>unitSnapshot(rec,unitKey));
    const stars=Math.max(0,...scores);
    const candidate=records.length>1 && scores.some(v=>v!==stars);
    const raw=SECOND_UNITS.includes(unitKey)?obj(obj(obj(obj(r.courseProgress)["11602"]).modules)[unitKey==="arduino2"?"arduino":unitKey]):obj(r.modules)[unitKey];
    const completed=stars>=maxStars || (!candidate && !!obj(raw).completed);
    let currentLevel=stars?"進行中":"尚未開始";
    if(candidate) currentLevel=`跨 UID 星數不同・需核對（此為最高可讀 ${stars}★）`;
    else if(unitKey==="python" && r.currentStation) currentLevel=String(r.currentStation);
    return {stars,maxStars,score:Math.round(stars/maxStars*100),completed,currentLevel};
  }

  // v16.67：單元按鈕的 data-module（digital/python/platform/arduino）
  // 對應原本成績資料鍵（unit1/python/unit3/aiot）。
  const TAB_TO_UNIT={digital:"unit1",python:"python",platform:"unit3",arduino:"aiot",extension:"extension",knowledge:"knowledge",filmPrep:"filmPrep",media:"media",network:"network",data:"data",sheet:"sheet",cipher:"cipher",arduino2:"arduino2"};
  const UNIT_TO_TAB={unit1:"digital",python:"python",unit3:"platform",aiot:"arduino",extension:"extension",knowledge:"knowledge",filmPrep:"filmPrep"};
  const SUBUNITS={
    unit1:[
      {label:"1-1 二進位",parts:["x1","u1"],max:6},
      {label:"1-2 文字",parts:["x2","u2"],max:6},
      {label:"1-3 音訊",parts:["x3","u3"],max:6},
      {label:"1-4 影像",parts:["x4","u4"],max:6}
    ],
    python:Array.from({length:10},(_,i)=>({label:`P${i+1}`,parts:[`P${i+1}`],max:3})),
    unit3:Array.from({length:8},(_,i)=>({label:`G${i+1}`,parts:[`G${i+1}`],max:3})),
    aiot:Array.from({length:5},(_,i)=>({label:`S${i+1}`,parts:[`S${i+1}`],max:3})),
    extension:Array.from({length:6},(_,i)=>({label:`E${i+1}`,parts:[`E${i+1}`],max:3})),
    knowledge:Array.from({length:4},(_,i)=>({label:`K${i+1}｜10題`,parts:[`R${i+1}`],max:3})),
    filmPrep:[{label:"核心價值概念",parts:["FP_C1","FP_C2","FP_C3","FP_C4"],max:4},
      ...Array.from({length:5},(_,i)=>({label:`企畫任務 ${i+1}`,parts:[`FP${i+1}`],max:1})),
      ...Array.from({length:5},(_,i)=>({label:`AI 提示詞 ${i+1}`,parts:[`FP_PROMPT${i+1}`],max:1}))],
    media:[...Array.from({length:4},(_,i)=>({label:`M${i+1}`,parts:[`M${i+1}`],max:3})),...Array.from({length:6},(_,i)=>({label:`A${i+1}`,parts:[`A${i+1}`],max:3})),...Array.from({length:5},(_,i)=>({label:`W${i+1}｜作品`,parts:[`W${i+1}`],max:0}))],
    network:Array.from({length:10},(_,i)=>({label:`N${i+1}`,parts:[`N${i+1}`],max:3})),
    data:Array.from({length:4},(_,i)=>({label:`D${i+1}`,parts:[`D${i+1}`],max:3})),
    sheet:Array.from({length:5},(_,i)=>({label:`T${i+1}`,parts:[`T${i+1}`],max:3})),
    cipher:Array.from({length:6},(_,i)=>({label:`K${i+1}`,parts:[`K${i+1}`],max:3})),
    arduino2:Array.from({length:5},(_,i)=>({label:`S${i+1}`,parts:[`S${i+1}`],max:3})),
    year:[{label:"上學期",parts:[],max:137},{label:"下學期",parts:[],max:120}]
  };
  function getSubunitData(row,unitKey){
    if(unitKey==="year")return [FIRST_UNITS,SECOND_UNITS].map((units,i)=>{
      const max=i===0?137:120,stars=units.reduce((n,k)=>n+getStudentUnitData(row,k).stars,0);
      return {label:i===0?"上學期":"下學期",stars,max,observed:stars>0,complete:stars>=max};
    });
    const kind=unitKey==="unit1"?"digital":unitKey==="unit3"?"platform":unitKey==="aiot"?"arduino":unitKey;
    const records=row.sourceRecords?.length?row.sourceRecords:[row];
    const best={}, observed=new Set(),finished=new Set();
    for(const rec of records){
      if(kind==="knowledge"){ for(let k=1;k<=4;k++){const id=`r${k}`,s=legacyKnowledgeStar(rec,`R${k}`);if(obj(rec._legacyKnowledge).stations?.[`R${k}`]){observed.add(id);best[id]=Math.max(best[id]||0,s)}} }
      for(const source of moduleSources(rec,kind)){
        for(const [raw,detail] of Object.entries(obj(source.levels))){
          const id=raw.toLowerCase(), n=Number(obj(detail).stars);
          if(obj(detail).done){observed.add(id);finished.add(id);}
          if(!Number.isFinite(n)||n<0)continue;
          observed.add(id);
          best[id]=Math.max(best[id]||0,safeStars(n,3));
        }
        if(kind==="python"){
          for(const [raw,val] of Object.entries(obj(source.progress))){
            if(!/^p(?:10|[1-9])$/i.test(raw))continue;
            const id=raw.toLowerCase(),n=Number(val);
            if(Number.isFinite(n)&&n>=0){observed.add(id);best[id]=Math.max(best[id]||0,safeStars(n,3));}
          }
        }
      }
      if(kind==="python"){
        for(const [raw,val] of Object.entries(obj(rec.progress))){
          if(!/^p(?:10|[1-9])$/i.test(raw))continue;
          const id=raw.toLowerCase(), n=Number(val);
          if(Number.isFinite(n)&&n>=0){observed.add(id);best[id]=Math.max(best[id]||0,safeStars(n,3));}
        }
      }
    }
    return SUBUNITS[unitKey].map(sub=>{
      const parts=sub.parts.map(id=>id.toLowerCase());
      const stars=Math.min(sub.max,parts.reduce((n,id)=>n+(best[id]||0),0));
      if(sub.max===0)return {...sub,stars:0,observed:parts.some(id=>observed.has(id)),complete:parts.every(id=>finished.has(id))};
      return {...sub,stars,observed:parts.some(id=>observed.has(id)),complete:parts.every(id=>observed.has(id))&&stars>=sub.max};
    });
  }
  function subunitBadge(item){
    if(!item.observed)return '<div class="subunit-score unknown"><strong>—</strong><small>待確認</small><span>無逐關紀錄</span></div>';
    if(item.max===0)return `<div class="subunit-score ${item.complete?'complete':'partial'}"><strong>${item.complete?'✓':'…'}</strong><small>作品任務</small><span>${item.complete?'已完成':'進行中'}</span></div>`;
    return `<div class="subunit-score ${item.complete?"complete":item.stars?"partial":"empty"}"><strong>★ ${item.stars}</strong><small> / ${item.max}</small><span>${item.complete?"✓ 滿星":item.stars?"進行中":"0 星"}</span></div>`;
  }
  function travelForStudent(row){
    // 只採相同 UID，且班級／座號／姓名一致的結果；跨 UID 不自動合併。
    const sources=row.sourceRecords?.length?row.sourceRecords:[row];
    const ident=x=>`${String(x.className||'').trim()}|${Number(x.seatNo)}|${String(x.name||'').trim()}`;
    const own=ident(row);
    return sources.map(s=>travelChecksByUid.get(String(s.id||'')))
      .filter(c=>c&&c.source==='student-browser-unverified'&&ident(c)===own)
      .sort((a,b)=>(b.checkedAt?.seconds||0)-(a.checkedAt?.seconds||0))[0]||null;
  }
  function render(){
    document.querySelectorAll('[data-teacher-term]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.teacherTerm===currentTerm)));
    document.querySelectorAll('[data-term-group]').forEach(el=>el.classList.toggle('hidden',el.dataset.termGroup!==currentTerm));
    const termStatus=$('#teacherTermStatus');
    if(termStatus)termStatus.textContent=currentTerm==='year'?'全學年｜上下學期分開核對後加總':currentTerm==='11601'?'116-1 上學期':'116-2 下學期';
    const rows=filtered();
    // v18.21: 微電影個人星星表直接顯示，小組管理保留獨立頁籤。
    const filmMode=currentUnit==='filmPrep';
    const filmPanel=document.getElementById('filmGroupTeacher');
    const filmLegacy=document.getElementById('filmLegacyProgress');
    const filmTable=document.querySelector('.moduleTable');
    if(filmPanel)filmPanel.hidden=!filmMode;
    if(filmLegacy)filmLegacy.hidden=true;
    if(filmTable)filmTable.style.display='';
    const cfgUnit=UNIT_CONFIG[currentUnit]||UNIT_CONFIG.unit1;
    const mapped=rows.map(row=>({...row,_score:getStudentUnitData(row,currentUnit)}));
    const bySeat=new Map();
    const seatKey=r=>`${String(r.className||'').trim()}::${parseInt(String(r.seatNo||''),10)||String(r.seatNo||'').trim()}`;
    mapped.forEach(r=>{const k=seatKey(r);const a=bySeat.get(k)||[];a.push(r);bySeat.set(k,a)});
    mapped.forEach(r=>{
      const siblings=bySeat.get(seatKey(r))||[];
      r._identityConflict=siblings.some(other=>String(other.name||'').trim()!==String(r.name||'').trim());
    });
    const sum=mapped.reduce((n,row)=>n+row._score.stars,0);
    const mean=rows.length?(sum/rows.length).toFixed(1):"0.0";
    const avgScore=rows.length?Math.round(mapped.reduce((n,r)=>n+r._score.score,0)/rows.length):0;
    const done=mapped.filter(r=>r._score.completed).length;
    $("#studentCount").textContent=String(rows.length);
    $("#avgStars").textContent=mean;
    $("#avgScore").textContent=String(avgScore);
    $("#doneCount").textContent=String(done);
    document.querySelectorAll(".moduleTab[data-module]").forEach(btn=>{
      btn.setAttribute("aria-pressed",String(TAB_TO_UNIT[btn.dataset.module]===currentUnit));
    });
    const title=$("#moduleFocusTitle"), note=$("#moduleFocusNote"),avg=$("#moduleFocusAverage");
    if(title)title.textContent=cfgUnit.name;
    if(note)note.textContent=filmMode?"個人闖關星星（滿星 14 顆），供教師評分參考；— 表示沒有可核對的逐關紀錄。":"各小關星數依目前可讀取的歷史逐關紀錄顯示；只有總星數時不推算各關成績";
    if(avg)avg.textContent=mean;
    const starHead=$("#moduleStarHeader");
    const subs=SUBUNITS[currentUnit]||[];
    const head=document.querySelector(".moduleTable thead tr");
    if(head)head.innerHTML=`<th>班級</th><th>座號</th><th>姓名</th><th class="maintainCol">維護</th><th>單元總星</th>${subs.map(sub=>`<th class="subunit-head">${esc(sub.label)}<span>滿分 ${sub.max}★</span></th>`).join("")}${currentUnit==='media'?'<th>🐣 旅拍技術檢測<br><small>學生端未核驗／85 分達標</small></th>':''}<th>完成度</th><th>最近更新</th>`;
    $("#rows").innerHTML=mapped.map(row=>{
      const detail=getSubunitData(row,currentUnit),d=row._score;
      const travel=currentUnit==='media'?travelForStudent(row):null;
      const travelCell=currentUnit==='media'?`<td><div style="padding:8px 10px;border-radius:10px;background:${travel?(travel.score>=85?'#dcfce7':'#fff7ed'):'#f1f5f9'};min-width:110px;text-align:center"><b style="font-size:1.25rem;color:${travel?(travel.score>=85?'#047857':'#a16207'):'#64748b'}">${travel?esc(travel.score)+' / 100':'—'}</b><br><small>${travel?(travel.passed?'🌟 技術達標':'🌱 未達標'):'尚無檢測'}</small></div></td>`:'';
      return `<tr class="student-score-row"><td>${esc(row.className)}</td><td class="seat-num">${esc(row.seatNo)}</td><td class="student-name">${esc(row.name)}${row._identityConflict?'<div style="color:#9a3412;font-size:12px;font-weight:600">⚠ 同座不同姓名，請核對 UID</div>':''}${row._legacyCrossUID&&currentUnit==='knowledge'?'<div style="color:#1d4ed8;font-size:12px">舊站同名紀錄（UID 不同，唯讀）</div>':''}</td><td class="maintainCol"><button class="manageBtn" type="button" data-id="${esc(row.id)}">🛠️ 維護</button> <button class="progressAuditBtn" type="button" data-id="${esc(row.id)}" style="padding:5px 8px;border:1px solid #8da4c9;border-radius:7px;background:#f0f5ff;color:#173b73;margin-top:4px">🔎 診斷</button></td><td class="unit-star-column"><div class="star-strong ${d.stars?"":"star-zero"}"><span class="star-symbol">★</span><strong>${d.stars}</strong><span class="star-maximum">/ ${d.maxStars}</span></div><div class="star-progress"><span style="width:${Math.max(0,Math.min(100,d.score))}%"></span></div>${String(d.currentLevel).includes("需核對")?`<small>${esc(d.currentLevel)}</small>`:""}${row._legacyCrossUID&&currentUnit==='knowledge'?'<small style="color:#1d4ed8">含舊站候選星數，尚未寫回主站</small>':''}</td>${detail.map(item=>`<td class="subunit-cell">${subunitBadge(item)}</td>`).join("")}${travelCell}<td><span class="completion-percent">${d.score}%</span><span class="completion-label">${d.completed?"已滿星":d.stars?"進行中":"未找到有效星數"}</span></td><td class="sync-time">${esc(fmtTime(row.updatedAt)||"—")}</td></tr>`;
    }).join("");
    document.querySelectorAll(".manageBtn").forEach(btn=>btn.addEventListener("click",()=>{
      const rec=rows.find(r=>String(r.id)===String(btn.dataset.id));
      if(rec)openStudentManage(rec);
    }));
    document.querySelectorAll(".progressAuditBtn").forEach(btn=>btn.addEventListener("click",()=>{
      const rec=rows.find(r=>String(r.id)===String(btn.dataset.id));
      if(rec)showProgressAudit(rec);
    }));
  }


  // v16.74 唯讀診斷：所有資料來源的 UID 與已保存關卡一覽；絕不寫入 Firestore。
  function showProgressAudit(row){
    const list=row.sourceRecords?.length?row.sourceRecords:[row];
    const cls=String(row.className||"").trim(),seat=Number(row.seatNo),name=String(row.name||"").trim();
    const oldMatches=legacyKnowledgeDocs.filter(x=>String(x.className||"").trim()===cls && Number(x.seatNo)===seat);
    const same=oldMatches.filter(x=>String(x.name||"").trim()===name);
    const other=oldMatches.filter(x=>String(x.name||"").trim()!==name);
    const sameSeatCloud=currentRows.filter(x=>String(x.className||'').trim()===cls && Number(x.seatNo)===seat && String(x.name||'').trim()!==name);
    const euid=new Set(list.map(x=>String(x.id||x.uid||"")));
    const rows=SUBUNITS[currentUnit]||[];
    const native=list.map((rec,i)=>{
      const items=rows.map(sub=>{
        const q=getSubunitData({...rec,sourceRecords:[rec]},currentUnit).find(x=>x.label===sub.label);
        return q?.observed?`${sub.label}: ${q.stars}/${q.max}`:`${sub.label}: 未見逐關`;
      });
      return `<div style="padding:12px;border:1px solid #dbe5f2;border-radius:12px;margin:8px 0;background:#f7faff"><b>來源 ${i+1}｜UID ${esc(rec.id||rec.uid||'未知')}</b><div style="font-size:13px;margin:5px 0">${esc(rec.className)} 班 ${esc(rec.seatNo)} 號｜${esc(rec.name)}</div><div style="font-size:13px">${esc(rows.map((_,j)=>items[j]).join(' · '))}</div><div style="font-size:13px;margin-top:4px">此來源最高可讀：${currentUnit==='year'?getStudentUnitData(rec,'year').stars:unitSnapshot(rec,currentUnit)} / ${UNIT_CONFIG[currentUnit].maxStars} ★</div></div>`;
    }).join('');
    const old=same.map(rec=>{
      const ss=['R1','R2','R3','R4'].map(k=>`${k}: ${legacyKnowledgeStar({_legacyKnowledge:rec},k)}★`).join(' / ');
      const sameUID=euid.has(String(rec.id||''));
      return `<div style="padding:8px;border-bottom:1px solid #ddd">UID ${esc(rec.id||'未知')}｜${sameUID?'✅ 同 UID':'⚠️ 不同 UID，僅供人工核對'}<div>${esc(ss)}</div></div>`;
    }).join('');
    document.getElementById('progressAuditDialog')?.remove();
    const dlg=document.createElement('dialog');dlg.id='progressAuditDialog';dlg.style.cssText='width:min(760px,94vw);max-height:86vh;overflow:auto;border:1px solid #ccd6e8;border-radius:18px;padding:24px;box-shadow:0 18px 60px #0004';
    dlg.innerHTML=`<h2 style="margin:0 0 9px">🔎 學習成績來源診斷（唯讀）</h2><p><b>${esc(cls)} 班 ${esc(row.seatNo)} 號｜${esc(name)}</b>｜${esc(UNIT_CONFIG[currentUnit].name)}</p><p style="background:#fff8dc;border-radius:9px;padding:10px">注意：目前顯示 0★ 只代表教師版在可讀取紀錄中未找到星數，不表示學生從未闖關。不要用 0★ 覆蓋本機資料。此視窗完全不修改學生資料。</p><h3>116 主站紀錄（${list.length} 個 UID）</h3>${native}<h3>舊複習站同班同座（${oldMatches.length} 筆）</h3>${legacyKnowledgeError?`<p style="color:#a33">讀取舊站失敗：${esc(legacyKnowledgeError)}</p>`:''}${same.length?old:'<p>沒有找到同班、同座且同姓名的舊站紀錄。</p>'}${other.length?`<p style="color:#a33">⚠️ 舊站另有 ${other.length} 筆同座、不同姓名紀錄，已排除合併。</p>`:''}${sameSeatCloud.length?`<p style="color:#a33">⚠️ 主站有 ${sameSeatCloud.length} 筆同座不同姓名的學生：${esc(sameSeatCloud.map(x=>x.name+'（UID '+String(x.id||'').slice(0,8)+'…）').join('、'))}。不能視為同一位學生。</p>`:''}${row._legacyCrossUID?'<p style="color:#1d4ed8">舊站同名成績來自另一個 UID；本版僅供教師核對，未同步到學生帳號或 Firebase。</p>':''}<p style="font-size:13px;color:#456">若學生端仍顯示星星但此處沒有：請在原電腦先下載進度備份，並檢查上方雲端同步狀態。若舊站不同 UID 有星星，須確認帳號身分後再恢復，不應直接相加。</p><button type="button" class="progressAuditClose" style="padding:9px 22px;border:0;border-radius:9px;background:#244b9c;color:white">關閉</button>`;
    document.body.appendChild(dlg);
    dlg.querySelector('.progressAuditClose').addEventListener('click',()=>dlg.close());
    dlg.addEventListener('close',()=>dlg.remove());
    dlg.showModal();
  }

  function canManageClass(className){
    return isAdmin() || allowedClasses().includes(String(className));
  }

  function openStudentManage(row){
    if(!canManageClass(row.className)){
      alert("這個教師帳號沒有維護此班級的權限。");
      return;
    }

    manageRow=row;
    const dlg=$("#studentManageDialog");
    const title=$("#manageStudentTitle");
    const list=$("#manageRecordList");
    const note=$("#manageStudentNote");

    title.textContent=`${row.className} 班｜${row.seatNo} 號｜${row.name}`;
    note.textContent=Number(row.duplicateCount||1)>1
      ? `目前合併顯示 ${row.duplicateCount} 筆原始紀錄。請只刪除確認錯誤的那一筆。`
      : "這位學生目前只有 1 筆原始紀錄。";

    const records=(row.sourceRecords||[row]).slice().sort((a,b)=>
      Number(b.stars||0)-Number(a.stars||0)
    );

    list.innerHTML=records.map((rec,index)=>`
      <div class="recordCard" data-record="${esc(rec.id)}">
        <div class="recordInfo">
          <b>紀錄 ${index+1}</b>
          <span>⭐ ${Number(rec.stars||0)}/${Number(rec.totalStars||30)}</span>
          <span>${esc(rec.currentStation||"尚未開始")}${rec.currentChallenge?`・第 ${esc(rec.currentChallenge)} 題`:""}</span>
          <span>${rec.completed?"已完成":"進行中"}</span>
          <span class="status">更新：${esc(fmtTime(rec.updatedAt)||"—")}</span>
        </div>
        <div class="recordActions">
          <button class="detailRecordBtn soft" type="button" data-docid="${esc(rec.id)}">📊 關卡明細</button>
          <button class="editRecordBtn soft" type="button" data-docid="${esc(rec.id)}">✏️ 更正資料</button>
          <button class="accountRecordBtn soft" type="button" data-docid="${esc(rec.id)}">🔑 帳號／密碼</button>
          <button class="resetRecordBtn warningBtn" type="button" data-docid="${esc(rec.id)}">↺ 重設進度</button>
          <button class="deleteRecordBtn danger" type="button"
            data-docid="${esc(rec.id)}"
            data-class="${esc(rec.className)}"
            data-seat="${esc(rec.seatNo)}"
            data-name="${esc(rec.name)}">
            🗃️ 移到回收桶
          </button>
        </div>
      </div>
    `).join("");

    list.querySelectorAll(".deleteRecordBtn").forEach(btn=>{
      btn.addEventListener("click",()=>deleteStudentRecord(btn.dataset));
    });
    list.querySelectorAll(".detailRecordBtn").forEach(btn=>{
      btn.addEventListener("click",()=>showProgressDetail(records.find(r=>String(r.id)===String(btn.dataset.docid))));
    });
    list.querySelectorAll(".editRecordBtn").forEach(btn=>{
      btn.addEventListener("click",()=>openEditRecord(records.find(r=>String(r.id)===String(btn.dataset.docid))));
    });
    list.querySelectorAll(".accountRecordBtn").forEach(btn=>{
      btn.addEventListener("click",()=>openAccountDialog(records.find(r=>String(r.id)===String(btn.dataset.docid))));
    });
    list.querySelectorAll(".resetRecordBtn").forEach(btn=>{
      btn.addEventListener("click",()=>resetStudentProgress(records.find(r=>String(r.id)===String(btn.dataset.docid))));
    });

    dlg.showModal();
  }

  function normalizedSeat(seatNo){
    return String(Number(String(seatNo||"").trim())).padStart(2,"0");
  }

  function expectedStudentEmail(className,seatNo){
    return `python1151-${String(className||"").trim()}-${normalizedSeat(seatNo)}@student.course115.local`;
  }

  function openAccountDialog(rec){
    if(!rec)return;
    if(!canManageClass(rec.className)){
      alert("你沒有維護此班級學生帳號的權限。");
      return;
    }

    currentAccountRecord=rec;
    $("#accountStudentTitle").textContent=
      `${rec.className} 班｜${rec.seatNo} 號｜${rec.name}`;

    $("#accountUid").textContent=rec.id||"";
    $("#accountEmail").textContent=expectedStudentEmail(rec.className,rec.seatNo);
    $("#accountStatus").textContent="";
    $("#tempPasswordBox").hidden=true;
    $("#tempPasswordValue").textContent="";
    $("#inspectAuthResult").textContent="重設前請先檢查 UID 與登入 Email 的對應。";

    const endpoint=String(window.COURSE116_PASSWORD_RESET_URL||"").trim();
    $("#resetPasswordBtn").disabled=!endpoint;
    $("#inspectAuthBtn").disabled=!endpoint;
    $("#resetPasswordBtn").textContent=endpoint
      ? "🛠️ 修復登入帳號＋重設密碼"
      : "🔒 尚未設定密碼重設後端";

    $("#accountDialog").showModal();
  }

  async function copyText(text,label){
    try{
      await navigator.clipboard.writeText(text);
      $("#accountStatus").textContent=`已複製${label}。`;
    }catch(e){
      $("#accountStatus").textContent=`無法自動複製，請手動選取${label}。`;
    }
  }

  function temporaryPasswordMessage(name,className,seatNo){
    const email=expectedStudentEmail(className,seatNo);
    return `確定要修復「${className} 班 ${seatNo} 號 ${name}」的登入帳號並重設密碼嗎？\n\n系統會把 Firebase Authentication 登入帳號校正為：\n${email}\n\n並產生一次性臨時密碼。`;
  }

  async function inspectStudentAuth(){
    const rec=currentAccountRecord;
    if(!rec)return;
    const view=$("#inspectAuthResult");
    const btn=$("#inspectAuthBtn");
    btn.disabled=true;
    view.textContent="正在向管理後端查詢 Authentication 帳號對應…";
    try{
      const result=await apiPost("/inspect-student-account",{studentUid:String(rec.id||"")});
      const uid=String(result.studentUid||"");
      const owner=String(result.emailOwnerUid||"");
      const targetEmail=String(result.authEmail||"");
      const expected=String(result.expectedEmail||"");
      const parts=[`選取 UID：${uid}`,`預期登入 Email：${expected}`,`此 UID 的 Auth Email：${targetEmail||"尚未綁定 Email（可能是舊匿名帳號）"}`,`Worker Firebase 專案：${result.workerProjectId||"未回傳"}`,`登入方式：${(result.authProviderIds||[]).join(", ")||"匿名／未提供 provider"}`];
      if(!result.authUidExists){
        parts.push("⚠️ 此 Firestore UID 在 Authentication 找不到帳號，重設密碼無效，請先處理帳號對應。");
      }else if(owner&&owner!==uid){
        parts.push(`⚠️ 預期 Email 已被另一個 UID 使用：${owner}。不要對目前 UID 直接重設，請核對歷史帳號與姓名。`);
      }else if(targetEmail&&targetEmail!==expected){
        parts.push("⚠️ Auth Email 與目前班級座號不一致，重設時將校正登入 Email；請先核對是否為本人。");
      }else if(owner===uid){
        parts.push("✅ Email 已綁在選取的 UID，能進一步執行重設。");
      }else{
        parts.push("ℹ️ 此 UID 尚未綁定預期登入 Email。若確認本人，可使用受控重設將 Email/密碼連結到現有 UID；不會建立新 UID。");
      }
      view.textContent=parts.join("\n");
      view.style.whiteSpace="pre-wrap";
    }catch(e){
      view.textContent="檢查失敗："+(e?.message||String(e))+"。請先修復此診斷，不要繼續產生一次性密碼。";
    }finally{btn.disabled=false;}
  }

  async function resetStudentPassword(){
    const rec=currentAccountRecord;
    if(!rec)return;

    const endpoint=String(window.COURSE116_PASSWORD_RESET_URL||"").trim();
    if(!endpoint){
      $("#accountStatus").textContent="尚未設定密碼重設後端網址。";
      return;
    }
    if(!canManageClass(rec.className)){
      $("#accountStatus").textContent="你沒有維護此班級學生帳號的權限。";
      return;
    }
    if(!confirm(temporaryPasswordMessage(rec.name,rec.className,rec.seatNo)))return;

    const btn=$("#resetPasswordBtn");
    btn.disabled=true;
    btn.textContent="⏳ 正在重設…";
    $("#accountStatus").textContent="正在驗證教師權限並重設密碼…";
    $("#tempPasswordBox").hidden=true;

    try{
      const user=auth?.currentUser;
      if(!user)throw Error("教師登入已失效，請重新登入教師端。");
      const idToken=await user.getIdToken(true);

      const res=await fetch(endpoint.replace(/\/$/,"")+"/reset-student-password",{
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          "Authorization":"Bearer "+idToken
        },
        body:JSON.stringify({studentUid:String(rec.id||"")})
      });

      let data={};
      try{data=await res.json();}catch(e){}

      if(!res.ok||!data.ok){
        const messages={
          AUTH_EMAIL_OWNED_BY_OTHER_UID:"此座號的登入 Email 已綁定另一個 UID。請先點『檢查此 UID 與登入 Email』核對，不要建立新帳號。",
          AUTH_UID_NOT_FOUND:"選取的 Firestore UID 並沒有對應 Authentication 帳號，無法在此直接重設。",
          CLASS_NOT_AUTHORIZED:"教師沒有管理這個班級的權限。",
          INVALID_TEACHER_TOKEN:"教師登入已失效，請重新登入教師端。",
          ORIGIN_NOT_ALLOWED:"目前網站來源未列入 Worker 允許清單，需檢查 Worker 的 ALLOWED_ORIGIN。",
          SERVICE_ACCOUNT_TOKEN_FAILED:"Worker 的 Google 服務帳號認證失敗，請檢查 Worker Secrets。",
          AUTH_RESET_BINDING_NOT_VERIFIED:"Authentication 已收到變更，但再次核對時 Email 沒有對應到選取的 UID。請勿使用這次密碼，請先查核 Firebase 專案及歷史 UID。"
        };
        throw Error(messages[data.error]||data.message||data.error||`後端回應 ${res.status}`);
      }

      $("#tempPasswordValue").textContent=data.temporaryPassword||"";
      $("#tempPasswordBox").hidden=false;
      $("#accountEmail").textContent=data.loginEmail||expectedStudentEmail(rec.className,rec.seatNo);
      if(String(data.verifiedUid||"")!==String(rec.id||"")||String(data.verifiedEmailOwnerUid||"")!==String(rec.id||""))
        throw Error("後端尚未證實登入 Email 屬於此 UID；請勿使用臨時密碼。");
      $("#accountStatus").textContent="✅ 已再次查證登入 Email 屬於此 UID，密碼重設已完成。請把臨時密碼交給該學生。";
    }catch(e){
      console.error(e);
      $("#accountStatus").textContent="重設失敗："+(e?.message||String(e));
    }finally{
      btn.disabled=false;
      btn.textContent="🛠️ 修復登入帳號＋重設密碼";
    }
  }

  function progressRows(progress){
    const needs={p1:2,p2:3,p3:3,p4:2,p5:3,p6:2,p7:2,p8:3,p9:3,p10:3};
    return Object.entries(needs).map(([id,total])=>{
      const done=Math.max(0,Math.min(total,Number(progress?.[id]||0)));
      return {id:id.toUpperCase(),done,total,complete:done>=total};
    });
  }

  function showProgressDetail(rec){
    if(!rec)return;
    const rows=progressRows(rec.progress);
    $("#detailTitle").textContent=`${rec.className} 班｜${rec.seatNo} 號｜${rec.name}`;
    $("#progressDetailBody").innerHTML=rows.map(r=>`
      <tr>
        <td>${r.id}</td>
        <td>${r.done} / ${r.total}</td>
        <td>${r.complete?'<span class="badge done">完成</span>':'<span class="badge">進行中</span>'}</td>
      </tr>
    `).join("");
    $("#progressDetailSummary").textContent=
      `總星星 ${Number(rec.stars||0)}/${Number(rec.totalStars||30)}｜評分 ${Number(rec.score||0)}｜${rec.completed?"全部完成":"尚未全部完成"}`;
    $("#progressDetailDialog").showModal();
  }

  function openEditRecord(rec){
    if(!rec)return;
    if(!canManageClass(rec.className)){
      alert("你沒有維護此班級資料的權限。");
      return;
    }
    $("#editDocId").value=rec.id;
    $("#editOriginalClass").value=rec.className;
    $("#editClassName").value=rec.className;
    $("#editSeatNo").value=rec.seatNo;
    $("#editStudentName").value=rec.name;
    $("#editRecordError").textContent="";
    $("#editAccountWarning").textContent=
      "🔒 學生端已無法自行修改班級、座號與姓名，只有教師可在此更正。";
    $("#editRecordDialog").showModal();
  }

  function validEditFields(className,seatNo,name){
    if(!/^[1-9][0-9]{2}$/.test(className)) return "班級請輸入 3 位數，例如 701、802、910。";
    if(!/^(?:[1-9]|[1-9][0-9])$/.test(seatNo)) return "座號請輸入 1～99。";
    if(name.length<2||name.length>20||!/^[㐀-鿿 A-Za-z·・．'’-]+$/.test(name))
      return "姓名請輸入 2～20 個中文字或英文字母。";
    return "";
  }

  async function seatConflict(className,seatNo,excludeId){
    const {collection,query,where,getDocs}=mods.fs;
    const q=query(
      collection(db,"students"),
      where("className","==",String(className)),
      where("seatNo","==",String(seatNo))
    );
    const snap=await getDocs(q);
    return snap.docs.some(d=>d.id!==excludeId);
  }

  async function saveEditedRecord(){
    const docid=$("#editDocId").value;
    const originalClass=$("#editOriginalClass").value;
    const className=$("#editClassName").value.trim();
    const seatNo=String(Number($("#editSeatNo").value.trim()||0));
    const name=$("#editStudentName").value.trim();
    const err=$("#editRecordError");

    const msg=validEditFields(className,seatNo,name);
    if(msg){err.textContent=msg;return;}

    if(!canManageClass(originalClass) || !canManageClass(className)){
      err.textContent="只能把學生資料維護在你被授權的班級範圍內。";
      return;
    }

    try{
      err.textContent="正在檢查班級與座號…";
      if(await seatConflict(className,seatNo,docid)){
        err.textContent=`${className} 班 ${seatNo} 號已經有其他學生紀錄。`;
        return;
      }

      const ok=confirm(`確定儲存學生資料更正？\n\n${originalClass} 班 → ${className} 班\n座號：${seatNo}\n姓名：${name}`);
      if(!ok){err.textContent="";return;}

      err.textContent="正在儲存…";
      await mods.fs.updateDoc(mods.fs.doc(db,"students",docid),{
        className,seatNo,name,
        updatedAt:mods.fs.serverTimestamp()
      });
      $("#editRecordDialog").close();
      $("#studentManageDialog").close();
      await loadRows();
    }catch(e){
      err.textContent="儲存失敗："+(e?.code||e?.message||"未知錯誤");
    }
  }

  async function resetStudentProgress(rec){
    if(!rec)return;
    if(!canManageClass(rec.className)){
      alert("你沒有重設此班級學生進度的權限。");
      return;
    }
    const typed=prompt(`這會把 ${rec.className} 班 ${rec.seatNo} 號 ${rec.name} 的 Python 進度歸零。\n\n請輸入「重設」兩個字確認：`);
    if(typed!=="重設")return;

    try{
      $("#manageDeleteStatus").textContent="正在重設進度…";
      await mods.fs.updateDoc(mods.fs.doc(db,"students",rec.id),{
        stars:0,
        score:0,
        progress:{},
        completed:false,
        certificateUnlocked:false,
        currentStation:"P1",
        currentChallenge:1,
        updatedAt:mods.fs.serverTimestamp()
      });
      $("#studentManageDialog").close();
      await loadRows();
    }catch(e){
      $("#manageDeleteStatus").textContent="";
      alert("重設失敗："+(e?.code||e?.message||"未知錯誤"));
    }
  }

  async function apiPost(path,payload){
    const endpoint=String(window.COURSE116_PASSWORD_RESET_URL||"").trim();
    if(!endpoint)throw Error("尚未設定後端網址");
    const user=auth?.currentUser;
    if(!user)throw Error("教師登入已失效，請重新登入教師端。");
    const idToken=await user.getIdToken(true);
    const res=await fetch(endpoint.replace(/\/$/,"")+path,{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+idToken},
      body:JSON.stringify(payload||{})
    });
    let data={};try{data=await res.json();}catch(e){}
    if(!res.ok||!data.ok){
      const code=String(data.error||data.message||`HTTP_${res.status}`);
      if(res.status===404 && code.includes("NOT_FOUND")){
        let workerHost="";
        try{workerHost=new URL(endpoint).origin;}catch(_){workerHost="後端網址格式有誤";}
        throw Error(`Worker 路由查無結果（HTTP 404 / ${code}）。檢查請求：${workerHost}${path}。請在 Cloudflare 確認此網址對應目前部署的 Worker，以及該 Worker 包含此 API；這不代表學生 UID 不存在。`);
      }
      throw Error(`後端 HTTP ${res.status}：${code}`);
    }
    return data;
  }

  async function deleteStudentRecord(data){
    const className=String(data.class||"");
    if(!canManageClass(className)){
      alert("你沒有刪除此班級資料的權限。");
      return;
    }
    const ok=confirm(`確定要把 ${className} 班 ${data.seat} 號 ${data.name} 移到回收桶嗎？`);
    if(!ok)return;
    const uid=String(data.docid||"");
    try{
      $("#manageDeleteStatus").textContent="正在移到回收桶…";
      const studentRef=mods.fs.doc(db,"students",uid);
      const snap=await mods.fs.getDoc(studentRef);
      if(!snap.exists())throw Error("找不到學生資料。");
      const rec=snap.data()||{};
      if(!canManageClass(rec.className))throw Error("你沒有維護此班級的權限。");
      await mods.fs.setDoc(mods.fs.doc(db,"deletedStudents",uid),{
        ...rec,
        _deletedAt:mods.fs.serverTimestamp(),
        _deletedBy:auth.currentUser?.uid||"",
        _deletedUid:uid
      });
      await mods.fs.deleteDoc(studentRef);
      $("#studentManageDialog").close();
      await loadRows();
      alert(`${className} 班 ${data.seat} 號 ${data.name} 已移到回收桶。`);
    }catch(e){
      $("#manageDeleteStatus").textContent="";
      alert("移到回收桶失敗："+(e?.message||"未知錯誤"));
    }
  }

  async function loadTrashRows(){
    const out=[];
    if(isAdmin()){
      const snap=await mods.fs.getDocs(mods.fs.collection(db,"deletedStudents"));
      snap.forEach(d=>out.push({id:d.id,...d.data()}));
    }else{
      for(const cls of allowedClasses()){
        const q=mods.fs.query(mods.fs.collection(db,"deletedStudents"),mods.fs.where("className","==",String(cls)));
        const snap=await mods.fs.getDocs(q);
        snap.forEach(d=>out.push({id:d.id,...d.data()}));
      }
    }
    return out.sort((a,b)=>(String(a.className||"")+String(a.seatNo||"")).localeCompare(String(b.className||"")+String(b.seatNo||""),"zh-Hant"));
  }

  async function openTrash(){
    $("#trashDialog").showModal();
    $("#trashStatus").textContent="讀取回收桶…";$("#trashList").innerHTML="";
    try{
      const rows=await loadTrashRows();
      $("#trashStatus").textContent=rows.length?`共 ${rows.length} 筆可復原紀錄。`:"回收桶目前是空的。";
      $("#trashList").innerHTML=rows.map(r=>`<div class="trashCard"><div class="row"><b>${esc(r.className)} 班 ${esc(r.seatNo)} 號｜${esc(r.name)}</b><span>⭐ ${Number(r.stars||0)}</span></div><div class="meta">刪除時間：${esc(fmtTime(r._deletedAt)||"—")}</div><div class="actions"><button class="restoreTrashBtn soft" data-uid="${esc(r.id)}" type="button">↩️ 一鍵復原</button><button class="purgeTrashBtn danger" data-uid="${esc(r.id)}" data-label="${esc(r.className)} 班 ${esc(r.seatNo)} 號 ${esc(r.name)}" type="button">永久刪除</button></div></div>`).join("");
      $("#trashList").querySelectorAll(".restoreTrashBtn").forEach(b=>b.onclick=()=>restoreTrashStudent(b.dataset.uid));
      $("#trashList").querySelectorAll(".purgeTrashBtn").forEach(b=>b.onclick=()=>purgeTrashStudent(b.dataset.uid,b.dataset.label));
    }catch(e){$("#trashStatus").textContent="讀取失敗："+(e?.message||"未知錯誤");}
  }

  async function restoreTrashStudent(uid){
    try{
      $("#trashStatus").textContent="正在復原學生…";
      const trashRef=mods.fs.doc(db,"deletedStudents",String(uid||""));
      const snap=await mods.fs.getDoc(trashRef);
      if(!snap.exists())throw Error("找不到這筆資料。");
      const rec={...snap.data()};
      if(!canManageClass(rec.className))throw Error("你沒有維護此班級的權限。");
      delete rec._deletedAt;delete rec._deletedBy;delete rec._deletedUid;
      await mods.fs.setDoc(mods.fs.doc(db,"students",String(uid||"")),rec);
      await mods.fs.deleteDoc(trashRef);
      $("#trashStatus").textContent="✅ 已復原學生。";
      await openTrash();await loadRows();
    }catch(e){$("#trashStatus").textContent="復原失敗："+(e?.message||"未知錯誤");}
  }

  async function purgeTrashStudent(uid,label){
    const ok=confirm(`確定要永久刪除 ${label} 嗎？`);
    if(!ok)return;
    try{
      $("#trashStatus").textContent="正在永久刪除…";
      await apiPost("/permanently-delete-student",{studentUid:String(uid||"")});
      await openTrash();
    }catch(e){$("#trashStatus").textContent="永久刪除失敗："+(e?.message||"未知錯誤");}
  }

  function buildClassFilter(){
    const old=$("#classFilter").value;
    let classes;
    if(isAdmin()){
      classes=[...new Set(currentRows.map(r=>String(r.className||"")).filter(Boolean))].sort();
    }else{
      classes=allowedClasses();
    }
    $("#classFilter").innerHTML='<option value="">全部授權班級</option>'+classes.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("");
    if(classes.includes(old)) $("#classFilter").value=old;
  }

  function renderTeacherIdentity(){
    const label=$("#teacherIdentity");
    if(!label)return;
    if(isAdmin()){
      label.textContent=`管理者｜可查看全部班級`;
      return;
    }
    const classes=allowedClasses();
    const name=teacherProfile?.displayName||"教師";
    label.textContent=`${name}｜授權班級：${classes.length?classes.join("、"):"尚未設定"}`;
  }

  async function loadTeacherProfile(uid){
    const snap=await mods.fs.getDoc(mods.fs.doc(db,"teachers",uid));
    if(!snap.exists()) return null;
    return {uid,...snap.data()};
  }

  async function queryClass(className,fresh=false){
    const {collection,query,where,getDocs}=mods.fs;
    const q=query(collection(db,"students"),where("className","==",String(className)));
    const snap=await (fresh===true?mods.fs.getDocsFromServer(q):getDocs(q));
    return snap.docs.map(d=>({id:d.id,...d.data()}));
  }

  // 只讀取舊站的 midtermStudents。只以完全相同 UID 自動比對；不跨 UID 合併。
  async function readLegacyKnowledge(fresh=false){
    try{
      const f=mods.fs, col=f.collection(db,"midtermStudents");
      let docs=[];
      if(isAdmin()){
        const snap=await (fresh===true?f.getDocsFromServer(col):f.getDocs(col));docs=snap.docs;
      }else{
        const cls=allowedClasses();
        for(const c of cls){
          const q=f.query(col,f.where("className","==",String(c)));
          const snap=await (fresh===true?f.getDocsFromServer(q):f.getDocs(q));docs.push(...snap.docs);
        }
      }
      legacyKnowledgeDocs=docs.map(d=>({id:d.id,...d.data()}));
      legacyKnowledgeError="";
      const byUID=new Map(legacyKnowledgeDocs.map(d=>[d.id,d]));
      // v16.75：舊站與主站 UID 可能不同，僅在完整身分一致且來源唯一時，
      // 在教師端顯示「舊站候選星數」；不更動任何 Firebase 紀錄。
      const ident=x=>`${String(x.className||'').trim()}::${parseInt(String(x.seatNo||''),10)||String(x.seatNo||'').trim()}::${String(x.name||'').trim()}`;
      const legacyByIdentity=new Map();
      legacyKnowledgeDocs.forEach(old=>{
        const key=ident(old);
        const arr=legacyByIdentity.get(key)||[];
        arr.push(old);legacyByIdentity.set(key,arr);
      });
      currentRows.forEach(row=>{
        const sources=row.sourceRecords||[row];
        sources.forEach(rec=>{
          delete rec._legacyKnowledge;
          delete rec._legacyCrossUID;
          const direct=byUID.get(rec.id);
          if(direct && ident(direct)===ident(rec)){
            rec._legacyKnowledge=direct;
          }else{
            const matches=legacyByIdentity.get(ident(rec))||[];
            if(matches.length===1){
              rec._legacyKnowledge=matches[0];
              rec._legacyCrossUID=String(matches[0].id)!==String(rec.id);
            }
          }
        });
        if(sources.some(rec=>rec._legacyCrossUID))row._legacyCrossUID=true;
      });
      return {ok:true,count:byUID.size};
    }catch(e){legacyKnowledgeDocs=[];legacyKnowledgeError=String(e?.code||e?.message||"未知錯誤");console.warn("舊站紀錄唯讀查詢失敗（不影響主站）",e);return {ok:false,error:legacyKnowledgeError};}
  }

  // v16.76：唯讀稽核，不以完成速度或沒有明細直接指控學生。
  function integrityAuditRows(){
    const cls=String($('#classFilter')?.value||'').trim();
    const rows=filtered();
    const units=currentTerm==='11602'?SECOND_UNITS:currentTerm==='year'?FIRST_UNITS.concat(SECOND_UNITS):FIRST_UNITS;
    return rows.flatMap(student=>units.map(unit=>{
      const info=getStudentUnitData(student,unit);
      const parts=getSubunitData(student,unit);
      const documented=parts.filter(p=>p.observed).length;
      const hasConflict=(student.sourceRecords||[]).length>1;
      const flags=[];
      if(info.stars>0 && documented===0)flags.push('有總星數，沒有逐關明細');
      if(info.stars===info.maxStars && documented<parts.length)flags.push('滿星但逐關證據不完整');
      if(hasConflict)flags.push('同名多 UID，需核對來源');
      return {cls:student.className,seat:student.seatNo,name:student.name,
        unit:UNIT_CONFIG[unit]?.name||unit,stars:info.stars,max:info.maxStars,
        documented,total:parts.length,flags};
    })).filter(x=>x.flags.length);
  }
  function openIntegrityAudit(){
    const all=integrityAuditRows();
    const dlg=document.createElement('dialog');
    dlg.style.cssText='max-width:min(980px,96vw);max-height:85vh;overflow:auto;border:1px solid #b8c7df;border-radius:14px;padding:22px';
    const rows=all.slice(0,200);
    dlg.innerHTML=`<h2>🔎 星星紀錄完整性稽核</h2><p>本次列出 ${all.length} 筆需要核對的單元紀錄。<strong>這些標記不能證明作弊</strong>，也可能來自舊版資料、跨 UID 或同步失敗。</p>
    <p>只讀取目前教師已授權的班級；不更動學生星星。</p>
    <div style="overflow:auto;max-height:50vh"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th>班級</th><th>座號</th><th>姓名</th><th>單元</th><th>星數</th><th>可見逐關</th><th>待核對原因</th></tr></thead><tbody>
    ${rows.map(x=>`<tr>${[x.cls,x.seat,x.name,x.unit,`${x.stars}/${x.max}`,`${x.documented}/${x.total}`,x.flags.join('、')].map(v=>`<td style="border-top:1px solid #ddd;padding:6px">${esc(v)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div><p style="font-size:12px">最多先顯示 200 筆，下載可包含全部紀錄。</p>
    <button type="button" id="integrityCsvBtn">下載待核對 CSV</button> <button type="button" id="integrityCloseBtn">關閉</button>`;
    document.body.appendChild(dlg);dlg.showModal();
    dlg.querySelector('#integrityCloseBtn').onclick=()=>dlg.close();
    dlg.addEventListener('close',()=>dlg.remove());
    dlg.querySelector('#integrityCsvBtn').onclick=()=>{
      const header=['班級','座號','姓名','單元','星星','滿分','已見逐關','逐關總數','待核對原因'];
      const lines=[header,...all.map(x=>[x.cls,x.seat,x.name,x.unit,x.stars,x.max,x.documented,x.total,x.flags.join('；')])];
      const csv='\ufeff'+lines.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
      const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));link.download='116course_星星稽核_待核對.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    };
  }
  function installIntegrityAuditButton(){
    if(document.querySelector('#integrityAuditBtn'))return;
    const refresh=document.querySelector('#refreshBtn');if(!refresh)return;
    const btn=document.createElement('button');btn.id='integrityAuditBtn';btn.type='button';btn.textContent='🔎 成績可信度稽核';btn.style.marginLeft='8px';
    refresh.insertAdjacentElement('afterend',btn);btn.addEventListener('click',openIntegrityAudit);
  }

  async function loadRows(fresh=false){
    $("#dbStatus").textContent="讀取資料中…";
    try{
      if(isAdmin()){
        const col=mods.fs.collection(db,"students");
        const snap=await (fresh===true?mods.fs.getDocsFromServer(col):mods.fs.getDocs(col));
        currentRows=snap.docs.map(d=>({id:d.id,...d.data()}));
      }else{
        const classes=allowedClasses();
        if(!classes.length){
          currentRows=[];
          $("#dbStatus").textContent="這個教師帳號尚未分配任何班級";
          buildClassFilter();
          render();
          return;
        }
        const result=await Promise.all(classes.map(c=>queryClass(c,fresh)));
        const seen=new Map();
        result.flat().forEach(r=>seen.set(r.id,r));
        currentRows=[...seen.values()];
      }
      currentRows=mergeDuplicateStudents(currentRows);
      const legacyStatus=await readLegacyKnowledge(fresh);
      buildClassFilter();
      render();
      $("#dbStatus").textContent=`最後更新：${new Date().toLocaleTimeString("zh-TW")}`;
    }catch(e){
      currentRows=[];
      render();
      $("#dbStatus").textContent="讀取失敗："+(e?.code||e?.message||"未知錯誤");
    }
  }

  function exportExcel(){
    const cls=$("#classFilter").value;
    if(!cls){alert("請先選擇一個班級。");return;}
    if(!isAdmin() && !allowedClasses().includes(cls)){alert("沒有權限。");return;}
    const rows=filtered();
    if(!rows.length){alert("目前沒有資料。");return;}

    const data=rows.map(r=>{
      const uData = getStudentUnitData(r, currentUnit);
      const cfgUnit = UNIT_CONFIG[currentUnit];
      const travel=currentUnit==='media'?travelForStudent(r):null;
      return {
        "學期":currentTerm==='11601'?'116-1 上學期':currentTerm==='11602'?'116-2 下學期':'116 全學年',
        "班級":r.className||"",
        "座號":Number(r.seatNo||0),
        "姓名":r.name||"",
        "單元":cfgUnit.name,
        "星星":uData.stars,
        "滿星數":uData.maxStars,
        "評分":uData.score,
        "完成狀態":uData.completed?"已完成":"進行中",
        "目前進度":uData.currentLevel,
        "最近更新":fmtTime(r.updatedAt),
        ...(currentUnit==='media'?{
          "旅拍技術檢測分數":travel?Number(travel.score):"未檢測",
          "旅拍85分技術達標":travel?(travel.passed?"達標":"未達標"):"未檢測",
          "評分來源":"學生瀏覽器技術檢測（未經伺服器核驗）",
          "影片秒數":travel?Number(travel.duration).toFixed(1):"",
          "影片解析度":travel?`${travel.width}×${travel.height}`:"",
          "檢測時間":travel?fmtTime(travel.checkedAt):"",
          ...Object.fromEntries([['長度','duration'],['解析度','resolution'],['比例','ratio'],['可解碼','playable'],['畫面變化','motion'],['曝光','light'],['檔案效率','bitrate']].map(([name,key])=>['旅拍_'+name+'得分',travel?.details?.[key]??'']))
        }:{}),
        ...Object.fromEntries(getSubunitData(r,currentUnit).map(x=>[x.label+(x.max===0?"狀態":"星數"),x.max===0?(x.complete?"完成":x.observed?"進行中":"待核對"):x.observed?x.stars:"待核對"]))
      };
    });

    const ws=XLSX.utils.json_to_sheet(data);
    const wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,ws,`${cls}班_${currentTerm}_${currentUnit}`.slice(0,31));
    XLSX.writeFile(wb,`學習進度_${cls}班_${currentTerm}_${currentUnit}.xlsx`);
  }

  // v18.77: one read-only export center. All workbooks keep sources separate.
  const SCORE_UNITS77=[
    ['unit1','上學期｜數位時代'],['python','上學期｜Python'],['unit3','上學期｜系統平臺'],
    ['aiot','上學期｜5016B 專題'],['extension','上學期｜跨章延伸'],['knowledge','上學期｜知識闖關'],
    ['filmPrep','上學期｜微電影企畫與 AI 提示詞'],['media','下學期｜多媒體'],
    ['network','下學期｜網路世界'],['data','下學期｜資料偵探'],['sheet','下學期｜試算表'],
    ['cipher','下學期｜密碼特務'],['arduino2','下學期｜5016B 2.0']
  ];
  const scoreSelect77=$("#scoreUnit77"),scoreStatus77=$("#scoreStatus77");
  if(scoreSelect77){
    for(const [key,name] of SCORE_UNITS77)scoreSelect77.add(new Option(name,key));
    scoreSelect77.add(new Option('微電影劇本｜總初評（簡明）','film'));
    scoreSelect77.add(new Option('微電影劇本｜詳細評分與正式成績','filmDetail'));
    scoreSelect77.add(new Option('舊版旅拍｜技術檢測','travel'));
  }
  const numeric77=v=>typeof v==='number'&&Number.isFinite(v)?v:'';
  const term77=k=>SECOND_UNITS.includes(k)?'116-2 下學期':'116-1 上學期';
  const error77=e=>e?.code?.includes('permission-denied')?'無讀取權限':e?.code?.includes('unavailable')?'連線失敗':'讀取失敗';
  const scoreBadge77=(data,error)=>error||(!data?'尚無紀錄':'已讀取');
  function parseAssessment77(newDoc,oldDoc){
    const newText=String(newDoc?.summary||'').trim();
    const legacy=String(oldDoc?.feedback||'').match(/【劇本初評】([\s\S]*?)【初評結束】/)?.[1]?.trim()||'';
    const text=newText||legacy;
    const first=text.split('\n')[0];
    const m=first.match(/初評\s*(\d+)\s*\/\s*100/);
    const value=m&&Number(m[1])<=100?Number(m[1]):'';
    const count=first.match(/已評\s*([123])\s*\/\s*3\s*幕/);
    const missing=[...new Set(Array.from(text.matchAll(/第\s*([123])\s*幕\s*[｜|]\s*(?:尚未讀到|尚無|缺稿|待補)/g),m=>m[1]))];
    const source=newText?'新版已發布初評':legacy?'舊版已發布初評':'尚無初評';
    const names=['劇情結構與連貫','人物與角色塑造','台詞與對話','創意與戲劇張力','場景與畫面表現','三場景分工完成度','時間與節奏','指定地點','拍攝可行性','用語與態度'];
    const parts={};for(const name of names){const x=text.match(new RegExp(name+'\\s*(\\d+)\\s*\\/\\s*\\d+'));parts['初評_'+name]=x?Number(x[1]):''}
    return {value,source,text,parts,completion:count?count[1]+'/3 幕，待補稿':missing.length?(3-missing.length)+'/3 幕，待補稿':text&&value!==''?'已評分':'待確認',time:newText?newDoc?.updatedAt:oldDoc?.updatedAt};
  }
  function rosterRows77(scope){
    return currentRows.filter(r=>scope.can(r.className)).sort((a,b)=>String(a.className).localeCompare(String(b.className),'zh',{numeric:true})||seatSort(a,b));
  }
  function unitRecord77(r,k){
    const u=getStudentUnitData(r,k);
    return {'學期':term77(k),'班級':String(r.className||''),'座號':String(r.seatNo||'').padStart(2,'0'),'姓名':r.name||'','單元':UNIT_CONFIG[k].name,'星星':u.stars,'滿星數':u.maxStars,'星星換算百分制':u.score,'完成狀態':u.completed?'已完成':u.stars?'進行中':'尚未開始／無星星紀錄','目前進度':u.currentLevel,'最近更新':fmtTime(r.updatedAt),...Object.fromEntries(getSubunitData(r,k).map(x=>[x.label+(x.max===0?'狀態':'星數'),x.max===0?(x.complete?'完成':x.observed?'進行中':'待核對'):x.observed?x.stars:'待核對']))};
  }
  function addScoreSheet77(wb,name,rows,emptyNote='目前沒有可讀取的紀錄'){
    const ws=XLSX.utils.json_to_sheet(rows.length?rows:[{'狀態':emptyNote}]);
    const keys=Object.keys(rows[0]||{'狀態':''});
    ws['!cols']=keys.map(k=>({wch:/回饋|建議|說明|讀取狀態|目前進度/.test(k)?42:/姓名|班級|座號|組別/.test(k)?12:Math.min(30,Math.max(12,k.length*2+3))}));
    if(ws['!ref'])ws['!autofilter']={ref:ws['!ref']};
    XLSX.utils.book_append_sheet(wb,ws,name.slice(0,31));
  }
  async function readScope77(scope,collectionName){
    const f=mods.fs,col=f.collection(db,collectionName);
    const qs=scope.selected?[f.query(col,f.where('className','==',scope.selected))]:scope.admin?[col]:scope.classes.map(c=>f.query(col,f.where('className','==',c)));
    const results=await Promise.allSettled(qs.map(q=>f.getDocsFromServer(q)));
    scope.check();
    return {docs:results.flatMap(r=>r.status==='fulfilled'?r.value.docs:[]).filter(d=>scope.can(d.data().className)),errors:results.filter(r=>r.status==='rejected').map(r=>error77(r.reason))};
  }
  async function readOne77(scope,collectionName,id){
    try{const snap=await mods.fs.getDocFromServer(mods.fs.doc(db,collectionName,id));scope.check();return {data:snap.exists()?snap.data():null,error:''}}
    catch(e){scope.check();return {data:null,error:error77(e)}}
  }
  // v18.78: show an individual script score even before participation has been graded.
  // A provisional group score is never written to Firestore or represented as a formal individual grade.
  function personalScriptScore78(grade,initial,seat){
    const g=numeric77(grade?.score),level=grade?.individualGrades?.[seat]||'';
    const personal=({A:20,B:16,C:12,D:8,E:4}[level]??'');
    const weighted=g===''?'':Math.round(g*.8);
    const formal=weighted===''||personal===''?'':weighted+personal;
    if(formal!=='')return {value:formal,source:'正式個人成績（小組80%＋個人20分）'+(grade?.status==='退回修改'?'・退回修改':''),formal,weighted,personal,level};
    if(g!=='')return {value:g,source:'暫用教師小組分數（個人參與未評）',formal,weighted,personal,level};
    if(initial!=='')return {value:initial,source:'暫用已發布小組劇本初評（個人正式成績未完成）',formal,weighted,personal,level};
    return {value:'',source:'尚無已發布初評或教師成績',formal,weighted,personal,level};
  }
  async function filmSheets77(wb,scope,rows,notes,mode='all'){
    const {docs,errors}=await readScope77(scope,'filmGroups');
    const groups=docs.filter(d=>d.data().members?.length).sort((a,b)=>String(a.data().className).localeCompare(String(b.data().className),'zh',{numeric:true})||Number(a.data().groupLabel)-Number(b.data().groupLabel));
    const bySeat=new Map();
    for(const r of rows){const key=String(r.className)+'/'+Number(r.seatNo),names=bySeat.get(key)||new Set();if(r.name)names.add(r.name);bySeat.set(key,names)}
    const groupRows=[],individualRows=[];let readIssues=0,scored=0;
    for(let i=0;i<groups.length;i+=5){
      const batch=groups.slice(i,i+5);
      const results=await Promise.all(batch.map(async doc=>{
        const g=doc.data();
        const skipped={data:null,error:''};
        const [assessment,feedback,grade=skipped,ai=skipped,submission=skipped]=await Promise.all((['film','summary'].includes(mode)?['filmScriptAssessments','filmScriptFeedback']:['filmScriptAssessments','filmScriptFeedback','filmScriptGrades','filmScriptAIReviews','filmScriptSubmissions']).map(c=>readOne77(scope,c,doc.id)));
        return {g,assessment,feedback,grade,ai,submission};
      }));
      scope.check();
      for(const {g,assessment,feedback,grade,ai,submission} of results){
        const p=parseAssessment77(assessment.data,feedback.data),t=grade.data||{},a=ai.data||{};
        const diagnostics=[['新版初評',assessment],['舊版回饋',feedback],['正式教師評分',grade],['正式AI評審',ai],['送審',submission]].filter(([,x])=>x.error).map(([k,x])=>k+'：'+x.error);
        if(diagnostics.length)readIssues++;
        if(p.value!==''||numeric77(t.score)!==''||numeric77(a.total)!=='')scored++;
        const initialStatus=p.value!==''?(p.completion.includes('待補稿')?p.completion:'已發布'):assessment.error||feedback.error?'初評未能確認':'尚無總初評';
        const base={'班級':String(g.className),'組別':String(g.groupLabel),'小組劇本總初評(100)':p.value,'初評狀態':initialStatus,'已發布劇本初評(100)':p.value,'初評來源':p.source,'幕次狀況':p.completion,'初評發布時間':fmtTime(p.time),...p.parts,'正式AI評審(100)':numeric77(a.total),'AI評審讀取狀態':scoreBadge77(ai.data,ai.error),'教師正式小組分數(100)':numeric77(t.score),'教師正式評分狀態':t.status||scoreBadge77(grade.data,grade.error),'教師正式評分時間':fmtTime(t.gradedAt),'送審狀態':submission.error||(!submission.data?'未送審':'已送審'),'讀取異常（不影響其他來源）':diagnostics.join('；'),'教師正式評分說明':t.feedback||''};
        groupRows.push(base);
        for(const m of g.members||[]){
          const seat=String(m.seatNo||'').padStart(2,'0'),names=bySeat.get(String(g.className)+'/'+Number(seat));
          const name=names?.size===1?[...names][0]:names?.size>1?'姓名待核對':m.name||'';
          const individual=personalScriptScore78(t,p.value,seat);
          individualRows.push({'班級':base['班級'],'組別':base['組別'],'座號':seat,'姓名':name,'小組劇本總初評(100)':p.value,'初評狀態':initialStatus,'身分':Number(m.seatNo)===Number(g.leaderSeatNo)||(!g.leaderSeatNo&&m.isLeader)?'組長':'組員','個人劇本總分(100)':individual.value,'個人劇本總分來源':individual.source,'已發布劇本初評(100)':p.value,'初評來源':p.source,'幕次狀況':p.completion,'正式AI評審(100)':numeric77(a.total),'教師正式小組分數(100)':numeric77(t.score),'小組加權80分':individual.weighted,'個人等第':individual.level,'個人20分':individual.personal,'正式個人總分(100)':individual.formal,'讀取異常':diagnostics.join('；')});
        }
      }
      scoreStatus77.textContent='正在讀取微電影 '+Math.min(i+batch.length,groups.length)+' / '+groups.length+' 組…';
    }
    individualRows.sort((a,b)=>String(a['班級']).localeCompare(String(b['班級']),'zh',{numeric:true})||Number(a['座號'])-Number(b['座號'])||Number(a['組別'])-Number(b['組別']));
    const groupSimple=groupRows.map(r=>({'班級':r['班級'],'組別':r['組別'],'小組劇本總初評(100)':r['小組劇本總初評(100)'],'初評狀態':r['初評狀態']}));
    const individualSimple=individualRows.map(r=>({'班級':r['班級'],'座號':r['座號'],'姓名':r['姓名'],'組別':r['組別'],'小組劇本總初評(100)':r['小組劇本總初評(100)'],'初評狀態':r['初評狀態']}));
    if(mode!=='summary'){
      addScoreSheet77(wb,'小組劇本總初評',groupSimple,errors.length?'小組資料無法完整讀取':'尚無小組');
      addScoreSheet77(wb,'學生劇本初評',individualSimple,errors.length?'小組資料無法完整讀取':'尚無組員');
    }
    if(mode==='filmDetail'){
      addScoreSheet77(wb,'劇本小組評分明細',groupRows,errors.length?'小組資料無法完整讀取':'尚無小組');
      addScoreSheet77(wb,'劇本正式個人成績',individualRows,errors.length?'小組資料無法完整讀取':'尚無組員');
    }
    notes.push({'項目':'微電影劇本','結果':groups.length+' 組，'+scored+' 組有可讀分數','說明':(errors.length?'部分班級讀取失敗；':'')+(readIssues?readIssues+' 組有至少一項來源未能讀取；':'')+'個人劇本總分優先採正式個人總分；尚未完成個人參與評分時，暫用教師小組分數或已發布小組初評，並標示來源。正式個人總分仍須小組80%與個人20分皆已評。未評分及讀取失敗不補零。'});
    return individualRows;
  }
  async function travelSheet77(wb,scope,notes){
    const {docs,errors}=await readScope77(scope,'travelAutoChecks');
    const rows=docs.map(d=>d.data()).sort((a,b)=>String(a.className).localeCompare(String(b.className))||Number(a.seatNo)-Number(b.seatNo)).map(r=>({'班級':String(r.className),'座號':String(r.seatNo||'').padStart(2,'0'),'姓名':r.name||'','技術檢測分數':numeric77(r.score),'85分技術達標':r.passed===true?'達標':r.passed===false?'未達標':'未確認','影片秒數':numeric77(r.duration),'解析度':r.width&&r.height?r.width+'×'+r.height:'','評分版本':r.gradingVersion||'舊版','檢測時間':fmtTime(r.checkedAt),'來源':'學生端技術檢測（未經伺服器核驗）'}));
    addScoreSheet77(wb,'舊旅拍技術檢測',rows,errors.length?'資料讀取失敗':'尚無技術檢測紀錄');
    notes.push({'項目':'舊版旅拍','結果':rows.length+' 筆','說明':errors.length?'有班級讀取失敗，僅匯出可讀資料。':'歷史技術檢測非正式作品評分。'});
  }
  let exporting77=false;
  async function exportCenter77(kind){
    if(exporting77||!scoreStatus77)return;
    if(!window.XLSX){scoreStatus77.textContent='Excel 元件未載入，請重新整理後再試。';return}
    const owner=auth?.currentUser?.uid,selected=$("#classFilter").value;
    if(!owner||!teacherProfile){scoreStatus77.textContent='請先登入教師帳號。';return}
    exporting77=true;const buttons=[$("#scoreExport77"),$("#scoreFirst81"),$("#scoreSecond81")].filter(Boolean);buttons.forEach(b=>b.disabled=true);
    try{
      const p=await mods.fs.getDocFromServer(mods.fs.doc(db,'teachers',owner));
      const profile=p.data(),admin=profile?.role==='admin',classes=Array.isArray(profile?.classes)?profile.classes.map(String):[];
      if(!p.exists()||(!admin&&profile?.role!=='teacher')||(selected&&!admin&&!classes.includes(selected)))throw Error('沒有此班級的教師權限');
      const scope={selected,admin,classes,can:c=>(!selected||String(c)===selected)&&(admin||classes.includes(String(c))),check:()=>{if(auth?.currentUser?.uid!==owner||$("#classFilter").value!==selected)throw Error('登入或班級已變更，請重新下載。')}};
      scope.check();
      const wb=XLSX.utils.book_new(),notes=[];
      const semester=kind==='first'?'11601':kind==='second'?'11602':null;
      const unitKeys=semester==='11601'?SCORE_UNITS77.filter(([k])=>!SECOND_UNITS.includes(k)).map(([k])=>k):semester==='11602'?SCORE_UNITS77.filter(([k])=>SECOND_UNITS.includes(k)).map(([k])=>k):kind==='all'?SCORE_UNITS77.map(([k])=>k):SCORE_UNITS77.some(([k])=>k===kind)?[kind]:[];
      const summaryMode=!!semester||kind==='all'||unitKeys.length>0;
      const includeFilm=kind==='first'||kind==='all';
      const wantFilm=includeFilm||kind==='film'||kind==='filmDetail';
      let rows=rosterRows77(scope),overviewRows=null,activeColumns=[],zeroColumns=[],warnings=[];
      const ident=r=>String(r['班級'])+'/'+Number(r['座號']);
      if(summaryMode){
        scoreStatus77.textContent='正在更新各單元學習紀錄…';
        await loadRows(true);scope.check();
        rows=rosterRows77(scope);
        if($("#dbStatus").textContent.startsWith('讀取失敗'))throw Error('學習成績讀取失敗，未將讀取失敗視為零分。請重新整理後再下載。');
        if(!rows.length)throw Error('目前沒有可匯出的學生資料。');
        overviewRows=rows.map(r=>({'班級':String(r.className),'座號':String(r.seatNo||'').padStart(2,'0'),'姓名':r.name||''}));
        for(const [k,label] of SCORE_UNITS77.filter(([k])=>unitKeys.includes(k))){
          const title=label.replace(/^上學期｜|^下學期｜/,'')+'總分(100)';
          const scores=rows.map(r=>getStudentUnitData(r,k).score);
          if(scores.some(v=>typeof v==='number'&&Number.isFinite(v)&&v>0)){
            activeColumns.push(title);
            overviewRows.forEach((r,i)=>r[title]=numeric77(scores[i]));
          }else zeroColumns.push(title);
        }
        if(unitKeys.includes('knowledge')&&legacyKnowledgeError)warnings.push('知識闖關舊站讀取異常，請核對該單元。');
      }
      let filmRows=[];
      if(wantFilm)filmRows=await filmSheets77(wb,scope,rows,notes,includeFilm?'summary':kind);
      if(overviewRows){
        if(includeFilm){
          const matched=new Map(),count=new Map();
          for(const f of filmRows){const key=ident(f),list=matched.get(key)||[];list.push(f);matched.set(key,list)}
          for(const r of overviewRows)count.set(ident(r),(count.get(ident(r))||0)+1);
          const values=overviewRows.map(r=>{
            const list=matched.get(ident(r))||[];
            return list.length===1&&count.get(ident(r))===1?list[0]['小組劇本總初評(100)']:'';
          });
          const title='微電影劇本總初評(100)';
          if(values.some(v=>typeof v==='number'&&Number.isFinite(v)&&v>0)){
            activeColumns.push(title);
            overviewRows.forEach((r,i)=>r[title]=numeric77(values[i]));
          }else zeroColumns.push(title);
          if(overviewRows.some(r=>(matched.get(ident(r))||[]).length>1||count.get(ident(r))>1))warnings.push('部分班級座號重複，未自動配對劇本分數。');
          if(notes.some(n=>/讀取失敗|未能讀取/.test(String(n['說明']))))warnings.push('部分劇本資料未能讀取，請核對。');
        }
        scope.check();
        if(!activeColumns.length)throw Error('所選範圍沒有非零單元總分，未產生空白成績表。'+warnings.join(' '));
        // v18.81: consistent score columns across the requested classes, one worksheet per class.
        const groupsByClass=new Map();
        for(const r of overviewRows){
          const cls=r['班級'];
          if(!groupsByClass.has(cls))groupsByClass.set(cls,[]);
          groupsByClass.get(cls).push(r);
        }
        for(const [cls,classRows] of groupsByClass){
          const base=(cls+'班').replace(/[\[\]:*?\/\\]/g,'_').slice(0,31)||'班級';
          let sheetName=base,n=2;
          while(wb.SheetNames.includes(sheetName)){const suffix='_'+n++;sheetName=base.slice(0,31-suffix.length)+suffix;}
          addScoreSheet77(wb,sheetName,classRows);
        }
      }
      if(kind==='travel')await travelSheet77(wb,scope,notes);
      scope.check();
      if(!summaryMode&&(kind!=='film'||notes.some(n=>String(n['說明']).includes('部分班級讀取失敗'))||!wb.SheetNames?.length))addScoreSheet77(wb,'匯出說明',notes);
      const filename='116_成績_'+(selected?selected+'班':'全部授權班級')+'_'+(kind==='first'?'116-1_上學期各單元總分':kind==='second'?'116-2_下學期各單元總分':kind==='all'?'各單元總表':kind==='film'?'小組劇本總初評':kind==='filmDetail'?'微電影詳細評分':kind==='travel'?'舊旅拍':UNIT_CONFIG[kind]?.name||kind)+'.xlsx';
      XLSX.writeFile(wb,filename.replace(/[/\\:*?"<>|]/g,'_'));
      scoreStatus77.textContent=summaryMode?'已下載 '+filename+'：'+wb.SheetNames.length+' 個班級分頁，'+activeColumns.length+' 個非零單元，已略過 '+zeroColumns.length+' 個全零或無分數單元。'+warnings.join(' '):'已下載 '+filename+'。未有總初評者保留空白，請查看初評狀態。';
    }catch(e){scoreStatus77.textContent='無法下載：'+(e.message||error77(e));}
    finally{exporting77=false;buttons.forEach(b=>b.disabled=false)}
  }
  if(scoreSelect77){
    $("#scoreExport77").onclick=()=>exportCenter77(scoreSelect77.value);
    $("#scoreFirst81").onclick=()=>exportCenter77('first');
    $("#scoreSecond81").onclick=()=>exportCenter77('second');
    window.courseScoreExport77=(kind)=>{document.querySelector('[data-work="scores"]')?.click();scoreSelect77.value=kind;return exportCenter77(kind)};
  }

  async function init(){
    if(!configured()){
      $("#loginError").textContent="尚未設定 Firebase。";
      $("#loginBtn").disabled=true;
      return;
    }

    try{
      const [appMod,authMod,fsMod]=await Promise.all([
        import("https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js"),
        import("https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js")
      ]);

      const app=appMod.initializeApp(cfg);
      auth=authMod.getAuth(app);
      db=fsMod.getFirestore(app);
      mods={auth:authMod,fs:fsMod};

      // 目前 HTML 使用 moduleTab/data-module，不能再綁定不存在的 unitTabBtn。
      document.querySelectorAll(".moduleTab[data-module]").forEach(btn=>{
        btn.addEventListener("click",()=>{
          const target=TAB_TO_UNIT[btn.dataset.module];
          if(!target)return;
          currentUnit=target;
          render();
        });
      });
      document.querySelectorAll('[data-teacher-term]').forEach(btn=>{
        btn.addEventListener('click',()=>{
          const term=btn.dataset.teacherTerm;
          if(!['11601','11602','year'].includes(term))return;
          currentTerm=term;
          currentUnit=term==='11601'?'unit1':term==='11602'?'media':'year';
          render();
        });
      });

      authMod.onAuthStateChanged(auth,async user=>{
        if(!user){
          teacherProfile=null;
          currentRows=[];
          $("#loginCard").classList.remove("hidden");
          $("#dashboard").classList.add("hidden");
          $("#logoutBtn").classList.add("hidden");
          return;
        }

        const profile=await loadTeacherProfile(user.uid);
        if(profile && (profile.role==="teacher" || profile.role==="admin")){
          teacherProfile=profile;
          $("#loginCard").classList.add("hidden");
          $("#dashboard").classList.remove("hidden");
          $("#logoutBtn").classList.remove("hidden");
          renderTeacherIdentity();
          installIntegrityAuditButton();
          await loadRows();
        }else{
          $("#loginError").textContent="這個帳號尚未被設定為教師或管理者。";
          await authMod.signOut(auth);
        }
      });

    }catch(e){
      $("#loginError").textContent="Firebase 初始化失敗："+e.message;
    }
  }

  $("#loginBtn").onclick=async()=>{
    $("#loginError").textContent="";
    try{
      await mods.auth.signInWithEmailAndPassword(auth,$("#email").value.trim(),$("#password").value);
    }catch(e){
      $("#loginError").textContent="登入失敗，請確認 Email、密碼與教師權限。";
    }
  };

  $("#logoutBtn").onclick=()=>mods.auth.signOut(auth);
  $("#refreshBtn").onclick=loadRows;
  $("#classFilter").onchange=render;
  $("#exportBtn").onclick=exportExcel;
  $("#closeManageBtn").onclick=()=>{
    $("#manageDeleteStatus").textContent="";
    $("#studentManageDialog").close();
  };
  $("#closeDetailBtn").onclick=()=>$("#progressDetailDialog").close();
  $("#closeEditBtn").onclick=()=>$("#editRecordDialog").close();
  $("#saveEditBtn").onclick=saveEditedRecord;
  $("#closeAccountBtn").onclick=()=>$("#accountDialog").close();
  $("#copyUidBtn").onclick=()=>copyText($("#accountUid").textContent," UID");
  $("#copyEmailBtn").onclick=()=>copyText($("#accountEmail").textContent,"學習帳號");
  $("#copyTempPasswordBtn").onclick=()=>copyText($("#tempPasswordValue").textContent,"臨時密碼");
  $("#resetPasswordBtn").onclick=resetStudentPassword;
  $("#inspectAuthBtn").onclick=inspectStudentAuth;
  $("#trashStudentBtn").onclick=openTrash;
  $("#closeTrashBtn").onclick=()=>$("#trashDialog").close();

  init();
})();
