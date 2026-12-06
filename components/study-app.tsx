'use client';
import {allowsMultipleChoices} from '@/lib/scoring.mjs';
import {sessionResumeIndex,trackExamSessions,unfinishedExamSessions,type ExamProgress} from '@/lib/session-progress.mjs';
import {prepareQuestionText} from '@/lib/question-text.mjs';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { emptyState, recordAnswer, validateBackup, mergeStates } from '@/lib/study.mjs';
import type { Bank,Question,StudyState,Screen,Exam,CollectionTab,Vocabulary,SavedVocabulary } from '@/lib/types';
import Icon from './icons';
import FavoritesTabs from './favorites-tabs';
import VocabularyCard from './vocabulary-card';
import {vocabularyId} from '@/lib/vocabulary.mjs';
import idiomsData from '@/data/idioms.json';
import IdiomCard from './idiom-card';
import BrandLogo from './brand-logo';
import {brand} from '../lib/brand.mjs';
import ExamCountdown from './exam-countdown';
import {completeAttempt} from '@/lib/attempts.mjs';
import ScoreDashboard from './score-dashboard';
import PracticeResult from './practice-result';
import {PageHeading as Heading,EmptyState,LoadingState,ProgressBar} from './study-ui';
import QuestionList from './question-list';
import {useCloudStudy} from '@/lib/use-cloud-study';
import QuestionPractice,{type QuestionPracticeProps} from './question-practice';
import MockExam,{type MockReview} from './mock-exam';
import {normalizeSiteTheme} from '@/lib/site-theme.mjs';
import SiteThemePicker from './site-theme-picker';
import PersonalCenter,{isPersonalScreen} from './personal-center';
import PersonalDashboard from './personal-dashboard';
import {mergeVisitDays,taipeiDay} from '@/lib/visit-days.mjs';
import {finishMockPaper,remainingMs} from '@/lib/mock-exam.mjs';
import ExplanationDialog from './explanation-dialog';
import ReportDialog from './report-dialog';
import QuestionReports from './question-reports';
import {useQuestionReports} from '@/lib/use-question-reports';
import AppUpdateNotice from './app-update-notice';
import {resolveExplanation} from '@/lib/explanation-flow.mjs';
import type {ExplanationSelection} from '@/lib/explanation-flow.mjs';
import type {StudyNotesMode} from './study-notes';
const MemoryCollection=dynamic(()=>import('./memory-collection'),{loading:()=> <LoadingState inline message="正在打開記憶卡片…"/>});
const StudyNotes=dynamic(()=>import('./study-notes'),{loading:()=> <LoadingState inline message="正在打開重點整理…"/>});
const names:Record<Screen,string>={mock:'模擬考',overview:'學習總覽',bank:'歷屆題庫',wrong:'錯題本',favorites:'收藏與錯題',notes:'重點整理',history:'學習紀錄',settings:'個人中心',backup:'備份與資料',practice:'練習中',reports:'題目回報'};
const tabs:{screen:Screen;icon:string}[]=[{screen:'overview',icon:'home'},{screen:'bank',icon:'library'},{screen:'mock',icon:'stopwatch'},{screen:'settings',icon:'user'}];
const percent=(a:number,b:number)=>b?Math.round(a/b*100):0;

