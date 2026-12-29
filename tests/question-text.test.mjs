import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {reflowQuestionText} from '../lib/question-text.mjs';
const bank=JSON.parse(readFileSync(new URL('../data/bank.json',import.meta.url)));
test('new professional question text remains available on small screens',()=>{for(const q of bank.questions.filter(q=>q.subjectIndex>1)){assert.ok(q.stem.trim(),q.id);for(const option of q.options)assert.ok(option.text.trim(),q.id+option.letter);}});
test('code in a question keeps its lines and indentation',()=>{const source='下列程式輸出為何？\nfor (int i = 0; i < 3; i++) {\n  printf("%d", i);\n}';const output=reflowQuestionText(source);assert.match(output,/for \(int i = 0; i < 3; i\+\+\) \{\n  printf/);assert.match(output,/printf\("%d", i\);\n\}/);});
import {questionLayout} from '../lib/question-layout.mjs';
test('statistics data rows render as an accessible table block',()=>{
 const layout=questionLayout('投票結果如下表：\n性別 支持 未定 反對 總數\n女 180 80 40 300\n男 150 20 30 200');
 const table=layout.find(block=>block.type==='table');
 assert.deepEqual(table?.rows,[['性別','支持','未定','反對','總數'],['女','180','80','40','300'],['男','150','20','30','200']]);
});
test('shell and SQL snippets stay in one code block',()=>{
 const layout=questionLayout('執行下列指令：\n$ mkdir exam\n$ cd exam\n$ ls | wc -l');
 assert.deepEqual(layout.filter(block=>block.type==='code').map(block=>block.lines.join('\n')),['$ mkdir exam\n$ cd exam\n$ ls | wc -l']);
});
test('classical Chinese punctuation is rendered as reading text instead of code',()=>{
 const source='有亡國，有亡天下。亡國與亡天下奚辨？曰：易姓改號，謂之亡國;仁義充塞，謂之亡天下。\n根據上文，下列敘述何者錯誤？';
 const reflowed=reflowQuestionText(source);
 const layout=questionLayout(reflowed);
 assert.equal(layout.some(block=>block.type==='code'),false);
 assert.equal(layout.map(block=>block.lines?.join('\n')).join('\n'),source);
});
test('non-keyword C statements ending in semicolons remain code',()=>{
 const layout=questionLayout('下列程式輸出為何？\nprocessArray(arr + 2, 3);\nfoo();');
 assert.deepEqual(layout.filter(block=>block.type==='code').map(block=>block.lines.join('\n')),['processArray(arr + 2, 3);\nfoo();']);
});

import {prepareQuestionText,questionTextPreview} from '../lib/question-text.mjs';
test('108 civics question 31 keeps each year aligned with country and data',()=>{
 const q=prepareQuestionText(bank.questions.find(q=>q.id==='108-1-31'));
 const table=questionLayout(q.stem).find(block=>block.type==='table');
 assert.deepEqual(table.rows,[['國家','2013 年','2014 年','2015 年'],['甲國','100','125','155'],['乙國','100','160','200'],['丙國','100','175','229'],['丁國','100','110','143']]);
});
test('ambiguous missing cells do not become a misleading table',()=>{
 const raw=bank.questions.find(q=>q.id==='111-1-25');
 const q=prepareQuestionText({...raw,id:'unreviewed-civics-table'});
 assert.equal(questionLayout(q.stem).some(block=>block.type==='table'),false);
});

test('112 English passport passage and choices remain normal reading text',()=>{
 for(let number=46;number<=50;number++){
  const q=prepareQuestionText(bank.questions.find(q=>q.id===`112-1-${number}`));
  assert.ok(q.passage.includes('____46____'));
  assert.ok(q.passage.includes('____50____'));
  for(const text of [q.passage,q.stem,...q.options.map(option=>option.text)]){
   assert.ok(questionLayout(text).every(block=>block.type==='text'),q.id+': '+text);
  }
 }
});
test('all imported Chinese, civics-English and statistics reading stays out of code blocks',()=>{
 for(const original of bank.questions.filter(q=>q.subjectIndex!==3)){
  const q=prepareQuestionText(original);
  for(const text of [q.stem,q.passage,...q.options.map(option=>option.text)].filter(Boolean)){
   assert.equal(questionLayout(text).some(block=>block.type==='code'),false,q.id+': '+text);
  }
 }
});
test('real C programs and SQL statements retain their lines without surrounding prose',()=>{
 for(const [id,expected] of [
  ['115-3d-34','processArray(arr + 2, 3);'],
  ['114-3d-18','else if (x%2==0) return f(x/2);'],
  ['113-3d-11','int *p1;'],
  ['108-3d-15','{int i=1, j =17,x=13;'],
  ['106-3d-45','{ for (j=1; j<5; j++)'],
  ['108-3d-9',"(4, N'Alice', '1973-1-1', 38000);"],
  ['114-3d-49',');'],
  ['110-3d-35','int ds(int n){'],
 ]){
  const q=prepareQuestionText(bank.questions.find(q=>q.id===id));
  const code=questionLayout(q.stem).filter(block=>block.type==='code');
  assert.equal(code.length,1,id);
  assert.ok(code[0].lines.join('\n').includes(expected),id);
  assert.ok(!code[0].lines.join('\n').includes('請問空格處'),id);
 }
 for(const id of ['111-2s-4','114-2s-10','110-2s-2','113-3d-39','110-3d-26','107-3d-32']){
  const q=prepareQuestionText(bank.questions.find(q=>q.id===id));
  for(const option of q.options)assert.equal(questionLayout(option.text).some(b=>b.type==='code'),false,id+' '+option.letter);
 }
});

