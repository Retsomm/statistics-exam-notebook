import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {createMockRun,finishMockPaper} from '../../lib/mock-exam.mjs';
import type {Bank} from '../../lib/types';
const open=async(page:any)=>page.getByRole('navigation',{name:'主要導覽'}).getByRole('button',{name:'模擬考',exact:true}).click();

for(const width of [390,1440])test(`mock exam history shows ten records per page below subject setup at ${width}px`,async({page})=>{
 const bank:Bank=JSON.parse(readFileSync('data/bank.json','utf8'));
 const questions=new Map(bank.questions.map(question=>[question.id,question]));
 const time=Date.UTC(2026,0,24);
 const template=createMockRun(bank,[],'history-template',time,Math.random,[0]);
 const runs=Array.from({length:23},(_,index)=>{
  const started=time-index*86400000;
  const createdAt=new Date(started).toISOString();
  const paper=finishMockPaper({...template.papers[0],startedAt:createdAt},questions,started+60000);
  return {id:crypto.randomUUID(),createdAt,papers:[paper]};
 });
 await page.addInitScript(mockRuns=>{
  const key='yueri:next:v1:guest';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:1,bookmarks:[],history:[],notes:{},records:{},wrong:{},mockRuns}));
 },runs);
 await page.setViewportSize({width,height:900});
 await page.goto('/demo/');
 await open(page);
 const history=page.getByRole('region',{name:'完整模擬考紀錄'});
 const rows=history.locator('.history-row');
 const visibleDates=()=>rows.locator('time').evaluateAll(elements=>elements.map(element=>element.getAttribute('datetime')));
 const pagination=history.getByRole('navigation',{name:'模擬考紀錄分頁'});
 const previous=pagination.getByRole('button',{name:'上一頁'});
 const next=pagination.getByRole('button',{name:'下一頁'});
 await expect(history).toBeVisible();
 expect(await history.evaluate(section=>section.previousElementSibling?.querySelector('h2')?.textContent)).toBe('開始單科模擬考');
 await expect(rows).toHaveCount(10);
 expect(await visibleDates()).toEqual(runs.slice(0,10).map(run=>run.createdAt));
 await expect(previous).toBeDisabled();

 await next.click();
 await expect(pagination.getByRole('status')).toHaveText('第 2 / 3 頁');
 await expect(rows).toHaveCount(10);
 expect(await visibleDates()).toEqual(runs.slice(10,20).map(run=>run.createdAt));
 const recordDate=await rows.first().locator('time').innerText();
 await rows.first().getByRole('button',{name:'查看這回紀錄'}).click();
 await expect(page.getByRole('heading',{name:`本回模擬考 · ${recordDate}`,exact:true})).toBeVisible();

 await next.click();
 await expect(rows).toHaveCount(3);
 expect(await visibleDates()).toEqual(runs.slice(20).map(run=>run.createdAt));
 await expect(next).toBeDisabled();
 await previous.click();
 await expect(pagination.getByRole('status')).toHaveText('第 2 / 3 頁');
 await expect(rows).toHaveCount(10);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

