'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Question,StudySession,StudyState,Exam } from '@/lib/types';
import Icon from './icons';
import {QuestionBookmarkButton,ReportQuestionButton,ProgressBar} from './study-ui';
import OfficialSourceLink from './official-source-link';
import QuestionFigure from './question-figure';
import QuestionText from './question-text';
import StatisticsReferenceLookup from './statistics-reference-lookup';
import {formatScore,questionScore,questionPoints,allowsMultipleChoices} from '../lib/scoring.mjs';
import {questionFigures} from '@/lib/question-figures.mjs';
import {MOCK_DURATION,formatDuration} from '@/lib/mock-exam.mjs';
export type QuestionPracticeProps = {mockReview?:boolean;examMode?:boolean;question:Question;exam:Exam;session:StudySession;study:StudyState;onChoice:(letter:string)=>void;onSubmit:()=>void;onMove:(index:number)=>void;onFinish:()=>void;onStar:()=>void;onViewExplanation:()=>void;onReport:()=>void;onNote:(value:string)=>void};
const QuestionPractice = ({mockReview=false,examMode=false,question:q,exam,session:s,study,onChoice,onSubmit,onMove,onFinish,onStar,onViewExplanation,onReport,onNote}:QuestionPracticeProps) => {
  const [fontSize,setFontSize]=useState(20);
  const [remainingMs,setRemainingMs]=useState(()=>s.examId&&s.startedAt?Math.max(0,MOCK_DURATION-(Date.now()-new Date(s.startedAt).getTime())):MOCK_DURATION);
  const finishRef=useRef(onFinish);
  finishRef.current=onFinish;
  const timeoutHandled=useRef(false);
  useEffect(()=>{
    if(!s.examId||!s.startedAt||mockReview)return;
    const startedAt=new Date(s.startedAt).getTime();
    const tick=()=>{
      const left=Math.max(0,MOCK_DURATION-(Date.now()-startedAt));
      setRemainingMs(left);
      if(left===0&&!timeoutHandled.current){timeoutHandled.current=true;finishRef.current();}
    };
    tick();
    const timer=window.setInterval(tick,1000);
    return()=>window.clearInterval(timer);
  },[s.examId,s.startedAt,mockReview]);
  const [noteDraft,setNoteDraft]=useState(()=>study.notes[q.id]||'');
  const noteDraftRef=useRef(noteDraft);
  const savedNoteRef=useRef(study.notes[q.id]||'');
  const noteCallbackRef=useRef(onNote);
  const noteTimerRef=useRef<ReturnType<typeof setTimeout>|null>(null);
  const questionCard=useRef<HTMLElement>(null);
  noteDraftRef.current=noteDraft;
  noteCallbackRef.current=onNote;
  const saveNote=(value:string)=>{
    if(value===savedNoteRef.current)return;
    savedNoteRef.current=value;
    noteCallbackRef.current(value);
  };
  useEffect(()=>{
    if(noteTimerRef.current)clearTimeout(noteTimerRef.current);
    noteTimerRef.current=setTimeout(()=>{
      noteTimerRef.current=null;
      if(noteDraft!==savedNoteRef.current){
        savedNoteRef.current=noteDraft;
        noteCallbackRef.current(noteDraft);
      }
    },500);
    return()=>{
      if(noteTimerRef.current)clearTimeout(noteTimerRef.current);
      noteTimerRef.current=null;
    };
  },[noteDraft]);
  useEffect(()=>()=> {
    if(noteTimerRef.current)clearTimeout(noteTimerRef.current);
    noteTimerRef.current=null;
    if(noteDraftRef.current!==savedNoteRef.current){
      savedNoteRef.current=noteDraftRef.current;
      noteCallbackRef.current(noteDraftRef.current);
    }
  },[]);

  useLayoutEffect(()=>{
    if(examMode||mockReview)questionCard.current?.scrollIntoView({block:'start',behavior:'instant'});
  },[examMode,mockReview,q.id,s.index]);

  const checked=Object.hasOwn(s.checked,q.id),selected=s.choices[q.id]||[],correct=s.checked[q.id];
  const answered=examMode?s.ids.filter(id=>s.choices[id]?.length).length:Object.keys(s.checked).length;
  const figure=questionFigures[q.id];
  return <><div className="practice-head"><div><h1>{s.title}</h1><p>{q.year} 年 · {q.subject} · 第 {q.number} 題</p></div><div className="right">{s.examId&&s.startedAt&&!mockReview&&<div className="mock-clock" role="timer" aria-label={`剩餘時間 ${formatDuration(remainingMs,true)}`}><strong>剩餘時間 <time>{formatDuration(remainingMs,true)}</time></strong></div>}<ReportQuestionButton onClick={onReport}/><OfficialSourceLink className="btn" exam={exam} question={q} kind="question">官方原卷 PDF ↗</OfficialSourceLink><button className="btn" onClick={onFinish}>{examMode?'提前交卷':'本回合結果'}</button></div></div>
    {exam.practiceNote&&<p className="notice">{exam.practiceNote}</p>}{exam.explanationStatus==='pending'&&<p className="notice">此為新收錄試卷，目前提供官方答案計分；逐題解析尚未編寫。{exam.subjectIndex===0&&'文言文翻譯與字詞說明可於「查看解析」閱讀。'}</p>}<div className="practice-layout"><section className="question-card" ref={questionCard}><header className="q-toolbar"><div className="left"><span className="num">{String(q.number).padStart(2,'0')}</span><span className="badge">{q.multi?'複選題 · 選出所有正確選項':allowsMultipleChoices(q)?'單選題 · 依更正公告可複記':'單選題'}</span></div><QuestionBookmarkButton bookmarked={study.bookmarks.includes(q.id)} onToggle={onStar}/></header>
    <div className="q-content"><div className="reading-tools"><span>閱讀字級</span><button className="btn" aria-label="縮小文字" disabled={fontSize<=18} onClick={()=>setFontSize(n=>n-2)}>A−</button><span>{fontSize}</span><button className="btn" aria-label="放大文字" disabled={fontSize>=28} onClick={()=>setFontSize(n=>n+2)}>A＋</button></div>
      {q.passage && <section className="question-passage" style={{fontSize}} aria-label="閱讀題組文章"><QuestionText text={q.passage}/></section>}
      <QuestionText className="question-stem" style={{fontSize}} text={q.stem}/>
      {figure?<QuestionFigure figure={figure}/>:q.hasVisual&&<div className="figure-reference"><p>如需確認原卷的排版或符號，可對照考選部試題。</p><OfficialSourceLink className="btn" exam={exam} question={q} kind="question">開啟官方原題（第 {q.page+1} 頁）</OfficialSourceLink></div>}
      <StatisticsReferenceLookup key={q.id} exam={exam} question={q}/>
      <div className="answer-list" role="group" aria-label={q.multi?'複選題選項':allowsMultipleChoices(q)?'可複記題選項':'單選題選項'}>{q.options.map(o=><button key={o.letter} style={{fontSize}} className={`option ${selected.includes(o.letter)?'selected':''} ${checked&&q.accepted.some(a=>a.includes(o.letter))?'correct':''} ${checked&&selected.includes(o.letter)&&!q.accepted.some(a=>a.includes(o.letter))?'wrong':''}`} onClick={()=>onChoice(o.letter)} disabled={checked&&!examMode} aria-pressed={selected.includes(o.letter)}><span className="letter">{o.letter}</span><QuestionText className="answer-text" text={o.text}/></button>)}</div>
      {checked && <div className={`feedback ${correct?'':'wrong'}`} role="status"><strong><Icon name={correct?'check':'wrong'}/>{correct?'答對了，繼續累積。':mockReview?'這題還需要複習。':'這題已收進錯題本。'}</strong><p>你的答案：{selected.join('、')||'未作答'}　正確答案：{q.allCredit?'本題一律給分':q.accepted.map(a=>a.split('').join('、')).join(' 或 ')}</p>{q.correction&&<p>官方更正：{q.correction}</p>}<p>本題得分：{formatScore(questionScore(q,selected))} / {questionPoints(q)} 分</p>{q.multi&&<p>{mockReview?'複選題已套用部分給分。':'複選題已套用部分給分；未完全選對仍保留在錯題本。'}</p>}<div className="official-links"><OfficialSourceLink exam={exam} question={q} kind="answer">官方標準答案 PDF ↗</OfficialSourceLink><OfficialSourceLink exam={exam} question={q} kind="correction">更正答案 ↗</OfficialSourceLink></div></div>}
      {checked&&<div className="explanation-launch"><button className="btn" onClick={onViewExplanation} aria-haspopup="dialog">查看解析</button><small>點開白話詳解與逐選項說明</small></div>}
      <div className="question-actions"><button className="btn" disabled={s.index===0} onClick={()=>onMove(s.index-1)}>← 上一題</button><small>本回合 {s.index+1} / {s.ids.length}</small>{checked?<button className="btn primary" onClick={s.index===s.ids.length-1?onFinish:()=>onMove(s.index+1)}>{s.index===s.ids.length-1?'查看結果':'下一題 →'}</button>:<button className="btn primary" onClick={onSubmit} disabled={!selected.length}>{examMode?'保存並下一題':'確認答案'}</button>}</div>
      {!checked&&s.index<s.ids.length-1&&<button className="link skip" onClick={()=>onMove(s.index+1)}>先跳過這題 →</button>}
    </div></section><aside className="practice-aside"><div className="aside-card"><h3>我的筆記</h3><textarea className="notes" value={noteDraft} onChange={e=>setNoteDraft(e.target.value)} onBlur={()=>saveNote(noteDraftRef.current)} maxLength={10000} placeholder="寫下記憶線索、觀念或單字…" aria-label="這一題的學習筆記"/><p className="note-state">自動保存；同步狀態請見頁面上方</p></div><div className="aside-card"><h3>本回合進度 {answered} / {s.ids.length}</h3><ProgressBar value={answered} total={s.ids.length} label="本回合作答進度"/><details className="question-navigation" open><summary>選擇題號</summary><div className="palette">{s.ids.map((id,i)=><button key={id} className={`${i===s.index?'current':''} ${examMode?(s.choices[id]?.length?'done':''):Object.hasOwn(s.checked,id)?s.checked[id]?'done':'error':''}`} onClick={()=>onMove(i)} aria-label={`跳到本回合第 ${i+1} 題`}>{i+1}</button>)}</div></details></div></aside></div></>;
};
export default QuestionPractice;