test('confirmed Chinese drawing-based slots remain visible without editing raw questions',()=>{
 for(const id of ['112-0-12','115-0-9','100-0-24']){
  const original=bank.questions.find(q=>q.id===id),snapshot=structuredClone(original),q=prepareQuestionText(original);
  assert.equal((q.stem.match(/＿＿＿＿/g)||[]).length,2,id);
  assert.deepEqual(original,snapshot,id+' immutable');assert.equal(q.text,original.text);
  assert.deepEqual(q.accepted,original.accepted);assert.deepEqual(prepareQuestionText(q),q,id+' idempotent');
  assert.ok(questionLayout(q.stem).every(block=>block.type==='text'),id+' ordinary reading');
 }
 const q=prepareQuestionText(bank.questions.find(q=>q.id==='112-0-12'));
 assert.match(q.stem,/寫下了＿＿＿＿的千古名句/);assert.match(q.stem,/根據上文，＿＿＿＿中最適合填入/);
});
test('Chinese indentation and spacing between numbered alternatives do not become answer slots',()=>{
 const original=bank.questions.find(q=>q.id==='097-0-8');const q=prepareQuestionText(original);
 assert.equal(q.stem.includes('＿＿＿＿'),false);
 const prose={...original,id:'test-chinese-prose',stem:'第一段文字。\n     第二行繼續。'};
 assert.equal(prepareQuestionText(prose).stem.includes('＿＿＿＿'),false);
});

test('reviewed data reaches the shared renderer as complete tables',()=>{
 const reviewed=Object.assign({},...['statistics','civics'].map(subject=>JSON.parse(readFileSync(new URL(`../data/${subject}-question-tables.json`,import.meta.url)))));
 const questions=new Map(bank.questions.map(question=>[question.id,question]));
 for(const [id,edits] of Object.entries(reviewed)){
  const question=prepareQuestionText(questions.get(id));
  for(const {field,blocks} of edits){
   const actual=questionLayout(question[field]).filter(block=>block.type==='table');
   assert.deepEqual(actual,blocks.map(({rows,header=true})=>({type:'table',rows,columnHeaders:header})),id);
  }
  assert.deepEqual(prepareQuestionText(question),question,id+' keeps table boundaries on reflow');
 }
});

test('regression pairs, blank cells and related observations retain their own rows',()=>{
 const layoutFor=(id,field='stem')=>questionLayout(prepareQuestionText(bank.questions.find(q=>q.id===id))[field]);
 const regression=layoutFor('115-2s-29');
 assert.deepEqual(regression.map(block=>block.type),['text','table']);
 assert.deepEqual(regression[1].rows,[['x','1','2','3','4','5'],['y','3','2','4','5','8']]);
 assert.equal(regression[1].columnHeaders,false);

 const anova=layoutFor('110-2s-16').find(block=>block.type==='table');
 assert.deepEqual(anova.rows[2],['因子 B','','','','']);
 assert.deepEqual(anova.rows.at(-1),['總和','1000','59','','']);
 const sample=layoutFor('110-2s-15').find(block=>block.type==='table');
 assert.deepEqual(sample.rows.map(row=>row.slice(1).filter(Boolean).length),[4,6,5]);
 assert.equal(layoutFor('113-2s-39').filter(block=>block.type==='table').length,2);
 assert.deepEqual(layoutFor('115-2s-37','passage').find(block=>block.type==='table').rows.at(-1),['總數','330','100','70','500']);
});

test('a compact question heading ends before the table markup',()=>{
 const question=prepareQuestionText(bank.questions.find(q=>q.id==='111-2s-24'));
 assert.match(questionTextPreview(question.stem,500),/在一迴歸分析中/);
 assert.doesNotMatch(questionTextPreview(question.stem,500),/\|/);
});