for(const width of [390,1440])test(`mock exam saves answers, timing and scores at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});await page.goto('/demo/');await open(page);
 await expect(page.getByRole('table')).toBeVisible();await expect(page.getByRole('row')).toHaveCount(11);
 await page.getByRole('button',{name:'開始國文模擬考',exact:true}).click();
 await expect(page.getByLabel('模擬考計時')).toBeVisible();
 await page.getByRole('group',{name:/選項/}).getByRole('button').first().click();
 await expect(page.locator('.feedback')).toHaveCount(0);await expect(page.getByRole('button',{name:'查看解析',exact:true})).toHaveCount(0);
 await page.reload();await open(page);await page.getByRole('button',{name:'繼續作答',exact:true}).click();await expect(page.getByRole('group',{name:/選項/}).getByRole('button').first()).toHaveAttribute('aria-pressed','true');
 await page.getByLabel('模擬考計時').getByRole('button',{name:'提前交卷',exact:true}).click();await page.getByRole('button',{name:'確認交卷並計分',exact:true}).click();
 await expect(page.getByText(/提前交卷 · 用時/)).toBeVisible();
 await page.getByRole('button',{name:'檢視作答與解析',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('button',{name:'查看解析',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await page.getByRole('button',{name:'關閉解析',exact:true}).click();
 await page.reload();await open(page);await expect(page.getByText(/提前交卷 · 用時/)).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
test('expired mock paper submits automatically after reload and preserves elapsed and remaining time',async({page})=>{
 await page.goto('/demo/');await open(page);await page.getByRole('button',{name:'開始國文模擬考',exact:true}).click();
 await page.getByRole('button',{name:'暫停模擬考'}).click();await page.evaluate(()=>{for(const key of Object.keys(localStorage)){try{const s=JSON.parse(localStorage.getItem(key)||'null');if(s?.mockRuns?.length){s.mockRuns[0].papers[0].clockLeftMs=0;localStorage.setItem(key,JSON.stringify(s));}}catch{}}});
 await page.reload();await open(page);await expect(page.getByText('時間到自動交卷 · 用時 60:00 · 剩餘 00:00',{exact:true})).toBeVisible();
 await page.reload();await open(page);await expect(page.getByText('時間到自動交卷 · 用時 60:00 · 剩餘 00:00',{exact:true})).toBeVisible();
});

test('finishing all answers automatically scores and retains the result',async({page})=>{
 await page.goto('/demo/');await open(page);await page.getByRole('button',{name:'開始國文模擬考',exact:true}).click();
 const answers=Object.fromEntries(JSON.parse(readFileSync('data/bank.json','utf8')).questions.map((q:any)=>[q.id,q.accepted[0].split('')]));
 await page.addInitScript(({answers})=>{for(const key of Object.keys(localStorage)){try{const s=JSON.parse(localStorage.getItem(key)||'null');if(s?.mockRuns?.length){const p=s.mockRuns[0].papers[0];if(!p.completedAt){p.choices=Object.fromEntries(p.ids.map((id:string)=>[id,answers[id]]));p.index=p.ids.length-1;localStorage.setItem(key,JSON.stringify(s));}}}catch{}}},{answers});
 await page.reload();await open(page);await page.getByRole('button',{name:'繼續作答',exact:true}).click();await page.getByRole('button',{name:'保存並下一題',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.getByText('100 分',{exact:true})).toBeVisible();await expect(page.getByText(/提前交卷 · 用時/)).toBeVisible();
});

for(const width of [390,1440])test(`subjects are independent and reset stays reset after reloading at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await page.goto('/demo/');await open(page);
 await page.getByRole('button',{name:'開始統計學大意模擬考',exact:true}).click();
 await expect(page.getByRole('heading',{name:'模擬考 · 統計學大意',exact:true})).toBeVisible();
 await page.getByRole('group',{name:/選項/}).getByRole('button').first().click();
 await page.getByLabel('模擬考計時').getByRole('button',{name:'提前交卷',exact:true}).click();await page.getByRole('button',{name:'確認交卷並計分',exact:true}).click();
 await expect(page.getByText(/單科成績不直接與錄取總平均比較/)).toBeVisible();
 await page.getByRole('button',{name:'開始統計學大意模擬考',exact:true}).click();
 await expect(page.getByRole('heading',{name:'模擬考 · 統計學大意',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'重置模擬考分數',exact:true}).click();await page.getByRole('button',{name:'確認重置分數',exact:true}).click();
 await expect(page.getByText('尚無模擬考紀錄。',{exact:true})).toBeVisible();await expect(page.getByLabel('模擬考計時')).toHaveCount(0);
 await page.reload();await open(page);await expect(page.getByText('尚無模擬考紀錄。',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'開始資料處理大意模擬考',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'開始資料處理大意模擬考',exact:true}).click();await expect(page.getByRole('heading',{name:'模擬考 · 資料處理大意',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('legacy incomplete four-paper attempts do not block a new subject',async({page})=>{
 const bank=JSON.parse(readFileSync('data/bank.json','utf8')),run=createMockRun(bank,[],crypto.randomUUID());
 await page.addInitScript(run=>{const key='yueri:next:v1:guest';if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:1,bookmarks:[],history:[],notes:{},records:{},wrong:{},mockRuns:[run]}));},run);
 await page.goto('/demo/');await open(page);await page.getByRole('button',{name:'開始資料處理大意模擬考',exact:true}).click();await expect(page.getByRole('heading',{name:'模擬考 · 資料處理大意',exact:true})).toBeVisible();
});

for(const width of [390,1440])test(`English mock passages stay together, ordered and resumable at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await page.goto('/demo/');await open(page);
 await page.getByRole('button',{name:'開始公民與英文模擬考',exact:true}).click();
 const bank=JSON.parse(readFileSync('data/bank.json','utf8')),questions=new Map<string,any>(bank.questions.map((q:any)=>[q.id,q]));
 const ids:string[]=await page.evaluate(()=>JSON.parse(localStorage.getItem('yueri:next:v1:guest')!).mockRuns[0].papers[0].ids);
 expect(ids).toHaveLength(50);expect(ids.slice(0,35).every(id=>questions.get(id).number<=35)).toBeTruthy();
 const sourceGroups=Object.values(JSON.parse(readFileSync('data/english-passages.json','utf8'))) as {questionIds:string[]}[];
 const selected=sourceGroups.filter(group=>group.questionIds.some(id=>ids.includes(id)));
 expect(selected.length).toBeGreaterThan(0);
 for(const group of selected){const position=ids.indexOf(group.questionIds[0]);expect(position).toBeGreaterThan(35);expect(ids.slice(position,position+group.questionIds.length)).toEqual(group.questionIds);}
 const jump=async(index:number)=>{if(await page.locator('.question-navigation').getAttribute('open')===null)await page.locator('.question-navigation summary').click();await page.getByRole('button',{name:`跳到本回合第 ${index+1} 題`,exact:true}).click();};
 await jump(35);await expect(page.locator('.question-passage')).toHaveCount(0);
 for(const group of selected){
  const position=ids.indexOf(group.questionIds[0]);await jump(position);
  const passage=await page.locator('.question-passage').innerText();expect(passage.length).toBeGreaterThan(20);
  for(let offset=1;offset<group.questionIds.length;offset++){await jump(position+offset);await expect(page.locator('.question-passage')).toHaveText(passage,{useInnerText:true});}
 }
 const lastId=ids[ids.indexOf(selected.at(-1)!.questionIds[0])+selected.at(-1)!.questionIds.length-1];
 await page.reload();await open(page);await page.getByRole('button',{name:'繼續作答',exact:true}).click();await expect(page.locator('.question-passage')).toBeVisible();
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('yueri:next:v1:guest')!).mockRuns[0].papers[0]);expect(stored.ids).toEqual(ids);expect(stored.ids[stored.index]).toBe(lastId);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

for(const width of [390,1440])for(const [subject,linked] of [
 [0,['113-0-26','113-0-27']],
 [1,['114-1-11','114-1-12']],
 [2,['115-2s-35','115-2s-36','115-2s-37']],
 [3,['108-3d-9','108-3d-10']],
] as [number,string[]][])test(`subject ${subject} retains preceding questions in order at ${width}px`,async({page})=>{
 const bank=JSON.parse(readFileSync('data/bank.json','utf8')),questions=new Map<string,any>(bank.questions.map((q:any)=>[q.id,q]));
 const covered=bank.questions.filter((q:any)=>q.subjectIndex===subject&&q.id!==linked.at(-1)).map((q:any)=>q.id),runs=[];
 for(let i=0;i<covered.length;i+=40){const ids=covered.slice(i,i+40);runs.push({id:crypto.randomUUID(),createdAt:'2020-01-01T00:00:00Z',resetAt:'2020-01-02T00:00:00Z',papers:[{subjectIndex:subject,ids,choices:{},index:0,durationMs:3600000,points:100/ids.length,startedAt:'2020-01-01T00:00:00Z'}]});}
 await page.addInitScript(mockRuns=>{const key='yueri:next:v1:guest';if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:1,bookmarks:[],history:[],notes:{},records:{},wrong:{},mockRuns}));},runs);
 await page.setViewportSize({width,height:1000});await page.goto('/demo/');await open(page);
 await page.getByRole('button',{name:`開始${bank.subjects[subject]}模擬考`,exact:true}).click();
 const ids:string[]=await page.evaluate(()=>JSON.parse(localStorage.getItem('yueri:next:v1:guest')!).mockRuns.find((r:any)=>!r.resetAt).papers[0].ids);
 const position=ids.indexOf(linked[0]);expect(position).toBeGreaterThanOrEqual(0);expect(ids.slice(position,position+linked.length)).toEqual(linked);
 if(await page.locator('.question-navigation').getAttribute('open')===null)await page.locator('.question-navigation summary').click();await page.getByRole('button',{name:`跳到本回合第 ${position+1} 題`,exact:true}).click();
 for(let i=0;i<linked.length;i++){
  await expect(page.locator('.practice-head p')).toContainText(`第 ${questions.get(linked[i]).number} 題`);
  if(i<linked.length-1){await page.getByRole('group',{name:/選項/}).getByRole('button').first().click();await page.getByRole('button',{name:'保存並下一題',exact:true}).click();}
 }
 await page.reload();await open(page);await page.getByRole('button',{name:'繼續作答',exact:true}).click();await expect(page.locator('.practice-head p')).toContainText(`第 ${questions.get(linked.at(-1)!).number} 題`);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('backgrounding and closing preserve paused time and the current answer',async({page,context})=>{
 await page.goto('/demo/');await open(page);
 await page.getByRole('button',{name:'開始統計學大意模擬考',exact:true}).click();
 await page.getByRole('group',{name:/選項/}).getByRole('button').first().click();
 await page.evaluate(()=>{
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  document.dispatchEvent(new Event('visibilitychange'));
 });
 const paused=page.getByRole('heading',{name:'模擬考已暫停'});
 await expect(paused).toBeVisible();
 const summary=await paused.locator('..').locator('p').innerText();
 const url=page.url();
 await page.close();
 const reopened=await context.newPage();
 await reopened.goto(url);await open(reopened);
 await expect(reopened.getByRole('heading',{name:'模擬考已暫停'}).locator('..').locator('p')).toHaveText(summary);
 await reopened.getByRole('button',{name:'繼續作答',exact:true}).click();
 await expect(reopened.getByRole('group',{name:/選項/}).getByRole('button').first()).toHaveAttribute('aria-pressed','true');
});
