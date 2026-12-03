'use client';
import {useId} from 'react';
import type {MemoryCard as Card,MemoryCardEntry} from '@/lib/memory-cards.mjs';
import VocabularyReview from './vocabulary-review';

function MemoryMeaning({entry}:{entry:MemoryCardEntry}){
 return entry.review?<VocabularyReview review={entry.review} meaning={entry.meaning} partOfSpeech={entry.partOfSpeech}/>:entry.meaning;
}

export default function MemoryCard({card,saved,onToggle,onRead,canSave=true,revealed=false,onFlip}:{card:Card;saved:boolean;onToggle:()=>void;onRead?:()=>void;canSave?:boolean;revealed?:boolean;onFlip?:()=>void}){
 const id=useId();
 const flipLabel=revealed?'翻回問題':'翻面查看答案';
 const displayLength=({meaning,review}:MemoryCardEntry)=>meaning.length+(review?.definition.length??0)+(review?.example.length??0);
 const tableFits=card.entries.length>1&&card.entries.length<=5&&card.entries.every(entry=>entry.term.length<=30&&displayLength(entry)<=150);
 return <article className={`memory-card memory-flashcard${saved?' memory-card-saved':''}`} aria-labelledby={`${id}-title`}>
  <h3 id={`${id}-title`} className="sr-only">{card.term}</h3>
  <div className="memory-flip-surface">
   <div className={`memory-flip-rotor${revealed?' is-flipped':''}`}>
    <div className="memory-face memory-front" aria-hidden={revealed}><p id={`${id}-front`} className="memory-card-question" lang={card.english?'en':undefined}>{card.front}</p></div>
    <div className="memory-face memory-back memory-card-answer" aria-hidden={!revealed}>
     <div id={`${id}-back`} className="memory-card-answer-text">
      {card.entries.length===0?<p>{card.back}</p>:card.entries.length===1?<MemoryMeaning entry={card.entries[0]}/>:<>
       {tableFits&&<table className="memory-comparison" aria-label="名詞釋義"><thead><tr><th scope="col">名詞</th><th scope="col">意思</th></tr></thead>
        <tbody>{card.entries.map(entry=><tr key={entry.term}><th scope="row" lang={card.english?'en':undefined}>{entry.term}</th><td><MemoryMeaning entry={entry}/></td></tr>)}</tbody>
       </table>}
       <ul className={`memory-entries${tableFits?' memory-entries-compact':''}`}>{card.entries.map(entry=><li key={entry.term}><strong lang={card.english?'en':undefined}>{entry.term}</strong><div><MemoryMeaning entry={entry}/></div></li>)}</ul>
      </>}
     </div>
    </div>
   </div>
   <button type="button" className="memory-flip-button" aria-pressed={revealed} aria-label={flipLabel} aria-describedby={`${id}-${revealed?'back':'front'}`} onClick={onFlip}/>
  </div>
  <footer className="memory-card-actions"><button className="btn" disabled={!canSave} aria-pressed={saved} aria-label={`${saved?'取消收藏':'收藏卡片'}：${card.term}`} onClick={onToggle}>{saved?'已收藏，點此取消':'收藏這張卡片'}</button>{onRead&&<button className="link" onClick={onRead}>閱讀完整重點</button>}{!canSave&&<small>正在讀取雲端收藏，請稍候</small>}</footer>
 </article>;
}