test('108-3d-1 renders both verified C functions with readable indentation without changing the original',()=>{
 const original=bank.questions.find(q=>q.id==='108-3d-1');
 const snapshot=structuredClone(original);
 const q=prepareQuestionText(original);
 const blocks=questionLayout(q.stem);
 const expected="int func(int n) {\n    if (n < 10)\n        return n;\n    else\n        return ((func(n / 10) + n % 10) % 10);\n}\n\nint main(void) {\n    int n = 1357;\n    printf(\"%d\", func(n));\n    return 0;\n}";
 assert.deepEqual(blocks.map(b=>b.type),['code','text']);
 assert.equal(blocks[0].lines.join('\n'),expected);
 assert.equal(blocks[0].lines.join('').replace(/\s/g,''),"int func(int n) { if (n<10) return n; else return ((func(n/10) + n%10)%10); }\nint main(void) { int n = 1357; printf(\"%d\", func(n)); return 0; }".replace(/\s/g,''));
 assert.deepEqual(blocks[1].lines,['請問上列 C 程式之輸出為何？']);
 assert.deepEqual(original,snapshot);
 assert.deepEqual(q.accepted,['B']);
 const reviewed=JSON.parse(readFileSync(new URL('../scripts/data-processing/reviewed-explanations.json',import.meta.url)))['108-3d-1'];
 const generated=JSON.parse(readFileSync(new URL('../data/explanations/108-3d.json',import.meta.url)))['108-3d-1'];
 assert.deepEqual(generated,reviewed);
 assert.match(reviewed.summary,/\(9 \+ 7\) % 10 = 6/);
});

 test('110-3d-43 restores Exabyte option superscripts without changing grading or unrelated questions',()=>{
 const original=bank.questions.find(q=>q.id==='110-3d-43');
 const snapshot=structuredClone(original);
 const q=prepareQuestionText(original);
 assert.deepEqual(q.options.map(o=>o.text),['10¹² byte','10¹⁵ byte','10¹⁸ byte','10²¹ byte']);
 assert.deepEqual(q.accepted,['C']);
 assert.deepEqual(original,snapshot);
 assert.deepEqual(prepareQuestionText(q),q);
 const unrelated=prepareQuestionText({...original,id:'unreviewed-exponent'});
 assert.deepEqual(unrelated.options.map(o=>o.text),original.options.map(o=>reflowQuestionText(o.text)));
 });

test('110-3d-44 restores the complete exponent and keeps the final plus one outside it',()=>{
 const original=bank.questions.find(q=>q.id==='110-3d-44');
 const snapshot=structuredClone(original),q=prepareQuestionText(original);
 assert.deepEqual(q.options.map(o=>o.text),['-2ⁿ⁻¹','-2ⁿ⁻¹ + 1','-2ⁿ','-2ⁿ + 1']);
 assert.deepEqual(q.accepted,['A']);
 assert.deepEqual(original,snapshot);
 assert.deepEqual(prepareQuestionText(q),q);
 const unrelated=prepareQuestionText({...original,id:'unreviewed-complement'});
 assert.deepEqual(unrelated.options.map(o=>o.text),original.options.map(o=>reflowQuestionText(o.text)));
 const reviewed=JSON.parse(readFileSync(new URL('../scripts/data-processing/reviewed-explanations.json',import.meta.url)))['110-3d-44'];
 const generated=JSON.parse(readFileSync(new URL('../data/explanations/110-3d.json',import.meta.url)))['110-3d-44'];
 assert.deepEqual(generated,reviewed);
 assert.match(reviewed.summary,/1000 = -8/);
});


test('110-3d-30 restores every time-complexity exponent without changing grading',()=>{
 const original=bank.questions.find(q=>q.id==='110-3d-30');
 const snapshot=structuredClone(original),q=prepareQuestionText(original);
 assert.deepEqual(q.options.map(o=>o.text),['(log N)⁴','N(log N)³','N²(log N)²','N³ log N']);
 assert.deepEqual(q.accepted,original.accepted);
 assert.deepEqual(original,snapshot);
 assert.deepEqual(prepareQuestionText(q),q);
});

test('111-3d-10 restores all Petabyte powers in the question choices',()=>{
 const original=bank.questions.find(q=>q.id==='111-3d-10');
 const snapshot=structuredClone(original),q=prepareQuestionText(original);
 assert.deepEqual(q.options.map(o=>o.text),['10⁶','10⁹','10¹²','10¹⁵']);
 assert.deepEqual(q.accepted,original.accepted);
 assert.deepEqual(original,snapshot);
 assert.deepEqual(prepareQuestionText(q),q);
});