const StudyApp=({accountKey,email,demo=false,signOutAction,uid}:{accountKey:string;email:string;demo?:boolean;signOutAction?:()=>Promise<void>;uid?:string})=>{
  const [bank,setBank]=useState<Bank|null>(null),[study,setStudy]=useState<StudyState>(emptyState),[loaded,setLoaded]=useState(false);
  const [screen,setScreen]=useState<Screen>('overview'),[year,setYear]=useState('all'),[subject,setSubject]=useState('all'),[search,setSearch]=useState(''),[includeMastered,setIncludeMastered]=useState(false),[listPage,setListPage]=useState(0);
  const [notesSubject,setNotesSubject]=useState<number|null>(null);
  const [notesPresentation,setNotesPresentation]=useState<'cards'|'notes'>('cards');
  const [notesMode,setNotesMode]=useState<StudyNotesMode>('notes');
  const compactNotes=screen==='notes'&&notesSubject!==null&&(notesPresentation==='cards'||notesMode==='idioms'||notesMode==='words');
  const [collectionTab,setCollectionTab]=useState<CollectionTab>('questions');
  const [activityNow,setActivityNow]=useState(()=>Date.now());
  const [vocabulary,setVocabulary]=useState<Record<string,SavedVocabulary>>({});
  const [vocabularyError,setVocabularyError]=useState(false),[vocabularyRetry,setVocabularyRetry]=useState(0);
  const reports=useQuestionReports(accountKey,uid);
  const [reportQuestionId,setReportQuestionId]=useState<string|null>(null);
  const [mockReview,setMockReview]=useState<MockReview|null>(null);
  const [explanation,setExplanation]=useState<ExplanationSelection|null>(null);
  const [message,setMessage]=useState(''),[error,setError]=useState(''),[saveError,setSaveError]=useState(false),[result,setResult]=useState(false);
  const cloud=useCloudStudy(uid,bank,loaded,study,setStudy,`yueri:next:v1:${accountKey}`,setSaveError);
  const syncLabels={connecting:'正在連接雲端',synced:'雲端已同步',saving:'正在同步',offline:'離線 · 等待同步',error:'同步暫停 · 點此重試'};
  const fileRef=useRef<HTMLInputElement>(null);
  const deferredSearch=useDeferredValue(search.trim().toLowerCase());
  const key=`yueri:next:v1:${accountKey}`;
  const qmap=useMemo(()=>new Map(bank?.questions.map(q=>[q.id,q])||[]),[bank]);
  const emap=useMemo(()=>new Map(bank?.exams.map(e=>[e.id,e])||[]),[bank]);
  const examProgress=useMemo(()=>bank?unfinishedExamSessions(bank,study):[],[bank,study]);
  const progressByExam=useMemo(()=>new Map(examProgress.map(progress=>[progress.exam.id,progress])),[examProgress]);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/bank.json',{signal:controller.signal}).then(async r=>{if(!r.ok)throw Error(r.status===401?'登入已失效，請重新登入。':'題庫暫時無法載入。');const data:Bank=await r.json();setBank({...data,questions:data.questions.map(prepareQuestionText)});
      const known=new Map(data.questions.map(q=>[q.id,q]));
      try{const raw=localStorage.getItem(key);const legacyTheme=normalizeSiteTheme(localStorage.getItem('statistics-studio:theme'));if(raw||legacyTheme){const restored=validateBackup(raw?JSON.parse(raw):emptyState(),known);if(!restored.siteTheme&&legacyTheme)restored.siteTheme=legacyTheme;setStudy(restored);}}
      catch{setMessage('無法讀取本機舊紀錄，請使用備份檔還原。');}setLoaded(true);
    }).catch(e=>{if(e.name!=='AbortError')setError(e.message);});return()=>controller.abort();
  },[demo,key]);
  useEffect(()=>{
    const controller=new AbortController();setVocabularyError(false);
    fetch('/vocabulary.json',{signal:controller.signal}).then(async response=>{if(!response.ok)throw Error('vocabulary');setVocabulary(await response.json());}).catch(error=>{if(error.name!=='AbortError')setVocabularyError(true);});
    return()=>controller.abort();
  },[vocabularyRetry]);
  useEffect(()=>{if(!loaded)return;const timer=setTimeout(()=>{try{localStorage.setItem(key,JSON.stringify(study));setSaveError(false);}catch{setSaveError(true);}},150);return()=>clearTimeout(timer);},[study,loaded,key]);
  useEffect(()=>{if(!loaded||!Object.keys(vocabulary).length)return;const aliases=new Map(Object.entries(vocabulary).flatMap(([id,item])=>[[id,id],...(item.legacyIds||[]).map(legacyId=>[legacyId,id] as const)]));const normalized=[...new Set(study.vocabularyBookmarks.map(id=>aliases.get(id)??id))];if(normalized.length!==study.vocabularyBookmarks.length||normalized.some((id,index)=>id!==study.vocabularyBookmarks[index]))cloud.replace(current=>({...current,vocabularyBookmarks:[...new Set(current.vocabularyBookmarks.map(id=>aliases.get(id)??id))]}));},[loaded,vocabulary,study.vocabularyBookmarks,cloud]);
  useEffect(()=>{if(!message)return;const timer=setTimeout(()=>setMessage(''),4000);return()=>clearTimeout(timer);},[message]);
  const siteTheme=study.siteTheme??'ocean';
  useEffect(()=>{
    document.documentElement.dataset.siteTheme=siteTheme;
    return()=>{delete document.documentElement.dataset.siteTheme;};
  },[siteTheme]);
  const update=(recipe:(state:StudyState)=>void)=>cloud.replace(previous=>{
    const next=structuredClone(previous);
    recipe(next);
    return trackExamSessions(previous,next);
  });
  useEffect(()=>{
    const tick=()=>{if(document.visibilityState==='visible')setActivityNow(Date.now());};
    tick();const timer=setInterval(tick,60000);window.addEventListener('focus',tick);document.addEventListener('visibilitychange',tick);
    return()=>{clearInterval(timer);window.removeEventListener('focus',tick);document.removeEventListener('visibilitychange',tick);};
  },[]);
  useEffect(()=>{
    if(!loaded||!cloud.ready||document.visibilityState==='hidden')return;
    const day=taipeiDay(activityNow);if(!day||study.visitDays.includes(day))return;
    cloud.replace(previous=>({...previous,visitDays:mergeVisitDays(previous.visitDays,[day])}));
  },[activityNow,loaded,cloud.ready,study.visitDays,cloud.replace]);
  // Recover a completed full-paper session if a reload or cloud retry happened after
  // the final answer was saved but before its score snapshot was persisted.
  useEffect(()=>{
    const session=study.session;
    if(!bank||!loaded||!cloud.ready||!session?.attemptId||!session.examId||!session.startedAt)return;
    if(!session.ids.length||!session.ids.every(id=>Object.hasOwn(session.checked,id)))return;
    if(study.attempts.some(attempt=>attempt.id===session.attemptId))return;
    update(state=>{completeAttempt(state,qmap,bank.exams);});
  },[bank,loaded,qmap,study.attempts,study.session,cloud.ready,update]);
  useEffect(()=>{
    if(!loaded||!bank||!cloud.ready)return;
    const tick=()=>{const now=Date.now();if(study.mockRuns.some(r=>!r.resetAt&&r.papers.some(p=>p.startedAt&&!p.completedAt&&remainingMs(p,now)===0)))update(s=>{for(const r of s.mockRuns.filter(r=>!r.resetAt))for(let i=0;i<r.papers.length;i++){const p=r.papers[i];if(p.startedAt&&!p.completedAt&&remainingMs(p,now)===0)r.papers[i]=finishMockPaper(p,qmap,now);}});};
    tick();const timer=setInterval(tick,1000);window.addEventListener('focus',tick);document.addEventListener('visibilitychange',tick);
    return()=>{clearInterval(timer);window.removeEventListener('focus',tick);document.removeEventListener('visibilitychange',tick);};
  },[loaded,bank,cloud.ready,study.mockRuns,qmap,update]);
  const go=(next:Screen)=>{if(screen!=='notes'||next!=='notes'){setNotesSubject(null);setNotesMode('notes');setNotesPresentation('cards');}setMockReview(null);if(next==='wrong'){next='favorites';setCollectionTab('wrong');}setReportQuestionId(null);setScreen(next);setExplanation(null);setResult(false);setSearch('');setYear('all');setSubject('all');setListPage(0);window.scrollTo({top:0});};
  const start=(qs:Question[],title:string,examId?:string)=>{setExplanation(null);if(!qs.length){setMessage('沒有符合條件的題目。');return;}update(s=>{s.session={...(examId?{examId,attemptId:crypto.randomUUID(),startedAt:new Date().toISOString()}:{}),ids:qs.map(q=>q.id),index:0,title,choices:{},checked:{}};});setScreen('practice');setResult(false);window.scrollTo({top:0});};
  const resumeIndex=study.session?.examId?null:sessionResumeIndex(study.session);
  const resumePractice=()=>{
    if(uid&&cloud.status==='connecting'){setMessage('正在讀取雲端練習進度，請稍候再繼續作答。');return;}
    if(resumeIndex===null)return;
    update(s=>{if(s.session&&!s.session.examId)s.session.index=resumeIndex;});
    go('practice');
  };
  const resumeExam=({session}:ExamProgress)=>{
    if(uid&&cloud.status==='connecting'){setMessage('正在讀取雲端練習進度，請稍候再繼續作答。');return;}
    const index=sessionResumeIndex(session);
    if(index===null)return;
    update(s=>{s.session={...session,index,attemptId:session.attemptId??crypto.randomUUID()};});
    go('practice');
  };
  const openExam=(exam:Exam)=>{
    const progress=progressByExam.get(exam.id);
    if(progress)resumeExam(progress);
    else start(bank!.questions.filter(q=>q.examId===exam.id),`${exam.year} 年 · ${exam.subject}`,exam.id);
  };
  const star=(id:string)=>update(s=>{s.bookmarks=s.bookmarks.includes(id)?s.bookmarks.filter(x=>x!==id):[...s.bookmarks,id];});
  const explanationStar=(id:string)=>{update(s=>{s.explanationBookmarks=(s.explanationBookmarks||[]).includes(id)?s.explanationBookmarks.filter(x=>x!==id):[...(s.explanationBookmarks||[]),id];});setMessage((study.explanationBookmarks||[]).includes(id)?'已取消收藏解析。':'已加入「收藏解析」，可隨時回看。');};
  const wordStar=(examId:string,item:Vocabulary)=>{if(!cloud.ready){setMessage('收藏資料同步中，請稍後再試。');return;}const id=vocabularyId(examId,item);update(s=>{s.vocabularyBookmarks=s.vocabularyBookmarks.includes(id)?s.vocabularyBookmarks.filter(word=>word!==id):[...s.vocabularyBookmarks,id];});};
  const idiomStar=(term:string)=>update(s=>{s.idiomBookmarks=s.idiomBookmarks.includes(term)?s.idiomBookmarks.filter(id=>id!==term):[...s.idiomBookmarks,term];});
  const memoryStar=(id:string)=>cloud.replace(state=>({...state,memoryBookmarks:state.memoryBookmarks.includes(id)?state.memoryBookmarks.filter(value=>value!==id):[...state.memoryBookmarks,id]}));
  const collectionCounts={memory:study.memoryBookmarks.length,wrong:Object.keys(study.wrong).filter(id=>study.wrong[id].active&&qmap.has(id)).length,questions:study.bookmarks.length,explanations:study.explanationBookmarks.length,idioms:study.idiomBookmarks.length,words:study.vocabularyBookmarks.length};
  const collectionCount=collectionCounts.memory+collectionCounts.questions+collectionCounts.explanations+collectionCounts.idioms+collectionCounts.words;
  const filterQuestions=(qs:Question[])=>qs.filter(q=>(year==='all'||q.year===+year)&&(subject==='all'||q.subjectIndex===+subject)&&(!deferredSearch||`${q.text} ${q.passage} ${q.subject}`.toLowerCase().includes(deferredSearch)));
  const activeWrong=Object.keys(study.wrong).filter(id=>study.wrong[id].active&&qmap.has(id));
  const random=()=>{const qs=filterQuestions(bank!.questions);for(let i=qs.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[qs[i],qs[j]]=[qs[j],qs[i]];}start(qs.slice(0,10),'隨機練習');};
  const exportBackup=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({...study,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`${brand.name}_學習備份_${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage('已匯出學習備份。');};
  const importBackup=async(file:File)=>{try{if(file.size>10*1024*1024)throw Error('請選擇 10 MB 以下的統計研習所 JSON 備份。');const incoming=validateBackup(JSON.parse(await file.text()),qmap);cloud.replace(s=>mergeStates(s,incoming));setMessage('已合併備份、題目收藏、解析收藏、記憶卡片、成語收藏、單字收藏、錯題與筆記。');}catch(e){setMessage(e instanceof Error?e.message:'備份匯入失敗。');}};
  if(error)return <main className="loading"><h1>{error}</h1><Link className="btn" href="/sign-in">回到登入頁</Link><button className="btn" onClick={()=>location.reload()}>重新載入</button></main>;
  if(!bank||!loaded)return <LoadingState message="正在載入統計練習資料…"/>;
  if(uid&&!cloud.ready)return <main className="loading" aria-live="polite"><h1>{cloud.status==='error'?'無法讀取雲端進度':cloud.status==='offline'?'目前離線，尚未取得最新進度':'正在讀取雲端最新進度…'}</h1><p>讀取完成後才會顯示練習紀錄，避免接續此裝置的舊回合。本機未同步的作答仍會保留。</p>{cloud.syncError&&<p role="alert">{cloud.syncError}</p>}{(cloud.status==='error'||cloud.status==='offline')&&<button className="btn" onClick={cloud.retry}>重新讀取雲端進度</button>}</main>;
  const explanationProgress=bank.subjects.map((name,index)=>{const papers=bank.exams.filter(e=>e.subjectIndex===index);return `${name} ${papers.reduce((n,e)=>n+(e.explanationCount||0),0)}/${papers.reduce((n,e)=>n+e.count,0)} 題解析`;}).join('；');
  const examYears=[...new Set(bank.exams.map(exam=>exam.year))].sort((a,b)=>b-a);
  const stats=<div className="stats">{[
    ['累積練習',Object.keys(study.records).length,'題',`共 ${bank.questions.length.toLocaleString('zh-TW')} 題`],
    ['作答正確率',study.history.length?percent(study.history.filter(h=>h.correct).length,study.history.length):'—',study.history.length?'%':'','以完全選對判斷'],
    ['待複習錯題',activeWrong.length,'題','重練答對後標記已掌握'],
    ['我的收藏',collectionCount,'項','題目、解析、成語與單字卡'],
  ].map(([label,value,unit,sub])=><section className="stat" key={label}><p className="label">{label}</p><strong>{value}<small>{unit}</small></strong><p>{sub}</p></section>)}</div>;
  const filters=<div className="filters"><div className="tabs" aria-label="科目篩選">{['全部科目',...bank.subjects].map((label,i)=><button key={label} className={`tab ${subject===(i===0?'all':String(i-1))?'active':''}`} onClick={()=>{setSubject(i===0?'all':String(i-1));setListPage(0);}}>{label}</button>)}</div><select className="select" aria-label="選擇年度" value={year} onChange={e=>{setYear(e.target.value);setListPage(0);}}><option value="all">全部年度</option>{examYears.map(y=><option key={y} value={y}>{y} 年</option>)}</select><input className="search" type="search" aria-label="搜尋題目" placeholder="搜尋題目、單字或觀念…" value={search} onChange={e=>{setSearch(e.target.value);setListPage(0);}}/>{screen==='favorites'&&collectionTab==='wrong'&&<label className="checkbox"><input type="checkbox" checked={includeMastered} onChange={e=>setIncludeMastered(e.target.checked)}/>包含已掌握</label>}</div>;
  const list=(questions:Question[],mode:'questions'|'wrong'|'explanations'='questions')=><QuestionList questions={questions} mode={mode} study={study} page={listPage} onPageChange={setListPage} onReport={setReportQuestionId} onBookmark={star} onExplanationBookmark={explanationStar} onViewExplanation={id=>setExplanation({questionId:id,context:'saved'})} onMastered={id=>update(s=>{s.wrong[id].active=!s.wrong[id].active;})} onPractice={q=>start([q],`${q.year} 年 · ${q.subject} · 第 ${q.number} 題`)} onOpenBank={()=>go('bank')}/>;
  const exams=(items:Exam[])=><div className="exam-cards">{items.map(exam=>{
    const progress=progressByExam.get(exam.id);
    const done=progress?.answered??bank.questions.filter(q=>q.examId===exam.id&&study.records[q.id]).length;
    return <article className="exam-card" key={exam.id}>
      <div className="exam-meta"><span className="exam-year">{exam.year}</span><span className="text-muted">年公務人員初等考試</span></div>
      <h3>{exam.subject}</h3>
      <p className="text-muted">{exam.count} 題 {exam.explanationCount===exam.count?' · 逐題解析已完成':` · 已有 ${exam.explanationCount||0} 題解析`} {exam.correctionPdf?' · 已套用官方更正':''}</p>
      {exam.practiceNote&&<p className="notice">{exam.practiceNote}</p>}
      {exam.explanationStatus==='pending'&&<p className="notice">新收錄試卷：可依官方答案作答與計分，逐題解析尚未編寫。{exam.subjectIndex===0&&'文言文翻譯與字詞說明可於「查看解析」閱讀。'}</p>}
      <ProgressBar value={done} total={exam.count} label={`${exam.year} 年 ${exam.subject} 練習進度`}/>
      <footer><small>{progress?'本回合已作答':'已練習'} {done} / {exam.count} 題</small><button className="btn" onClick={()=>openExam(exam)}>{progress?'接續作答':'開始練習'}</button></footer>
    </article>;
  })}</div>;
  const savedExplanations=filterQuestions([...(study.explanationBookmarks||[])].reverse().map(id=>qmap.get(id)).filter((q):q is Question=>!!q));
  const renderPractice=(props:QuestionPracticeProps & {key?:string})=><QuestionPractice {...props}/>;
  let content:React.ReactNode;
  const latestExamProgress=examProgress[0];
  const reviewingWrong=study.session?.title==='錯題重練'||study.session?.title==='本回合錯題';
  if(screen==='overview')content=<>
    <Heading title="學習總覽"/><ExamCountdown/>{stats}
    <div className="hero-grid">
      <section className="hero exam-resume-card" aria-labelledby="exam-resume-title">
        <h2 id="exam-resume-title">歷屆試題進度</h2>
        {latestExamProgress&&<>
          <p>{latestExamProgress.session.title}</p>
          <p>已作答 {latestExamProgress.answered} / {latestExamProgress.exam.count} 題{latestExamProgress.recovered?' · 依已提交紀錄接續':''}</p>
        </>}
        <span className="study-corner-sticker" aria-hidden="true"/>
        <button className="btn light" onClick={latestExamProgress?()=>resumeExam(latestExamProgress):()=>go('bank')}>{latestExamProgress?'接續歷屆試題':'前往歷屆題庫'}</button>
        {examProgress.length>1&&<details className="other-exam-progress">
          <summary>其他未完成試卷</summary>
          <ul>{examProgress.slice(1).map(progress=><li key={progress.exam.id}>
            <button className="link" onClick={()=>resumeExam(progress)}>{progress.session.title}</button>
            <small>已作答 {progress.answered} / {progress.exam.count} 題</small>
          </li>)}</ul>
        </details>}
      </section>
      <section className="focus-card review-resume-card" aria-labelledby="review-resume-title">
        <h2 id="review-resume-title">錯題與其他練習</h2>
        {resumeIndex!==null&&<>
          <p>{study.session?.title}</p>
          <button className="link" onClick={resumePractice}>{reviewingWrong?'繼續錯題重練':'繼續練習'}</button>
        </>}
        {!(resumeIndex!==null&&reviewingWrong)&&<button className="link" onClick={activeWrong.length?()=>start(activeWrong.map(id=>qmap.get(id)!), '錯題重練'):random}>{activeWrong.length?'開始錯題複習':'隨機練習 10 題'}</button>}
      </section>
    </div>
    <ScoreDashboard bank={bank} study={study} progressByExam={progressByExam} onPractice={openExam}/>
    <div className="section-head"><h2>依科目練習</h2></div><div className="subjects">{bank.subjects.map((s,i)=><button className="subject-card" key={s} onClick={()=>{go('bank');setSubject(String(i));}}><span className={`subject-sticker subject-sticker-${i}`} aria-hidden="true"/><h3>{s}</h3><p>{bank.exams.filter(exam=>exam.subjectIndex===i).length} 份歷屆試卷 · {bank.questions.filter(question=>question.subjectIndex===i).length} 題</p><span className="link">進入題庫 →</span></button>)}</div><div className="section-head"><h2>最新年度 · 115 年</h2><button className="link" onClick={()=>go('bank')}>全部年度 →</button></div>{exams(bank.exams.filter(e=>e.year===115))}
  </>;
  else if(screen==='mock')content=<MockExam review={mockReview} setReview={setMockReview} renderPractice={renderPractice} bank={bank} study={study} update={update} onStar={star} onReport={setReportQuestionId} onViewExplanation={id=>setExplanation({questionId:id,context:'mock'})}/>;
  else if(screen==='bank')content=<><Heading title="歷屆題庫" sub={`${examYears.length} 個年度、${bank.exams.length} 份試卷，共 ${bank.questions.length.toLocaleString("zh-TW")} 題。${explanationProgress}。`}/>{filters}<div className="section-head"><h2>{deferredSearch?'搜尋結果':'依年度練習'}</h2><button className="btn primary" onClick={random}>隨機練習 10 題</button></div>{deferredSearch?list(filterQuestions(bank.questions)):exams(bank.exams.filter(e=>(year==='all'||e.year===+year)&&(subject==='all'||e.subjectIndex===+subject)))}</>;
  else if(screen==='notes')content=<StudyNotes subject={notesSubject} setSubject={setNotesSubject} mode={notesMode} setMode={setNotesMode} compact={compactNotes} presentation={notesPresentation} setPresentation={setNotesPresentation} progressStorageKey={key} canSaveMemory={cloud.ready} savedMemory={study.memoryBookmarks} onToggleMemory={memoryStar} bank={bank} vocabulary={vocabulary} vocabularyError={vocabularyError} onRetryWords={()=>setVocabularyRetry(value=>value+1)} savedWords={study.vocabularyBookmarks} savedIdioms={study.idiomBookmarks} onToggleWord={wordStar} onToggleIdiom={idiomStar} onPractice={start} onViewExplanation={id=>setExplanation({questionId:id,context:'notes'})}/>;
  else if(screen==='favorites'){
    const wrongQuestions=filterQuestions(Object.keys(study.wrong).filter(id=>includeMastered||study.wrong[id].active).map(id=>qmap.get(id)).filter((q):q is Question=>!!q));
    const savedQuestions=filterQuestions([...study.bookmarks].reverse().map(id=>qmap.get(id)).filter((q):q is Question=>!!q));
    const savedWords=[...study.vocabularyBookmarks].reverse().map(id=>({id,item:vocabulary[id]})).filter(({item})=>item&&(!deferredSearch||`${item.word} ${item.meaning} ${item.partOfSpeech} ${item.usage}`.toLowerCase().includes(deferredSearch)));
    const savedIdioms=[...study.idiomBookmarks].reverse().map(term=>idiomsData.entries.find(entry=>entry.term===term)).filter((entry):entry is typeof idiomsData.entries[number]=>!!entry&&(!deferredSearch||`${entry.term} ${entry.meaning} ${entry.example}`.toLowerCase().includes(deferredSearch)));
    content=<><Heading title="收藏與錯題"/>
      <FavoritesTabs value={collectionTab} counts={collectionCounts} onChange={tab=>{setCollectionTab(tab);setExplanation(null);setSearch('');setYear('all');setSubject('all');setListPage(0);}}/>
      <section id="favorites-panel" role="tabpanel" aria-labelledby={`favorites-tab-${collectionTab}`} tabIndex={0}>
      {collectionTab==='memory'?<MemoryCollection canSave={cloud.ready} saved={study.memoryBookmarks} onToggle={memoryStar} subjects={bank.subjects}/>:collectionTab==='wrong'?<>{filters}<div className="section-head"><h2>錯題複習清單 · {wrongQuestions.length} 題</h2><button className="btn primary" disabled={!wrongQuestions.length} onClick={()=>start(wrongQuestions,'錯題重練')}>練習這份清單</button></div>{list(wrongQuestions,'wrong')}</>:
       collectionTab==='questions'?<>{filters}<div className="section-head"><h2>我的題目收藏 · {savedQuestions.length} 題</h2><button className="btn primary" disabled={!savedQuestions.length} onClick={()=>start(savedQuestions,'收藏練習')}>練習這份清單</button></div>{list(savedQuestions)}</>:
       collectionTab==='explanations'?<>{filters}<div className="section-head"><h2>我的解析收藏 · {savedExplanations.length} 則</h2></div>{study.explanationBookmarks.length?list(savedExplanations,'explanations'):<EmptyState icon="chart" title="還沒有收藏解析" description="作答後點「查看解析」，再於彈窗底部選擇「收藏解析」，就能在這裡回看完整內容。"><button className="btn primary" onClick={()=>go('bank')}>前往題庫</button></EmptyState>}</>:
       collectionTab==='idioms'?<><div className="filters"><input className="search" type="search" aria-label="搜尋收藏成語" placeholder="搜尋成語、意思或例句…" value={search} onChange={event=>{setSearch(event.target.value);setListPage(0);}}/></div><div className="section-head"><h2>我的成語收藏 · {savedIdioms.length} 筆</h2></div>{!study.idiomBookmarks.length?<EmptyState icon="chart" title="還沒有收藏成語" description="在國文的「歷屆成語庫」中，點選收藏成語即可加入這裡。"><button className="btn primary" onClick={()=>{go('notes');setNotesSubject(0);setNotesMode('idioms');}}>前往成語庫</button></EmptyState>:!savedIdioms.length?<EmptyState title="沒有符合的收藏成語" description="試試其他成語、意思或例句關鍵字。"/>:<><div className="notes-grid">{savedIdioms.slice(listPage*20,(listPage+1)*20).map(entry=><IdiomCard key={entry.term} entry={entry} year="all" questions={qmap} exams={emap} saved onToggleSave={()=>idiomStar(entry.term)} onPractice={start} onViewExplanation={id=>setExplanation({questionId:id,context:'notes'})}/>)}</div>{savedIdioms.length>20&&<nav className="word-pagination" aria-label="收藏成語分頁"><button className="btn" disabled={listPage===0} onClick={()=>setListPage(page=>page-1)}>上一頁</button><span>{listPage+1} / {Math.ceil(savedIdioms.length/20)}</span><button className="btn" disabled={(listPage+1)*20>=savedIdioms.length} onClick={()=>setListPage(page=>page+1)}>下一頁</button></nav>}</>}</>:
       <><div className="filters"><input className="search" type="search" aria-label="搜尋收藏單字" placeholder="搜尋英文、中文意思或例句…" value={search} onChange={event=>{setSearch(event.target.value);setListPage(0);}}/></div><div className="section-head"><h2>我的單字卡 · {savedWords.length} 張</h2></div>
       {vocabularyError?<div role="alert"><p>單字卡暫時無法載入，你的收藏仍保留。</p><button className="btn" onClick={()=>setVocabularyRetry(value=>value+1)}>重新載入單字卡</button></div>:
        !study.vocabularyBookmarks.length?<EmptyState icon="chart" title="還沒有收藏單字" description="在英文題目的解析裡，點單字旁的「收藏」，就會加入這裡。"><button className="btn primary" onClick={()=>{go('bank');setSubject('1');}}>前往英文題庫</button></EmptyState>:
        !Object.keys(vocabulary).length?<LoadingState inline message="正在載入收藏單字…"/>:
        !savedWords.length?<EmptyState title="沒有符合的收藏單字" description="試試其他英文單字或中文關鍵字。"/>:
        <><dl className="vocabulary-explanations saved-vocabulary">{savedWords.slice(listPage*20,(listPage+1)*20).map(({id,item})=>{const q=qmap.get(item.questionId);return <VocabularyCard key={id} item={item} saved review onToggle={()=>{wordStar('',item);setListPage(page=>Math.min(page,Math.max(0,Math.ceil((savedWords.length-1)/20)-1)));}} source={q?`${q.year} 年 · 第 ${q.number} 題`:undefined} onSource={q?()=>start([q],`${q.year} 年 · ${q.subject} · 第 ${q.number} 題`):undefined}/>;})}</dl>{savedWords.length>20&&<div className="word-pagination"><button className="btn" disabled={listPage===0} onClick={()=>setListPage(page=>page-1)}>上一頁</button><span>{listPage+1} / {Math.ceil(savedWords.length/20)}</span><button className="btn" disabled={(listPage+1)*20>=savedWords.length} onClick={()=>setListPage(page=>page+1)}>下一頁</button></div>}</>}
       </>}
      </section></>;
  }else if(screen==='reports'){content=<><button className="btn" style={{marginBottom:20}} onClick={()=>go('backup')}>← 返回備份與資料</button><QuestionReports isAvailable={id=>qmap.has(id)} reports={reports.reports} signedIn={!!uid} message={reports.message} onRetry={reports.retry} onOpen={id=>{const q=qmap.get(id);if(q)start([q],'回報題目查核');}}/></>;}
  else if(screen==='practice'&&study.session){
    const session=study.session,q=qmap.get(session.ids[session.index])!;
    const incorrect=session.ids.filter(id=>Object.hasOwn(session.checked,id)&&!session.checked[id]),remaining=session.ids.filter(id=>!Object.hasOwn(session.checked,id));
    content=result?<PracticeResult session={session} questions={qmap} bank={bank} onRepeat={()=>start(session.ids.map(id=>qmap.get(id)!),session.title,session.examId)} onDashboard={()=>{go('overview');requestAnimationFrame(()=>document.getElementById('score-dashboard-title')?.scrollIntoView({block:'start'}));}}>{incorrect.length>0&&<button className="btn primary" onClick={()=>start(incorrect.map(id=>qmap.get(id)!), '本回合錯題')}>重練錯題</button>}{remaining.length>0&&<button className="btn" onClick={()=>{update(s=>{s.session!.index=session.ids.indexOf(remaining[0]);});setResult(false);}}>繼續未答題目</button>}<button className="btn" onClick={()=>go('overview')}>回到總覽</button></PracticeResult>:renderPractice({key:q.id,question:q,exam:emap.get(q.examId)!,session:session,study:study,onStar:()=>star(q.id),onReport:()=>setReportQuestionId(q.id),onViewExplanation:()=>setExplanation({questionId:q.id,context:'practice'}),onNote:value=>update(s=>{s.notes[q.id]=value;}),onChoice:letter=>update(s=>{if(Object.hasOwn(s.session!.checked,q.id))return;const choices=s.session!.choices[q.id]||[];s.session!.choices[q.id]=allowsMultipleChoices(q)?(choices.includes(letter)?choices.filter(l=>l!==letter):[...choices,letter].sort()):[letter];}),onSubmit:()=>update(s=>{if(Object.hasOwn(s.session!.checked,q.id))return;const choices=s.session!.choices[q.id]||[];if(choices.length)s.session!.checked[q.id]=recordAnswer(s,q,choices);completeAttempt(s,qmap,bank.exams);}),onMove:index=>{setExplanation(null);update(s=>{s.session!.index=Math.max(0,Math.min(index,s.session!.ids.length-1));});window.scrollTo({top:0});},onFinish:()=>{update(s=>{completeAttempt(s,qmap,bank.exams);});setExplanation(null);setResult(true);window.scrollTo({top:0});}});
  }else if(screen==='history')content=<><button className="btn personal-back" onClick={()=>go('settings')}>返回學習看板</button><Heading title="學習紀錄"/>{stats}<div className="bank-panel">{study.history.length?study.history.slice(0,100).map((h,i)=>{const q=qmap.get(h.id)!;return <article className="history-row" key={`${h.time}-${i}`}><span className={`result ${h.correct?'':'error'}`}><Icon name={h.correct?'check':'close'}/></span><button className="link" onClick={()=>start([q],`${q.year} 年 · 第 ${q.number} 題`)}>{q.year} 年 · {q.subject} · 第 {q.number} 題</button><span className="badge">{h.correct?'答對':'待複習'} · {h.answer}</span><time className="time">{new Date(h.time).toLocaleString('zh-TW')}</time></article>;}):<EmptyState title="還沒有學習紀錄" description="開始練習後，這裡就會記下你的學習足跡。"/>}</div></>;
  else if(screen==='backup')content=<><Heading title="備份與資料"/><div className="settings-grid"><section className="settings-card"><h2>我的學習備份</h2><button className="btn primary" onClick={exportBackup}>匯出備份</button><button className="btn" onClick={()=>fileRef.current?.click()}>匯入備份</button></section><section className="settings-card"><h2>官方試題與答案</h2><a className="btn" href="https://wwwq.moex.gov.tw/exam/wFrmExamQandASearch.aspx" target="_blank" rel="noopener noreferrer">考選部試題查詢 ↗</a></section></div><section className="settings-card" style={{marginTop:20}}><h2>題目問題回報</h2><button className="btn" onClick={()=>go('reports')}>查看待處理回報 · {reports.reports.filter(report=>report.status!=='resolved').length} 筆</button></section><section className="settings-card" style={{marginTop:20}}><h2>帳戶與來源</h2><p>{email}</p>{demo?<Link className="btn" href="/sign-in">Google 登入</Link>:signOutAction&&<button className="btn" onClick={()=>void signOutAction()}>登出</button>}<button className="btn" onClick={()=>go('history')}>查看學習紀錄</button>{examYears.map(y=><a key={y} className="btn ghost" href={`https://wwwq.moex.gov.tw/exam/wFrmExamQandASearch.aspx?e=${y}010&y=${y+1911}`} target="_blank" rel="noopener noreferrer">{y} 年官方來源 ↗</a>)}</section></>;
  else content=<PersonalDashboard bank={bank} study={study} now={activityNow} onNavigate={next=>{if(next==='favorites')setCollectionTab('questions');go(next);}} onWrong={()=>{go('favorites');setCollectionTab('wrong');}}/>;
  // Every entry point resolves through the same bank, session and dialog host.
  const mockReviewPaper=mockReview&&study.mockRuns.find(run=>run.id===mockReview.runId&&!run.resetAt)
   ?.papers.find(paper=>paper.subjectIndex===mockReview.subject&&paper.completedAt);
  const explanationTarget=resolveExplanation(explanation,{questions:qmap,session:study.session,screen,collectionTab,result,savedIds:savedExplanations.map(q=>q.id),mockReviewIds:mockReviewPaper?.ids,mockReviewIndex:mockReview?.index});
  const nextExplanation=()=>{
    if(!explanationTarget||explanationTarget.context==='notes')return;
    if(explanationTarget.context==='mock'){
      if(mockReview&&explanationTarget.nextId){
        setMockReview({...mockReview,index:mockReview.index+1});
        setExplanation({questionId:explanationTarget.nextId,context:'mock'});
      }
      return;
    }
    if(explanationTarget.context==='saved'){
      if(explanationTarget.nextId)setExplanation({questionId:explanationTarget.nextId,context:'saved'});
      return;
    }
    setExplanation(null);
    if(explanationTarget.isLast)setResult(true);
    else update(s=>{if(s.session)s.session.index+=1;});
    window.scrollTo({top:0});
  };
  return <><a className="skip-link" href="#main-content">跳到主要內容</a><aside className="sidebar"><button className="brand" onClick={()=>go('overview')}><BrandLogo/></button><div className="navlabel">我的學習空間</div><nav aria-label="主要導覽">{tabs.map(t=><button key={t.screen} data-screen={t.screen} className={`navitem ${(screen===t.screen||(isPersonalScreen(screen)&&t.screen==='settings'))?'active':''}`} onClick={()=>go(t.screen)} aria-current={screen===t.screen||(isPersonalScreen(screen)&&t.screen==='settings')?'page':undefined}><Icon name={t.icon}/><span>{names[t.screen]}</span>{t.screen==='wrong'?<span className="count">{activeWrong.length}</span>:t.screen==='favorites'?<span className="count">{collectionCount+activeWrong.length}</span>:null}</button>)}</nav></aside><main className="shell" id="main-content"><header className="topbar"><p className="crumb">統計儀表板 / {isPersonalScreen(screen)&&screen!=='settings'?`個人中心 / ${screen==='reports'?'備份與資料 / 題目回報':names[screen]}`:names[screen]}</p><div className="top-actions"><button className="source-pill" onClick={cloud.retry} aria-label={demo?'訪客模式，本機保存':syncLabels[cloud.status]}>{demo?'訪客模式 · 本機保存':syncLabels[cloud.status]}</button><button className="avatar" aria-label="開啟個人中心" onClick={()=>go('settings')}><Icon name="user"/></button></div></header><div className="page-content"><AppUpdateNotice storageKey={key} study={study} ready={loaded} canReload={demo||cloud.status!=='connecting'}/>{cloud.syncError&&<div className="notice sync-notice" role="alert"><p>{cloud.syncError} 最新作答尚未確認送達雲端，其他裝置可能仍顯示舊資料。</p><button className="btn" onClick={cloud.retry}>重新讀取並同步</button></div>}{saveError&&<p className="notice" role="alert">目前無法儲存到瀏覽器，請立即匯出備份。</p>}{isPersonalScreen(screen)?<PersonalCenter compact={compactNotes} screen={screen} email={email} demo={demo} onNavigate={go}>{screen==='settings'&&<SiteThemePicker theme={siteTheme} onChange={theme=>cloud.replace(previous=>({...previous,siteTheme:theme}))}/>}{content}</PersonalCenter>:content}</div><footer className="app-footer"><span>{brand.name}</span><button className="link" onClick={()=>go('settings')}>個人中心與學習資料</button></footer></main>{message&&<div className="react-toast" role="status">{message}</div>}<input hidden ref={fileRef} type="file" accept="application/json,.json" aria-label="匯入統計備份" onChange={e=>{const file=e.target.files?.[0];if(file)void importBackup(file);e.target.value='';}}/>{explanationTarget&&<ExplanationDialog key={explanationTarget.question.id} savedWords={study.vocabularyBookmarks} onToggleWord={item=>wordStar(explanationTarget.question.examId,item)} question={explanationTarget.question} onReport={()=>{setExplanation(null);setReportQuestionId(explanationTarget.question.id);}} bookmarked={(study.explanationBookmarks||[]).includes(explanationTarget.question.id)} onBookmark={()=>explanationStar(explanationTarget.question.id)} onClose={()=>setExplanation(null)} onNext={explanationTarget.context==='practice'||explanationTarget.nextId?nextExplanation:undefined} nextLabel={explanationTarget.context==='practice'&&explanationTarget.isLast?'查看本回合結果':'下一題 →'}/>}

{reportQuestionId&&qmap.has(reportQuestionId)&&<ReportDialog key={reportQuestionId} question={qmap.get(reportQuestionId)!} exam={emap.get(qmap.get(reportQuestionId)!.examId)!} answer={study.session?.choices[reportQuestionId]} signedIn={!!uid} onSave={reports.add} onClose={()=>setReportQuestionId(null)}/>}</>;
};
export default StudyApp;
