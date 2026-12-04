'use client';
import {allowsMultipleChoices} from '@/lib/scoring.mjs';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {Bank,StudyState,MockRun,MockPaper,StudySession} from '@/lib/types';
import {createMockRun,drawMockPaper,finishMockPaper,formatDuration,mockAverage,remainingMs,latestMockScores} from '@/lib/mock-exam.mjs';
import {grade} from '@/lib/study.mjs';
import {formatScore} from '@/lib/scoring.mjs';
import reference from '@/data/mock-exam-reference.json';
import type {QuestionPracticeProps} from './question-practice';
import type {ReactNode} from 'react';
import {PageHeading,ProgressBar} from './study-ui';
import ModalDialog from './modal-dialog';
export type MockReview={runId:string;subject:number;index:number};
type Props={review:MockReview|null;setReview:(review:MockReview|null)=>void;renderPractice:(props:QuestionPracticeProps & {key?:string})=>ReactNode;bank:Bank;study:StudyState;update:(fn:(s:StudyState)=>void)=>void;onStar:(id:string)=>void;onReport:(id:string)=>void;onViewExplanation:(id:string)=>void};
const HISTORY_PAGE_SIZE=10;
export default function MockExam({review,setReview,renderPractice,bank,study,update,onStar,onReport,onViewExplanation}:Props){
 const [selectedId,setSelectedId]=useState<string|null>(null),[resetTarget,setResetTarget]=useState<string|null>(null),[confirm,setConfirm]=useState(false);
 const [historyPage,setHistoryPage]=useState(0);
 const questions=useMemo(()=>new Map(bank.questions.map(q=>[q.id,q])),[bank]);
 const allRuns=study.mockRuns||[],runs=allRuns.filter(r=>!r.resetAt),run=runs.find(r=>r.papers.some(p=>p.startedAt&&!p.completedAt))||runs.find(r=>r.id===selectedId)||runs[0];
 const historyPageCount=Math.ceil(runs.length/HISTORY_PAGE_SIZE);
 const currentHistoryPage=Math.min(historyPage,Math.max(0,historyPageCount-1));
 const historyPageStart=currentHistoryPage*HISTORY_PAGE_SIZE;
 const visibleRuns=runs.slice(historyPageStart,historyPageStart+HISTORY_PAGE_SIZE);
 const latest=latestMockScores(runs);
 const [running,setRunning]=useState<string|null>(null);
 const [displayMs,setDisplayMs]=useState(0);
 const checkpoint=useRef<()=>number>(()=>0);
 const updateRef=useRef(update);
 updateRef.current=update;
 const change=(fn:(r:MockRun)=>void)=>{if(run)update(s=>{const r=s.mockRuns.find(r=>r.id===run.id);if(r)fn(r);});};
 const active=run?.papers.find(p=>p.startedAt&&!p.completedAt);
 const clockKey=active&&run?`mock-clock:${run.id}:${active.subjectIndex}${active.resetVersion ? ":"+active.resetVersion : ""}`:null;
 const paused=running!==clockKey;
 useEffect(()=>{
  if(!clockKey||!active||!run)return;
  const runId=run.id,subject=active.subjectIndex;
  let left=remainingMs(active,Date.now());
  try{
   const cached=localStorage.getItem(clockKey);
   if(cached!==null&&/^\d+$/.test(cached))left=Math.min(left,Number(cached));
  }catch{}
  const initial=left,started=performance.now();
  const save=(value:number)=>updateRef.current(state=>{
   const paper=state.mockRuns.find(item=>item.id===runId&&!item.resetAt)?.papers.find(item=>item.subjectIndex===subject);
   if(paper&&!paper.completedAt&&paper.resetVersion===active.resetVersion)paper.clockLeftMs=Math.min(paper.clockLeftMs??value,value);
  });
  setDisplayMs(left);
  if(paused){if(active.clockLeftMs!==left)save(left);return;}
  let stopped=false;
  const tick=()=>{
   if(stopped)return left;
   left=Math.max(0,initial-Math.floor(performance.now()-started));
   setDisplayMs(left);
   try{localStorage.setItem(clockKey,String(left));}catch{}
   return left;
  };
  checkpoint.current=tick;
  const stop=()=>{if(stopped)return;tick();stopped=true;save(left);};
  const pause=()=>{stop();setRunning(null);setConfirm(false);};
  const visibility=()=>{if(document.hidden)pause();};
  const timer=setInterval(()=>{if(tick()===0)pause();},1000);
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',pause);
  visibility();
  return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pause);stop();};
 },[clockKey,paused]);
 useEffect(()=>setConfirm(false),[active?.subjectIndex,run?.id]);

 const finish=()=>{if(!active)return;const left=checkpoint.current();change(r=>{const i=r.papers.findIndex(p=>p.subjectIndex===active.subjectIndex);r.papers[i]=finishMockPaper({...r.papers[i],clockLeftMs:left},questions,Date.now());});setConfirm(false);};
 const choose=(paper:MockPaper,letter:string)=>change(r=>{const p=r.papers.find(p=>p.subjectIndex===paper.subjectIndex)!;if(p.completedAt||remainingMs(p,Date.now())===0)return;const q=questions.get(p.ids[p.index])!,a=p.choices[q.id]||[];p.choices[q.id]=allowsMultipleChoices(q)?(a.includes(letter)?a.filter(v=>v!==letter):[...a,letter].sort()):[letter];});
 const comparison=(r:MockRun)=>{const sameRun=mockAverage(r),avg=sameRun??latest.average;return <section className="settings-card"><h2>近十年統計類科錄取標準</h2><p>{avg===null?'單科成績不直接與錄取總平均比較；累積四科成績後顯示最近一次四科平均。':`${sameRun===null?'各科最近一次平均（跨次參考）':'本回四科平均'} ${formatScore(avg)} 分`}</p><p className="text-muted"><a href={reference.scoringSource} target="_blank" rel="noreferrer">總成績計算規則 ↗</a> · <a href={reference.eligibilitySource} target="_blank" rel="noreferrer">初等考試規則 ↗</a></p><div className="mock-table-wrap"><table className="mock-table"><thead><tr><th>年度</th><th>錄取標準</th><th>{sameRun===null?'與跨次平均差距':'本回差距'}</th><th>官方依據</th></tr></thead><tbody>{[...reference.cutoffs].reverse().map(row=><tr key={row.year}><th>{row.year} 年</th><td>{row.score.toFixed(2)}</td><td>{avg===null?'待累積四科成績':`${avg>=row.score?'+':''}${(avg-row.score).toFixed(2)}`}</td><td><a href={row.source} target="_blank" rel="noreferrer">考選部統計表 ↗</a></td></tr>)}</tbody></table></div></section>;};
 const paperUI=(paper:MockPaper,index:number,reviewing=false)=>{
  const q=questions.get(paper.ids[index]);if(!q)return <p role="alert">題目尚未載入，請保留備份後重新載入。</p>;
  const session:StudySession={ids:paper.ids,index,title:`模擬考 · ${bank.subjects[paper.subjectIndex]}`,choices:paper.choices,checked:reviewing?Object.fromEntries(paper.ids.map(id=>[id,grade(questions.get(id)!,paper.choices[id]||[])])):{}};
  return renderPractice({mockReview:reviewing,key:`${run?.id}:${q.id}:${reviewing}`,examMode:!reviewing,question:{...q,points:paper.subjectIndex===0?(q.multi?3:2):paper.points},exam:bank.exams.find(e=>e.id===q.examId)!,study:study,session:session,onChoice:letter=>choose(paper,letter),onSubmit:()=>{if(paper.ids.every(id=>paper.choices[id]?.length)){finish();return;}if(index===paper.ids.length-1)setConfirm(true);else change(r=>{r.papers.find(p=>p.subjectIndex===paper.subjectIndex)!.index=index+1;});},onMove:index=>{if(reviewing&&review)setReview({...review,index});else change(r=>{r.papers.find(p=>p.subjectIndex===paper.subjectIndex)!.index=index;});},onFinish:()=>reviewing?setReview(null):setConfirm(true),onStar:()=>onStar(q.id),onReport:()=>onReport(q.id),onViewExplanation:()=>onViewExplanation(q.id),onNote:value=>update(s=>{s.notes[q.id]=value;})});
 };
 const reviewed=review&&run?.id===review.runId&&run.papers.find(p=>p.subjectIndex===review.subject&&p.completedAt);
 return <><PageHeading title="模擬考"/>
 <p><a href={reference.schedule.source} target="_blank" rel="noreferrer">116 年考選部日程表 ↗</a></p>
 {clockKey&&<div className="action-row"><button className="btn danger" onClick={()=>setResetTarget(clockKey)}>重置本次考試</button></div>}
 {active&&paused?<section className="settings-card"><h2>模擬考已暫停</h2><p>{bank.subjects[active.subjectIndex]} · 第 {active.index+1} 題 · 剩餘 {formatDuration(displayMs,true)}</p><button className="btn primary" onClick={()=>setRunning(clockKey)}>繼續作答</button></section>:active?<><section className="mock-clock" aria-label="模擬考計時"><strong>剩餘時間 <time>{formatDuration(displayMs,true)}</time></strong><span>已用 {formatDuration(active.durationMs-displayMs)} · {active.ids.filter(id=>active.choices[id]?.length).length} / {active.ids.length} 題</span><button className="btn" onClick={()=>setRunning(null)}>暫停模擬考</button><button className="btn" onClick={()=>setConfirm(true)}>提前交卷</button></section>{paperUI(active,active.index)}</>:reviewed? <><button className="btn" onClick={()=>setReview(null)}>返回模擬考成績</button>{paperUI(reviewed,review!.index,true)}</>:<>
 {run?<section className="settings-card"><h2>本回模擬考 · {new Date(run.createdAt).toLocaleString('zh-TW')}</h2><div className="mock-papers">{run.papers.map(p=><article key={p.subjectIndex}><h3>{bank.subjects[p.subjectIndex]}</h3><p>{p.ids.length} 題 · 60 分鐘 · 滿分 100{p.subjectIndex===0&&p.ids.reduce((sum,id)=>sum+(questions.get(id)?.multi?3:2),0)!==100?'（依原始得分比例換算）':''}</p>{p.completedAt?<><div className="mock-score-board"><strong>{formatScore(p.score!)} 分</strong><span className="score-sticker" aria-hidden="true"/></div><p>{p.timedOut?'時間到自動交卷':'提前交卷'} · 用時 {formatDuration(p.elapsedMs!)} · 剩餘 {formatDuration(p.remainingMs!,true)}</p><button className="btn" onClick={()=>setReview({runId:run.id,subject:p.subjectIndex,index:0})}>檢視作答與解析</button></>:<button className="btn primary"  onClick={()=>{setRunning(`mock-clock:${run.id}:${p.subjectIndex}`);change(r=>{let paper=r.papers.find(v=>v.subjectIndex===p.subjectIndex)!;if(!paper.startedAt){paper=drawMockPaper(bank,p.subjectIndex,allRuns);r.papers=r.papers.map(v=>v.subjectIndex===p.subjectIndex?paper:v);}paper.clockLeftMs??=paper.durationMs;if(!paper.startedAt)paper.startedAt=new Date().toISOString();});}}>開始{bank.subjects[p.subjectIndex]}</button>}</article>)}</div>{mockAverage(run)!==null&&<p className="notice">四科平均：{formatScore(mockAverage(run)!)} 分{run.papers.some(p=>p.score===0)||mockAverage(run)!<50?' · 未達基本錄取資格':' · 可對照下方歷年錄取標準'}</p>}</section>:null}
 <section className="settings-card"><h2>開始單科模擬考</h2><div className="mock-papers">{bank.subjects.map((name,subject)=><article key={name}><h3>{name}</h3><p>60 分鐘 · 滿分 100</p><button className="btn primary" onClick={()=>{const time=Date.now(),r=createMockRun(bank,allRuns,crypto.randomUUID(),time,Math.random,[subject]);r.papers[0].clockLeftMs=r.papers[0].durationMs;r.papers[0].startedAt=new Date(time).toISOString();update(s=>{s.mockRuns.unshift(r);});setSelectedId(r.id);setHistoryPage(0);setReview(null);setRunning(`mock-clock:${r.id}:${subject}`);}}>開始{name}模擬考</button></article>)}</div></section>
 <section className="settings-card" aria-labelledby="mock-history-heading">
  <h2 id="mock-history-heading">完整模擬考紀錄</h2>
  {visibleRuns.length?visibleRuns.map(record=>{
   const completedCount=record.papers.filter(paper=>paper.completedAt).length;
   const average=mockAverage(record);
   const score=record.papers.length===1
    ? record.papers[0].completedAt?`${formatScore(record.papers[0].score!)} 分`:'作答中'
    : average===null?'尚未完成':`平均 ${formatScore(average)} 分`;
   return <div className="history-row" key={record.id}>
    <time dateTime={record.createdAt}>{new Date(record.createdAt).toLocaleString('zh-TW')}</time>
    <span>{record.papers.map(paper=>bank.subjects[paper.subjectIndex]).join('、')} · {completedCount} / {record.papers.length} 科 · {score}</span>
    <button type="button" className="btn" onClick={()=>{setSelectedId(record.id);setReview(null);}}>查看這回紀錄</button>
   </div>;
  }):<p>尚無模擬考紀錄。</p>}
  {historyPageCount>1&&<nav className="pagination" aria-label="模擬考紀錄分頁">
   <button type="button" className="btn" disabled={currentHistoryPage===0} onClick={()=>setHistoryPage(currentHistoryPage-1)}>上一頁</button>
   <span role="status">第 {currentHistoryPage+1} / {historyPageCount} 頁</span>
   <button type="button" className="btn" disabled={currentHistoryPage===historyPageCount-1} onClick={()=>setHistoryPage(currentHistoryPage+1)}>下一頁</button>
  </nav>}
 </section>
 <section className="settings-card"><h2>模擬考出題覆蓋率</h2>{bank.subjects.map((name,index)=>{const ids=new Set(allRuns.flatMap(r=>r.papers.filter(p=>p.subjectIndex===index&&p.startedAt).flatMap(p=>p.ids))),total=bank.questions.filter(q=>q.subjectIndex===index).length;return <div className="mock-coverage-item" key={name}><p>{name}：{ids.size} / {total} 題{ids.size===total?' · 已進入全隨機':''}</p><ProgressBar value={ids.size} total={total} label={`${name}模擬考覆蓋率`}/></div>;})}</section>
 {comparison(run||{id:'',createdAt:'',papers:[]})}
 </>}
 {confirm&&!paused&&active&&<ModalDialog subtitle="交卷後保存本次成績" closeLabel="繼續作答" footer={null} title="確認提前交卷" onClose={()=>setConfirm(false)}><p>已答 {active.ids.filter(id=>active.choices[id]?.length).length} / {active.ids.length} 題，剩餘 {formatDuration(displayMs,true)}。交卷後立即計分，未答題目以零分計算（官方一律給分題除外），無法修改本次成績。</p><div className="action-row"><button className="btn primary" onClick={finish}>確認交卷並計分</button><button className="btn" onClick={()=>setConfirm(false)}>繼續作答</button></div></ModalDialog>}
 {resetTarget&&resetTarget===clockKey&&run&&active&&<ModalDialog title="重置本次考試" subtitle={bank.subjects[active.subjectIndex]} closeLabel="取消重置" onClose={()=>setResetTarget(null)} footer={<><button className="btn" onClick={()=>setResetTarget(null)}>取消</button><button className="btn danger" onClick={()=>{
  const startedAt=new Date().toISOString();
  update(state=>{
   const target=state.mockRuns.find(item=>item.id===run.id&&!item.resetAt);
   if(!target)return;
   target.papers=target.papers.map(paper=>paper.subjectIndex===active.subjectIndex&&paper.startedAt===active.startedAt&&!paper.completedAt&&paper.resetVersion===active.resetVersion
    ? {...paper,choices:{},index:0,clockLeftMs:paper.durationMs,startedAt,resetVersion:(paper.resetVersion??0)+1}
    : paper);
  });
  setRunning(null);setConfirm(false);setResetTarget(null);
 }}>確認重置</button></>}><p>將清除這份試卷的作答，回到第 1 題，並恢復完整的 60 分鐘。點選「繼續作答」後才開始計時。歷次成績與其他科目的進度都會保留。</p></ModalDialog>}
 </>;
}
