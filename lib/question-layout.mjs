const han=/\p{Script=Han}/u;
const tableHint=/(?:如下表|下表|列表|表格|列聯表|ANOVA|次數分配|資料如下|分布如下|結果如下|莖葉圖|Stem-and-leaf|變異來源|自由度|平方和|標準誤|估計值|機率函數|資料表)/i;
const numeric=/^(?:[−-]?\d+(?:\.\d+)?%?|[①-⑳]|[a-eA-E]|[?？]|[○●]|[=＝]|[α-ωΑ-Ω])$/u;
const basicKeyword=/^(?:Dim\s+[A-Za-z]|(?:Sub|Function)\s+[A-Za-z_]\w*\s*\(|For\s+[A-Za-z_]\w*\s*=.+\sTo\s|Next(?:\s+[A-Za-z_]\w*)?$|Do\s+While\b|Loop$|Select\s+Case\b|Case\s+(?:Else|\d)|End\s+(?:If|Sub|Function|Select)$|Call\s+[A-Za-z_]\w*\s*\(|If\s+.+\sThen$|Print\s+.+|Else$)/i;
const basicAssignment=/^[A-Za-z_]\w*(?:\([^\n]*\))?\s*=\s*[^\n]+$/;

export const isCodeLine=line=>{
 const trimmed=line.trim();
 if(!trimmed)return false;
 if(!han.test(trimmed)&&basicKeyword.test(trimmed))return true;
 // Words such as “for”, “if” and “while” also begin ordinary English prose.
 // Require program syntax rather than classifying a line by a keyword alone.
 if(/^\$\s+|^#include\b/.test(trimmed))return true;
 if(/^[{}]+;?$/.test(trimmed))return true;
 if(/^\);$/.test(trimmed)||/^VALUES\s*\(/i.test(trimmed)||/^\(\d+\s*,\s*N?'[^']*'/.test(trimmed))return true;
 if(/^\}\s*else\b|^\{\s*(?:if|for|while|int|return)\b/i.test(trimmed))return true;
 if(/^struct\s+[A-Za-z_]\w*$/.test(trimmed))return true;
 if(/^(?:(?:export\s+)?(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*\(|def\s+[A-Za-z_]\w*\s*\([^\n]*\)\s*:|(?:try|else|finally)\s*[{:]\s*$)/.test(trimmed))return true;
 if(/^(?:if|for|while|switch|catch)\s*\(/i.test(trimmed))return true;
 if(/^else\s+(?:if\s*\(|return\b.*;|\{)/.test(trimmed))return true;
 if(/^(?:public|private|protected|static|final)?\s*(?:void|int|long|float|double|char|boolean|String|struct|class|interface|const|let|var)\s+\**[A-Za-z_$][\w$]*(?:\s*\[|\s*\(|\s*=|\s*[,;{]|\s+[A-Za-z_$][\w$]*\s*[(;=,{])/i.test(trimmed))return true;
 if(/^(?:SELECT\s+\S+|INSERT\s+INTO\b|UPDATE\s+\S+\s+SET\b|DELETE\s+FROM\b|CREATE\s+TABLE\b|ALTER\s+TABLE\b|DROP\s+TABLE\b|WHERE\s+\S+\s*(?:=|<|>|\(|LIKE\b))/i.test(trimmed))return true;
 if(/^FROM\s+\S+\s+\S+/.test(trimmed))return true;
 if(/^(?:return|break|continue|throw)\b.*;\s*}?$/.test(trimmed))return true;
 if(/^[A-Za-z_$*][\w.$*\[\]]*\s*(?:\([^\n]*\)\s*[;{]|(?:[+*/%-]?=|\+\+|--)\s*[^\n]*;)\s*$/.test(trimmed))return true;
 if(!han.test(trimmed)&&/^(?:printf|scanf|print|cout|cin)\b.*[;<>]/.test(trimmed))return true;
 return false;
};

// A bare assignment can also be a statistics formula. Only treat it as Basic
// when actual Basic control syntax appears nearby in the same snippet.
export const isCodeLineAt=(lines,index)=>isCodeLine(lines[index])||(
 !han.test(lines[index])&&basicAssignment.test(lines[index].trim())&&
 lines.slice(Math.max(0,index-8),index+9).some(line=>!han.test(line)&&basicKeyword.test(line.trim()))
);

export const isMarkedTableRow=line=>/^\s*\|(?:[^|]*\|){2,}\s*$/.test(line);
const markedCells=line=>line.trim().slice(1,-1).split('|').map(cell=>cell.trim());

function markedTableAt(lines,start){
 if(!isMarkedTableRow(lines[start]))return null;
 const rows=[];
 for(let index=start;index<lines.length&&isMarkedTableRow(lines[index]);index++){
  rows.push(markedCells(lines[index]));
 }
 const columns=rows[0].length;
 const columnHeaders=rows[1]?.every(cell=>/^---+$/.test(cell))??false;
 const data=columnHeaders?[rows[0],...rows.slice(2)]:rows;
 if(data.length<2||rows.some(row=>row.length!==columns))return null;
 return {block:{type:'table',rows:data,columnHeaders},length:rows.length};
}

const cellsOf=line=>{
 const trimmed=line.trim();
 if(!trimmed||isMarkedTableRow(trimmed)||/[。！？?!]$/.test(trimmed))return [];
 const wide=trimmed.split(/\s{2,}/).filter(Boolean);
 const cells=wide.length>=2?wide:trimmed.split(/\s+/).filter(Boolean);
 if(cells.length<2||cells.length>12||cells.some(cell=>cell.length>22))return [];
 const short=cells.filter(cell=>cell.length<=12).length;
 const values=cells.filter(cell=>numeric.test(cell)||/^\d/.test(cell)).length;
 return short===cells.length||values>=Math.ceil(cells.length/2)?cells:[];
};

const sameShape=(left,right)=>Math.abs(left.length-right.length)<=1;
const tableRunAt=(lines,start)=>{
 const rows=[];
 for(let index=start;index<lines.length;index+=1){
  const cells=cellsOf(lines[index]);
  if(!cells.length||isCodeLine(lines[index]))break;
  if(rows.length&&!sameShape(rows[0],cells))break;
  rows.push(cells);
 }
 const preceding=lines.slice(Math.max(0,start-2),start).join(' ');
 const enoughRows=rows.length>=3;
 const hinted=tableHint.test(preceding);
 return (rows.length>=2&&(enoughRows||hinted))?rows:[];
};

// The official 108-3d-1 paper compresses both functions into two lines.
// Match the verified source exactly; do not guess formatting for unrelated code.
const reviewedCodeLayouts=new Map([
 ["int func(int n) { if (n<10) return n; else return ((func(n/10) + n%10)%10); }\nint main(void) { int n = 1357; printf(\"%d\", func(n)); return 0; }","int func(int n) {\n    if (n < 10)\n        return n;\n    else\n        return ((func(n / 10) + n % 10) % 10);\n}\n\nint main(void) {\n    int n = 1357;\n    printf(\"%d\", func(n));\n    return 0;\n}"],
]);
const formatReviewedCode=lines=>{
 const source=lines.join('\n').trimEnd();
 return reviewedCodeLayouts.has(source)?reviewedCodeLayouts.get(source).split('\n'):lines;
};

/** Converts imported question text into display blocks without changing the source wording. */
export function questionLayout(value){
 const lines=value.replace(/\r\n?/g,'\n').split('\n');
 const blocks=[];
 let text=[];
 const flushText=()=>{if(text.some(line=>line.trim()))blocks.push({type:'text',lines:text});text=[];};
 for(let index=0;index<lines.length;){
  const marked=markedTableAt(lines,index);
  if(marked){
   flushText();
   blocks.push(marked.block);
   index+=marked.length;
   continue;
  }
  if(isCodeLineAt(lines,index)){
   flushText();
   const code=[];
   while(index<lines.length&&(isCodeLineAt(lines,index)||(!lines[index].trim()&&code.length)||(/^\s*else\s*$/.test(lines[index])&&index+1<lines.length&&isCodeLine(lines[index+1])))){code.push(lines[index]);index+=1;}
   blocks.push({type:'code',lines:formatReviewedCode(code)});
   continue;
  }
  const rows=tableRunAt(lines,index);
  if(rows.length){
   flushText();
   const [header,...body]=rows;
   const countries=body.length>0&&header.every(cell=>/^\d{4}\s*年$/.test(cell))&&body.every(row=>row.length===header.length+1&&/國$/.test(row[0]));
   if(countries)blocks.push({type:'table',rows:[['國家',...header],...body]});
   else if(rows.every(row=>row.length===header.length))blocks.push({type:'table',rows});
   else blocks.push({type:'text',lines:lines.slice(index,index+rows.length)});
   index+=rows.length;continue;
  }
  text.push(lines[index]);index+=1;
 }
 flushText();
 return blocks;
}
