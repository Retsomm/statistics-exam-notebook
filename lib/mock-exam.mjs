import {scoreQuestions,questionPoints} from './scoring.mjs';
export const MOCK_DURATION=60*60*1000;
const shuffle=(items,random)=>{const out=[...items];for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;};
// Passage identity includes the source paper, so equal texts in different years
// never accidentally combine into one oversized group. Works before/after reflow.
const passageKey=q=>JSON.stringify([q.examId,(q.passage||'').replace(/\s+/g,' ').trim()]);
// Combine shared passages and explicit preceding-question dependencies transitively.
export function buildQuestionBlocks(questions){
 const ordered=[...questions].sort((a,b)=>a.examId.localeCompare(b.examId)||a.number-b.number);
 const parent=new Map(ordered.map(q=>[q.id,q.id])),byNumber=new Map(ordered.map(q=>[`${q.examId}:${q.number}`,q]));
 const root=id=>{let r=id;while(parent.get(r)!==r)r=parent.get(r);while(id!==r){const next=parent.get(id);parent.set(id,r);id=next;}return r;};
 const join=(a,b)=>{parent.set(root(a),root(b));},passages=new Map();
 for(const q of ordered){
  if(q.passage?.trim()){const key=passageKey(q);if(passages.has(key))join(q.id,passages.get(key));else passages.set(key,q.id);}
  const refs=(q.stem||'').replace(/\s+/g,'').matchAll(/(?:承)?(?:上|前)([一二兩两三四五六七八九十\d]*)題/g);
  for(const ref of refs){const count=Number(ref[1])||({一:1,二:2,兩:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10}[ref[1]])||1;
   for(let offset=1;offset<=count;offset++){const previous=byNumber.get(`${q.examId}:${q.number-offset}`);if(!previous)throw Error(`題組缺少前題：${q.id}`);join(q.id,previous.id);}
  }
 }
 const blocks=new Map();for(const q of ordered){const key=root(q.id);if(!blocks.has(key))blocks.set(key,[]);blocks.get(key).push(q);}return [...blocks.values()];
}
function availableBlocks(questions,seen,random){
 return shuffle(buildQuestionBlocks(questions).filter(block=>block.some(q=>!seen.has(q.id))),random);
}
function drawRemaining(questions,limit,seen,random,order=()=>0){
 const blocks=availableBlocks(questions,seen,random);
 const selected=selectBlocks(blocks,[limit],seen,()=>0,true);
 return selected.sort((a,b)=>order(a[0])-order(b[0])).flat();
}
function selectBlocks(blocks,limits,seen,category,allowShort=false){
 const states=new Map();
 states.set(limits.map(()=>0).join(','),{counts:limits.map(()=>0),unseen:0,selected:[]});
 for(const block of blocks){
  const cost=limits.map((_,i)=>block.filter(q=>category(q)===i).length),unseen=block.filter(q=>!seen.has(q.id)).length;
  for(const prior of [...states.values()]){
   const counts=prior.counts.map((n,i)=>n+cost[i]);if(counts.some((n,i)=>n>limits[i]))continue;
   const key=counts.join(','),score=prior.unseen+unseen;
   if(!states.has(key)||score>states.get(key).unseen)states.set(key,{counts,unseen:score,selected:[...prior.selected,block]});
  }
 }
 const exact=states.get(limits.join(','));
 const best=exact||(allowShort?[...states.values()].reduce((a,b)=>a.counts[0]>=b.counts[0]?a:b):undefined);
 return best?.selected.sort((a,b)=>category(a[0])-category(b[0]));
}
function cycleCoverage(pool,subjectIndex,runs){
 const known=new Set(pool.map(q=>q.id)),seen=new Set();
 const papers=runs.flatMap(run=>run.papers.filter(p=>p.subjectIndex===subjectIndex&&p.startedAt)
  .map(paper=>({paper,order:paper.startedAt,id:run.id||''})))
  .sort((a,b)=>a.order.localeCompare(b.order)||a.id.localeCompare(b.id));
 for(const {paper} of papers){
  if(seen.size===known.size)seen.clear();
  for(const id of paper.ids)if(known.has(id))seen.add(id);
 }
 if(seen.size===known.size)seen.clear();
 return seen;
}
function drawChinese(pool,template,seen,random){
 const blocks=availableBlocks(pool,seen,random);
 const category=q=>q.multi?1:0;
 const quotas=[template.filter(q=>!q.multi).length,template.filter(q=>q.multi).length];
 let selected=selectBlocks(blocks,quotas,seen,category);
 if(!selected){
  // Use the remaining question types, targeting 100 raw points without splitting passages.
  const byPoints=new Map([[0,[]]]);
  for(const block of blocks){
   const cost=block.reduce((sum,q)=>sum+questionPoints(q),0);
   for(const [points,prior] of [...byPoints]){
    const total=points+cost;
    if(total<=100&&!byPoints.has(total))byPoints.set(total,[...prior,block]);
   }
  }
  selected=byPoints.get(Math.max(...byPoints.keys())).sort((a,b)=>category(a[0])-category(b[0]));
 }
 return selected.flatMap(block=>block.map(q=>q.id));
}
const englishKind=q=>q.englishFormat==='cloze'||q.clozeNumbers?.length||/空格/.test(q.stem||'')?'cloze':'reading';
function drawEnglish(questions,total,seen,random){
 const singles=questions.filter(q=>!q.passage?.trim()),groupMap=new Map();
 for(const q of questions.filter(q=>q.passage?.trim())){const key=passageKey(q);if(!groupMap.has(key))groupMap.set(key,[]);groupMap.get(key).push(q);}
 const groups=[...groupMap.values()].map(items=>items.sort((a,b)=>a.number-b.number));
 const profiles=new Map();
 for(const examId of new Set(questions.map(q=>q.examId))){
  const singleCount=singles.filter(q=>q.examId===examId).length;
  const blocks=groups.filter(g=>g[0].examId===examId).sort((a,b)=>a[0].number-b[0].number).map(g=>({kind:englishKind(g[0]),size:g.length})).sort((a,b)=>Number(a.kind==='reading')-Number(b.kind==='reading'));
  if(singleCount+blocks.reduce((sum,b)=>sum+b.size,0)!==total)continue;
  const profile={singleCount,blocks};profiles.set(JSON.stringify(profile),profile);
 }
 const prioritize=items=>shuffle(items,random).sort((a,b)=>b.filter(q=>!seen.has(q.id)).length-a.filter(q=>!seen.has(q.id)).length);
 const candidates=[];
 for(const {singleCount,blocks} of profiles.values()){
  if(singles.length<singleCount)continue;
  const selected=prioritize(singles.map(q=>[q])).slice(0,singleCount).flat(),used=new Set();let complete=true;
  for(const block of blocks){
   const group=prioritize(groups.filter(g=>g.length===block.size&&englishKind(g[0])===block.kind&&!used.has(passageKey(g[0]))))[0];
   if(!group){complete=false;break;}used.add(passageKey(group[0]));selected.push(...group);
  }
  if(complete)candidates.push({selected,unseen:selected.filter(q=>!seen.has(q.id)).length});
 }
 const best=shuffle(candidates,random).sort((a,b)=>b.unseen-a.unseen)[0];
 if(!best||best.unseen<total){
  const kind=q=>!q.passage?.trim()?0:englishKind(q)==='cloze'?1:2;
  return drawRemaining(questions,total,seen,random,kind).map(q=>q.id);
 }
 return best.selected.map(q=>q.id);
}
export function drawMockPaper(bank,subjectIndex,runs,random=Math.random){
 const pool=bank.questions.filter(q=>q.subjectIndex===subjectIndex);
 const seen=cycleCoverage(pool,subjectIndex,runs);
 const latest=bank.exams.filter(e=>e.subjectIndex===subjectIndex).sort((a,b)=>b.year-a.year)[0];
 const template=bank.questions.filter(q=>q.examId===latest.id);
 let ids;
 if(subjectIndex===0)ids=drawChinese(pool,template,seen,random);
 else if(subjectIndex===1){
  const civics=pool.filter(q=>q.number<=35),english=pool.filter(q=>q.number>35);
  ids=[...drawRemaining(civics,template.filter(q=>q.number<=35).length,seen,random).map(q=>q.id),...drawEnglish(english,template.filter(q=>q.number>35).length,seen,random)];
 }else ids=drawRemaining(pool,template.length,seen,random).map(q=>q.id);
 return {subjectIndex,ids,choices:{},index:0,durationMs:MOCK_DURATION,points:100/ids.length};
}
export function createMockRun(bank,runs,id,now=Date.now(),random=Math.random,subjects=[0,1,3,2]){
 if(!subjects.length||subjects.length>4||new Set(subjects).size!==subjects.length||subjects.some(s=>![0,1,2,3].includes(s)))throw Error('請選擇有效科目。');
 return {id,createdAt:new Date(now).toISOString(),papers:subjects.map(subject=>drawMockPaper(bank,subject,runs,random))};
}
export const remainingMs=(paper,now)=>paper.clockLeftMs ?? (paper.startedAt?Math.max(0,Math.min(paper.durationMs,Date.parse(paper.startedAt)+paper.durationMs-now)):paper.durationMs);
export function finishMockPaper(paper,questions,now=Date.now()){
 if(paper.completedAt||!paper.startedAt)return paper;
 const start=Date.parse(paper.startedAt),end=Math.max(start,Math.min(now,start+paper.durationMs));
 const selected=paper.ids.map(id=>questions.get(id));
 if(selected.some(q=>!q))throw Error('模擬考題目不完整，請保留備份後重新載入。');
 // Normalize historical item weights to the current examination allocation.
 const weighted=selected.map(q=>({...q,points:paper.subjectIndex===0?questionPoints(q):paper.points}));
 const result=scoreQuestions(weighted,paper.choices);
 const score=paper.subjectIndex===0?Math.round(result.score/result.max*1000000)/10000:result.score;
 if(paper.clockLeftMs!==undefined)return {...paper,completedAt:new Date(now).toISOString(),elapsedMs:paper.durationMs-paper.clockLeftMs,remainingMs:paper.clockLeftMs,timedOut:paper.clockLeftMs===0,score,max:paper.subjectIndex===0?100:result.max};
 return {...paper,completedAt:new Date(end).toISOString(),elapsedMs:end-start,remainingMs:paper.durationMs-(end-start),timedOut:now>=start+paper.durationMs,score,max:paper.subjectIndex===0?100:result.max};
}
export function validMockRun(run){
 return !!run&&typeof run.id==='string'&&/^[a-f0-9-]{36}$/.test(run.id)&&Number.isFinite(Date.parse(run.createdAt))&&Array.isArray(run.papers)&&run.papers.length>=1&&run.papers.length<=4&&(run.resetAt===undefined||(typeof run.resetAt==='string'&&Number.isFinite(Date.parse(run.resetAt))))&&new Set(run.papers.map(p=>p.subjectIndex)).size===run.papers.length&&run.papers.every(p=>[0,1,2,3].includes(p.subjectIndex)&&Array.isArray(p.ids)&&p.ids.length>0&&p.ids.length<=60&&new Set(p.ids).size===p.ids.length&&p.ids.every(id=>typeof id==='string'&&/^\d{3}-(?:[01]|2s|3d)-\d{1,2}$/.test(id))&&p.choices&&typeof p.choices==='object'&&Object.entries(p.choices).every(([id,a])=>p.ids.includes(id)&&Array.isArray(a)&&a.every(x=>typeof x==='string'&&/^[A-E]$/.test(x)))&&Number.isInteger(p.index)&&p.index>=0&&p.index<p.ids.length&&(p.clockLeftMs===undefined||(Number.isInteger(p.clockLeftMs)&&p.clockLeftMs>=0&&p.clockLeftMs<=MOCK_DURATION))&&(p.resetVersion===undefined||(Number.isSafeInteger(p.resetVersion)&&p.resetVersion>0))&&p.durationMs===MOCK_DURATION&&Number.isFinite(p.points)&&p.points>0&&(!p.startedAt||Number.isFinite(Date.parse(p.startedAt)))&&(!p.completedAt||(p.startedAt&&Number.isFinite(Date.parse(p.completedAt))&&Number.isFinite(p.score)&&p.score>=0&&p.score<=100.0001&&p.max===100&&Number.isFinite(p.elapsedMs)&&p.elapsedMs>=0&&p.elapsedMs<=MOCK_DURATION&&p.remainingMs===MOCK_DURATION-p.elapsedMs&&typeof p.timedOut==='boolean')));
}
export function mergeMockRun(current,incoming){
 if(!validMockRun(incoming))return current;
 if(!current)return structuredClone(incoming);
 if(current.id!==incoming.id)return current;
 if(current.resetAt||incoming.resetAt)return current.resetAt&&(!incoming.resetAt||current.resetAt>=incoming.resetAt)?current:structuredClone(incoming);
 return {...current,papers:current.papers.map(p=>{
  const next=incoming.papers.find(n=>n.subjectIndex===p.subjectIndex);
  if(!next)return p;
  if(JSON.stringify(p.ids)!==JSON.stringify(next.ids)){
   // A legacy unstarted paper receives its final draw when opened.
   return !p.startedAt&&next.startedAt?structuredClone(next):p;
  }
  if((p.resetVersion??0)!==(next.resetVersion??0))return (p.resetVersion??0)>(next.resetVersion??0)?p:structuredClone(next);
  if(p.completedAt)return p;
  if(next.completedAt&&next.clockLeftMs!==undefined)return {...next};
  if(next.completedAt){const startedAt=p.startedAt||next.startedAt,start=Date.parse(startedAt),end=Math.max(start,Math.min(Date.parse(next.completedAt),start+p.durationMs));return {...next,startedAt,completedAt:new Date(end).toISOString(),elapsedMs:end-start,remainingMs:p.durationMs-(end-start),timedOut:end===start+p.durationMs};}
  return {...next,...(p.clockLeftMs!==undefined?{clockLeftMs:Math.min(p.clockLeftMs,next.clockLeftMs??p.clockLeftMs)}:{}),startedAt:p.startedAt||next.startedAt,choices:{...p.choices,...next.choices}};
 })};
}
export function mergeMockRuns(a=[],b=[]){const runs=new Map(a.filter(validMockRun).map(r=>[r.id,r]));for(const run of b.filter(validMockRun))runs.set(run.id,mergeMockRun(runs.get(run.id),run));return [...runs.values()].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));}
export const mockAverage=run=>!run.resetAt&&run.papers.length===4&&run.papers.every(p=>p.completedAt)?Math.round((run.papers.reduce((sum,p)=>sum+p.score,0)/4+Number.EPSILON)*100)/100:null;
export const formatDuration=(ms,roundUp=false)=>{const s=(roundUp?Math.ceil:Math.floor)(Math.max(0,ms)/1000);return `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;};

// Reset markers survive delayed uploads and backup imports; coverage IDs remain.
export function resetMockRuns(runs,now=Date.now()){
 const resetAt=new Date(now).toISOString();
 return runs.map(run=>run.resetAt?run:{...run,resetAt,papers:run.papers.map(p=>{
  const {score,max,completedAt,elapsedMs,remainingMs,timedOut,...coverage}=p;
  return {...coverage,choices:{},index:0};
 })});
}
export function latestMockScores(runs){
 const papers=[0,1,2,3].map(subject=>runs.filter(r=>!r.resetAt).flatMap(r=>r.papers).filter(p=>p.subjectIndex===subject&&p.completedAt).sort((a,b)=>b.completedAt.localeCompare(a.completedAt))[0]||null);
 const average=papers.every(Boolean)?Math.round((papers.reduce((sum,p)=>sum+p.score,0)/4+Number.EPSILON)*100)/100:null;
 return {papers,average};
}
