import content from '../data/memory-card-content.json' with {type:'json'};

const normalize=value=>value.normalize('NFKC').trim().replace(/\s+/g,' ');
/** IDs depend on the source note and concept, never array order or answer text. */
export const memoryCardId=(noteId,term)=>'memory-'+Array.from(`${noteId}:${normalize(term)}`).reduce((hash,char)=>BigInt.asUintN(64,(hash^BigInt(char.codePointAt(0)))*1099511628211n),14695981039346656037n).toString(16).padStart(16,'0');
export const validMemoryCardId=id=>typeof id==='string'&&/^memory-[a-f0-9]{16}$/.test(id);
export const memoryCardSearchText=card=>[
 card.term,card.back,card.sourceTitle,card.group,
 ...card.entries.flatMap(({term,meaning,review})=>[term,meaning,review?.definition,review?.example,review?.kk]),
].join(' ').toLocaleLowerCase();

export function buildMemoryCards(notes){
 return notes.flatMap(note=>{
  const points=note.id==='dp-course-3-3'?[{term:'資料鏈結層的責任',detail:'負責同一條鏈路上相鄰節點之間的訊框傳送，例如乙太網路或 Wi-Fi。'},...note.points]:note.points;
  return points.filter(point=>point.term.trim()&&point.detail.trim()).map(point=>{
   const id=memoryCardId(note.id,point.term);
   const edited=content[id];
   const front=edited?.front??point.term;
   const entries=edited?.entries??[];
   return {
    id,noteId:note.id,subjectIndex:note.subjectIndex,group:note.group,chapter:note.chapter||'',sourceTitle:note.title,
    term:front,front,back:edited?.meaning??(entries.length?'':point.detail),entries,english:note.track==='english',
   };
  });
 });
}
