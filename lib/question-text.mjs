import {restoreChineseBlanks} from './chinese-blanks.mjs';
import {restoreEnglishBlanks} from './english-blanks.mjs';
import {applyQuestionTables} from './statistics-question-tables.mjs';
import {isCodeLineAt,isMarkedTableRow} from './question-layout.mjs';

const han = /\p{Script=Han}/u;
const sentenceEnd = /[。！？.!?][」』”’"')）]*$/u;
const itemStart = /^(?:[甲乙丙丁戊己庚辛壬癸][：:、．]|[①-⑳]|[1-9][、．.)）]|[1-9](?=[\u4e00-\u9fff])|[（(][一二三四五六七八九十\d]+[）)]|(?:BT|NT|RT)\d*\s)/u;
const promptStart = /^(?:根據(?:上|前)|依據(?:上|前)|下列(?:選項|敘述|何者)|以上(?:出自|詞語|敘述)|請(?:問|選))/u;
// Multiple wide column gaps distinguish extracted tables from prose and slots.
const isTableRow = line => (line.trim().match(/\S[ \t]{2,}(?=\S)/g)||[]).length >= 2;
const twoColumnTableLines=lines=>{
 const marked=new Set();
 for(let start=0;start<lines.length;start++){
  const rows=[];
  for(let index=start;index<lines.length;index++){
   const cells=lines[index].trim().split(/[ \t]{2,}/);
   if(cells.length!==2||cells.some(cell=>!cell||cell.length>22))break;
   rows.push(cells);
  }
  if(rows.length>=3&&rows.slice(1).every(row=>/^[−-]?\d+(?:\.\d+)?%?$/.test(row[1]))){
   rows.forEach((_,offset)=>marked.add(start+offset));start+=rows.length-1;
  }
 }
 return marked;
};
const joinSpace = (left,right) => {
 const a=left.at(-1),b=right[0];
 if(/[A-Za-z]-$/.test(left)&&/^[A-Za-z]/.test(right))return '';
 if(han.test(a)||han.test(b)||/[，。；：！？、「『（]/u.test(a)||/[，。；：！？、」』）]/u.test(b))return '';
 return ' ';
};

/** Reflow physical PDF lines without editing wording, answer slots or raw text.
 * Paragraph indentation is meaningful in English passages; Chinese extraction
 * indents every wrapped line, so it cannot by itself imply a paragraph.
 */
export function reflowQuestionText(value,{passage=false,preserveLayout=false}={}){
 if(!value||preserveLayout)return value;
 const lines=value.replace(/\r\n?/g,'\n').replace(/([?？。])\s+(?=(?:void|int|long|float|double|char)\s+[A-Za-z_]\w*\s*\([^\n)]*\)\s*\{)/g,'$1\n').split('\n');
 const twoColumns=twoColumnTableLines(lines);
 let result='',previous='',previousRaw='',blank=false,previousCode=false;
 for(const [index,raw] of lines.entries()){
  const code=isCodeLineAt(lines,index);
  const line=code?raw.replace(/\s+$/,''):raw.trim();
  if(!line){blank=true;continue;}
  if(!result){result=line;previous=line;previousRaw=raw;previousCode=code;blank=false;continue;}
  const markedTable=isMarkedTableRow(raw)||isMarkedTableRow(previousRaw);
  const table=markedTable||isTableRow(raw)||isTableRow(previousRaw)||twoColumns.has(index)||twoColumns.has(index-1);
  const codeBlock=code||previousCode;
  const paragraph=blank&&(markedTable||sentenceEnd.test(previous));
  const indentedParagraph=passage&&/^[ \t]{2,}\S/.test(raw)&&sentenceEnd.test(previous);
  const prompt=promptStart.test(line)&&/[。！？?!：:」』）)]$/.test(previous);
  const structural=itemStart.test(line)||table||prompt||codeBlock;
  const separator=codeBlock?'\n':paragraph||indentedParagraph?'\n\n':structural?'\n':joinSpace(previous,line);
  result+=separator+line;
  previous=line;previousRaw=raw;previousCode=code;blank=false;
 }
 return result;
}

// Restore verified superscripts lost during PDF text extraction, only for reviewed questions.
const reviewedExponents=new Map([['1012 byte','10¹² byte'],['1015 byte','10¹⁵ byte'],['1018 byte','10¹⁸ byte'],['1021 byte','10²¹ byte']]);
const reviewedTwosComplement=new Map([['-2n-1','-2ⁿ⁻¹'],['-2n-1+1','-2ⁿ⁻¹ + 1'],['-2n','-2ⁿ'],['-2n+1','-2ⁿ + 1']]);
const reviewedTimeComplexity=new Map([
 ['(logN)4','(log N)⁴'],
 ['N(logN)3','N(log N)³'],
 ['N2(logN)2','N²(log N)²'],
 ['N3logN','N³ log N'],
]);
const reviewedPetabyte=new Map([['106','10⁶'],['109','10⁹'],['1012','10¹²'],['1015','10¹⁵']]);
const normalizeExponentText=text=>text.replace(/\s+/g,'').replace(/−/g,'-');
const restoreReviewedExponent=(id,text)=>{
 const normalized=normalizeExponentText(text);
 if(id==='110-3d-30')return reviewedTimeComplexity.get(normalized)??text;
 if(id==='110-3d-43')return reviewedExponents.get(text.trim())??text;
 if(id==='110-3d-44')return reviewedTwosComplement.get(normalized)??text;
 if(id==='111-3d-10')return reviewedPetabyte.get(normalized)??text;
 return text;
};

/** All question surfaces receive the same display-ready question at load time. */
export function prepareQuestionText(original){
 const q=restoreChineseBlanks(restoreEnglishBlanks(applyQuestionTables(original)));
 return {...q,
  stem:reflowQuestionText(q.stem),
  passage:reflowQuestionText(q.passage,{passage:true,preserveLayout:q.examId==='111-1'&&q.number>=46}),
  options:q.options.map(option=>({...option,text:restoreReviewedExponent(q.id,reflowQuestionText(option.text))})),
 };
}

/** A question list heading previews the prompt before any marked data table. */
export function questionTextPreview(value,length){
 const lines=value.split('\n');
 const table=lines.findIndex(isMarkedTableRow);
 const prompt=table<0?value:lines.slice(0,table).join('\n').trimEnd();
 return prompt.slice(0,length);
}
