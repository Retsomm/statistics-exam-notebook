'use client';
import {useDeferredValue,useEffect,useMemo,useRef,useState} from 'react';
import notesData from '@/data/study-notes.json';
import courseData from '@/data/data-processing-course.json';
import statisticsData from '@/data/statistics-course.json';
import idiomsData from '@/data/idioms.json';
import {filterIdioms} from '@/lib/idioms.mjs';
import IdiomCard from './idiom-card';
import type {Bank,Question,SavedVocabulary,Vocabulary} from '@/lib/types';
import {PageHeading,EmptyState,LoadingState} from './study-ui';
import VocabularyCard from './vocabulary-card';
import NoteRichSections from './note-rich-sections';
import MemoryDeck from './memory-deck';
import {buildMemoryCards,memoryCardSearchText} from '@/lib/memory-cards.mjs';
import StudyNoteCard, {type StudyNote} from './study-note-card';
const allNotes:StudyNote[]=[...notesData.notes,...courseData.notes,...statisticsData.notes];

type Props={subject:number|null;setSubject:(subject:number|null)=>void;presentation:'cards'|'notes';setPresentation:(presentation:'cards'|'notes')=>void;progressStorageKey:string;canSaveMemory:boolean;savedMemory:string[];onToggleMemory:(id:string)=>void;bank:Bank;vocabulary:Record<string,SavedVocabulary>;vocabularyError:boolean;onRetryWords:()=>void;savedWords:string[];savedIdioms:string[];onToggleWord:(examId:string,item:Vocabulary)=>void;onToggleIdiom:(term:string)=>void;onPractice:(questions:Question[],title:string)=>void;onViewExplanation:(id:string)=>void};
const pageSize=8,wordPageSize=20;
export default function StudyNotes({subject,setSubject,presentation,setPresentation,progressStorageKey,canSaveMemory,savedMemory,onToggleMemory,bank,vocabulary,vocabularyError,onRetryWords,savedWords,savedIdioms,onToggleWord,onToggleIdiom,onPractice,onViewExplanation}:Props){
 const [onlySaved,setOnlySaved]=useState(false);
 const [chapter,setChapter]=useState('all');
 const [group,setGroup]=useState('all'),[search,setSearch]=useState(''),[mode,setMode]=useState<'notes'|'english'|'words'|'idioms'>('notes'),[page,setPage]=useState(0),[wordYear,setWordYear]=useState('all');
 const cardSection=useRef<HTMLDivElement>(null);
 const query=useDeferredValue(search.trim().toLocaleLowerCase());
 const questions=useMemo(()=>new Map(bank.questions.map(q=>[q.id,q])),[bank]);
 const exams=useMemo(()=>new Map(bank.exams.map(e=>[e.id,e])),[bank]);
 const saved=useMemo(()=>new Set(savedWords),[savedWords]);
 const savedIdiomSet=useMemo(()=>new Set(savedIdioms),[savedIdioms]);
 const subjectNotes=useMemo(()=>allNotes.filter(note=>note.subjectIndex===subject&&(subject!==1||note.track===(mode==='notes'?'civics':'english'))),[subject,mode]);
 const groups=[...new Set(subjectNotes.map(note=>note.group))];
 const activeCourse=subject===2?statisticsData:courseData;
 const professional=subject===2||subject===3||(subject===1&&mode==='notes');
 const covered=new Set(subjectNotes.flatMap(note=>note.questionIds)).size;
 const subjectTotal=bank.questions.filter(q=>q.subjectIndex===subject&&(subject!==1||q.number<=35)).length;
 const scopedNotes=useMemo(()=>subjectNotes.filter(note=>(chapter==='all'||note.chapter===chapter)&&(group==='all'||note.group===group)),[subjectNotes,chapter,group]);
 const filtered=useMemo(()=>scopedNotes.filter(note=>!query||JSON.stringify([note.title,note.lead,note.points,note.example,note.trap,note.recall,note.answer,note.mnemonic,note.sections,note.vocabularyIds?.map(id=>vocabulary[id]),note.questionIds,note.questionIds.map(id=>{const q=questions.get(id);return q?`${q.year} 年 第 ${q.number} 題 ${q.stem}`:'';})]).toLocaleLowerCase().includes(query)),[scopedNotes,query,questions,vocabulary]);
 const savedMemorySet=useMemo(()=>new Set(savedMemory),[savedMemory]);
 const memoryCards=useMemo(()=>{
  const matchingSourceIds=new Set(scopedNotes.filter(note=>note.questionIds.includes(query)).map(note=>note.id));
  return buildMemoryCards(scopedNotes).filter(card=>(!onlySaved||savedMemorySet.has(card.id))&&(!query||memoryCardSearchText(card).includes(query)||matchingSourceIds.has(card.noteId)));
 },[scopedNotes,onlySaved,savedMemorySet,query]);
 const words=useMemo(()=>Object.entries(vocabulary).filter(([,item])=>(wordYear==='all'||questions.get(item.questionId)?.year===Number(wordYear))&&(!query||[item.word,item.meaning,item.partOfSpeech,item.review?.kk,item.review?.definition,item.review?.example,item.usage].join(' ').toLocaleLowerCase().includes(query))).sort((a,b)=>a[1].word.localeCompare(b[1].word,'en')||a[0].localeCompare(b[0])),[vocabulary,wordYear,query,questions]);
 const idioms=useMemo(()=>filterIdioms(idiomsData.entries,{query,year:wordYear,questions}),[query,wordYear,questions]);
 const isWords=subject===1&&mode==='words',isIdioms=subject===0&&mode==='idioms',isDictionary=isWords||isIdioms,isCards=!isDictionary&&presentation==='cards',total=isWords?words.length:isIdioms?idioms.length:isCards?memoryCards.length:filtered.length,size=isDictionary?wordPageSize:isCards?memoryCards.length||1:pageSize;
 useEffect(()=>{
  if(subject!==null&&isCards)cardSection.current?.scrollIntoView({block:'start'});
 },[subject,isCards]);
 const pageCount=Math.ceil(total/size);
 const currentPage=Math.min(page,Math.max(0,pageCount-1));
 const pageNumbers=[...new Set([
  1,2,currentPage,currentPage+1,currentPage+2,pageCount-1,pageCount,
 ].filter(number=>number>=1&&number<=pageCount))].sort((a,b)=>a-b);

 const pageButtons=pageNumbers.flatMap((number,index)=>{
  const previous=pageNumbers[index-1];
  const button={number,label:String(number)};
  if(index===0||number-previous===1)return [button];
  const skippedPage=number<=currentPage+1?number-1:previous+1;
  return [{number:skippedPage,label:'…'},button];
 });

 function goToPage(number:number){
  if(number===currentPage+1)return;
  setPage(number-1);
  document.querySelector('.notes-subject-title')?.scrollIntoView({block:'start'});
 }
 function wordCards(entries:[string,SavedVocabulary][]){return <dl className="vocabulary-explanations saved-vocabulary">{entries.map(([id,item])=>{const q=questions.get(item.questionId);return <VocabularyCard key={id} item={item} saved={saved.has(id)} onToggle={()=>onToggleWord(q?.examId||'',item)} source={q?`${q.year} 年 · 第 ${q.number} 題 · 回到原題`:undefined} onSource={q?()=>onPractice([q],`單字練習 · ${item.word}`):undefined}/>;})}</dl>;}
 function topicWords(note:StudyNote){if(!note.vocabularyIds?.length)return undefined; const entries=note.vocabularyIds.flatMap(id=>vocabulary[id]?[[id,vocabulary[id]] as [string,SavedVocabulary]]:[]);return <details className="note-topic-words"><summary>本主題單字與片語 · {note.vocabularyIds.length} 張</summary>{vocabularyError?<div role="alert"><p>單字內容暫時無法載入。</p><button className="btn" onClick={onRetryWords}>重新載入單字</button></div>:entries.length<note.vocabularyIds.length?<LoadingState inline message="正在載入本主題單字…"/>:wordCards(entries)}</details>;}
 function changeSubject(next:number|null){setChapter('all');setSubject(next);setGroup('all');setMode('notes');setSearch('');setPage(0);setWordYear('all');}
 const renderPagination=(position:'上方'|'下方')=>pageCount>1&&<nav className="word-pagination" aria-label={`重點整理分頁（${position}）`} style={position==='上方'?{marginBottom:16}:undefined}>
   {pageButtons.map(({number,label})=>{
    const isCurrent=number===currentPage+1;
    return <button
      key={number}
      type="button"
      className={isCurrent?'btn primary':'btn'}
      aria-label={`第 ${number} 頁`}
      aria-current={isCurrent?'page':undefined}
      onClick={()=>goToPage(number)}
     >{label}</button>;
   })}
   {currentPage+1<pageCount&&<button type="button" className="btn" style={{flex:"0 0 auto",maxWidth:"none",paddingInline:4}} onClick={()=>goToPage(currentPage+2)}>下一頁</button>}
  </nav>;
 const reviewingCards=subject!==null&&isCards;
 return <>
  {reviewingCards?<button className="btn personal-back" onClick={()=>{
   changeSubject(null);
   window.scrollTo({top:0});
  }}>返回科目選擇</button>:<PageHeading title="重點整理"/>}
  {!reviewingCards&&!isDictionary&&<div className="memory-mode" role="group" aria-label="重點閱讀方式"><button className={`btn ${presentation==='cards'?'primary':''}`} aria-pressed={presentation==='cards'} onClick={()=>{setPresentation('cards');setPage(0);}}>記憶卡片</button><button className={`btn ${presentation==='notes'?'primary':''}`} aria-pressed={presentation==='notes'} onClick={()=>{setPresentation('notes');setPage(0);}}>完整重點</button></div>}
  {!reviewingCards&&<div className="notes-subjects" role="group" aria-label="重點整理科目">{bank.subjects.map((name,index)=><button className={`btn ${subject===index?'primary':''}`} key={name} aria-pressed={subject===index} onClick={()=>changeSubject(index)}>{name}<small>{allNotes.filter(note=>note.subjectIndex===index).length} 個主題{index===1?' ＋ 單字庫':index===0?' ＋ 成語庫':''}</small></button>)}</div>}
  {subject!==null&&<>
  <h2 className="notes-subject-title">{bank.subjects[subject]}</h2>
  {reviewingCards&&<div className="memory-mode"><label className="checkbox"><input type="checkbox" checked={onlySaved} onChange={e=>{setOnlySaved(e.target.checked);setPage(0);}}/>只看收藏卡片</label></div>}
  {subject===2&&!isCards&&<details className="statistics-guide"><summary>統計符號與閱讀方式</summary><NoteRichSections sections={statisticsData.guide}/></details>}
  {professional&&!isCards&&<section className="course-outline" aria-label={subject===1?'公民學習路線':'專業科目學習路線'}><h3>{subjectNotes.length} 個合併主題 · {covered} / {subjectTotal} 題已對應</h3><ol>{groups.map(name=><li key={name}><button className="btn" aria-pressed={group===name} onClick={()=>{setChapter('all');setGroup(name);setPage(0);setSearch('');}}>{name}<small>{subjectNotes.filter(n=>n.group===name).length} 個主題</small></button></li>)}</ol><button className="link" onClick={()=>{setChapter('all');setGroup('all');setPage(0);setSearch('');}}>顯示整科學習順序</button></section>}
  {subject===0&&!isCards&&<div className="notes-mode" role="group" aria-label="國文內容">{(['notes','idioms'] as const).map(next=><button key={next} className={`btn ${mode===next?'primary':''}`} aria-pressed={mode===next} onClick={()=>{setMode(next);setGroup('all');setPage(0);setSearch('');setWordYear('all');}}>{next==='notes'?'國文重點':`歷屆成語庫 · ${idiomsData.entries.length}`}</button>)}</div>}
  {subject===1&&<div className="notes-mode" role="group" aria-label="公民與英文內容"><button className={`btn ${mode==='notes'?'primary':''}`} aria-pressed={mode==='notes'} onClick={()=>{setMode('notes');setGroup('all');setPage(0);setSearch('');}}>{isCards?'公民卡片':'公民重點'}</button><button className={`btn ${mode==='english'?'primary':''}`} aria-pressed={mode==='english'} onClick={()=>{setMode('english');setGroup('all');setPage(0);setSearch('');}}>{isCards?'英文卡片':'英文主題重點'}</button>{!isCards&&<button className={`btn ${mode==='words'?'primary':''}`} aria-pressed={mode==='words'} onClick={()=>{setMode('words');setGroup('all');setPage(0);setSearch('');}}>全部單字與片語</button>}</div>}
  <div className="notes-filters"><label>搜尋{isWords?'單字':isIdioms?'成語':'重點'}<input className="search" type="search" value={search} placeholder={isWords?'英文、中文意思、用法…':isIdioms?'成語、意思、例句，例如：別無長物…':'例如：平均數、SQL、115-3d-15…'} onChange={e=>{setChapter('all');setSearch(e.target.value);setPage(0);}}/></label>{isDictionary?<label>題目年度<select className="select" value={wordYear} onChange={e=>{setWordYear(e.target.value);setPage(0);}}><option value="all">全部年度</option>{[...new Set(bank.exams.map(e=>e.year))].map(year=><option key={year} value={year}>{year} 年</option>)}</select></label>:<label>主題分類<select className="select" value={group} onChange={e=>{setChapter('all');setGroup(e.target.value);setPage(0);}}><option value="all">全部主題</option>{groups.map(name=><option key={name}>{name}</option>)}</select></label>}</div>
  {(subject===2||subject===3)&&<label className="course-chapter-select">選擇{subject===2?'統計學':'資料處理'}章節<select className="select" value={chapter} onChange={e=>{setChapter(e.target.value);setGroup('all');setSearch('');setPage(0);}}><option value="all">全部 {activeCourse.notes.length} 節</option>{activeCourse.notes.map(note=><option key={note.id} value={note.chapter}>{note.title}</option>)}</select></label>}
  <p className="text-muted" role="status">{isWords?`找到 ${total} 筆單字／片語語境卡`:isIdioms?`找到 ${total} 筆成語／熟語（重複出題合併）`:isCards?`找到 ${total} 張記憶卡片`:`找到 ${total} 個重點主題`}{total>size?` · 第 ${currentPage+1} / ${pageCount} 頁`:''}</p>
  {!isDictionary&&renderPagination('上方')}
  {isIdioms?<>{renderPagination('上方')}{!idioms.length?<EmptyState title="沒有符合的成語" description="試試成語中的幾個字、中文意思，或切換全部年度。"/>:<div className="notes-grid">{idioms.slice(currentPage*size,(currentPage+1)*size).map(entry=><IdiomCard key={entry.term} entry={entry} year={wordYear} questions={questions} exams={exams} saved={savedIdiomSet.has(entry.term)} onToggleSave={()=>onToggleIdiom(entry.term)} onPractice={onPractice} onViewExplanation={onViewExplanation}/>)}</div>}<p className="text-muted">延伸查詢：<a href="https://dict.idioms.moe.edu.tw/" target="_blank" rel="noopener noreferrer">教育部成語典 ↗</a> · <a href="https://dict.revised.moe.edu.tw/" target="_blank" rel="noopener noreferrer">重編國語辭典修訂本 ↗</a> · 整理日期：{idiomsData.updatedAt}</p></>:isWords?<>{renderPagination('上方')}{vocabularyError?<div role="alert"><p>單字內容暫時無法載入。</p><button className="btn" onClick={onRetryWords}>重新載入單字</button></div>:!Object.keys(vocabulary).length?<LoadingState inline message="正在載入單字重點…"/>:!words.length?<EmptyState title="沒有符合的單字" description="試試其他單字、中文意思或年度。"/>:wordCards(words.slice(currentPage*size,(currentPage+1)*size))}</>:
   isCards?<div ref={cardSection}>{!memoryCards.length?<EmptyState title={onlySaved?'目前範圍沒有收藏卡片':'沒有符合的記憶卡片'} description="試試其他科目、章節或關鍵字；也可以取消「只看收藏卡片」。"/>:<MemoryDeck key={`${subject}:${mode}:${group}:${chapter}:${query}:${onlySaved}`} progressKey={`${progressStorageKey}:memory-deck:${JSON.stringify([subject,mode,group,chapter,query,onlySaved])}`} cards={memoryCards} saved={savedMemorySet} canSave={canSaveMemory} onToggle={onToggleMemory} onRead={card=>{const note=allNotes.find(n=>n.id===card.noteId);if(note){setPresentation('notes');setGroup('all');setChapter(note.chapter||'all');setSearch(note.chapter?'':note.title);setPage(0);}}}/>}</div>:
   !filtered.length?<EmptyState title="沒有符合的重點" description="換個關鍵字或選擇其他主題分類。"/>:<div className="notes-grid">{filtered.slice(currentPage*size,(currentPage+1)*size).map(note=><StudyNoteCard key={note.id} note={note} vocabularyContent={topicWords(note)} questions={questions} exams={exams} onPractice={onPractice} onViewExplanation={onViewExplanation}/>)}</div>}
  {renderPagination('下方')}
  </>}
 </>;
}
