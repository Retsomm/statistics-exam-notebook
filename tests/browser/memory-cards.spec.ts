import {openPersonalSection} from './personal-navigation';
import {test,expect} from '@playwright/test';

for(const width of [390,1440])test(`direct definitions use a table or list at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});await page.goto('/demo/');
 await openPersonalSection(page,'重點整理');
 const choose=page.getByRole('group',{name:'重點整理科目'});
 await choose.getByRole('button',{name:/^統計學大意/}).click();
 await page.getByRole('searchbox',{name:'搜尋重點'}).fill('比率尺度');
 const card=page.getByRole('article',{name:'名目尺度、順序尺度、等距尺度、比率尺度',exact:true});
 await expect(card.locator('.memory-front')).toHaveText('名目尺度、順序尺度、等距尺度、比率尺度');
 await card.getByRole('button',{name:'翻面查看答案'}).click();
 if(width===1440){
  await expect(card.getByRole('table',{name:'名詞釋義'})).toBeVisible();
  await expect(card.getByRole('rowheader',{name:'等距尺度'})).toBeVisible();
 }else{
  await expect(card.getByRole('table',{name:'名詞釋義'})).toHaveCount(0);
  await expect(card.getByRole('listitem')).toHaveCount(4);
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

for(const width of [390,1440])test(`English cards and vocabulary open separately at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.goto('/demo/');
 await openPersonalSection(page,'重點整理');
 const subjects=page.getByRole('group',{name:'重點整理科目'});
 const shortcut={name:'英文單字與片語',exact:true} as const;
 await subjects.getByRole('button',shortcut).click();
 await expect(page.getByRole('heading',shortcut)).toBeVisible();
 await expect(page.getByRole('region',{name:'逐張記憶卡複習'})).toHaveCount(0);
 await page.getByRole('button',{name:'返回科目選擇',exact:true}).click();
 await subjects.getByRole('button',{name:/^公民與英文/}).click();
 await page.getByRole('button',{name:'英文卡片',exact:true}).click();
 await page.getByRole('searchbox',{name:'搜尋重點'}).fill('founder');
 const card=page.getByRole('article',{name:'founder、warehouse',exact:true});
 await expect(card.locator('.memory-front')).toHaveText('founder、warehouse');
 await card.getByRole('button',{name:'翻面查看答案'}).click();
 await expect(card.getByText('[ˋfaʊndɚ]',{exact:true}).filter({visible:true})).toBeVisible();
 await expect(card.getByText('She is the founder of a small technology company.',{exact:true}).filter({visible:true})).toBeVisible();
 await page.getByRole('navigation',{name:'重點整理導覽'}).getByRole('button',shortcut).click();
 await page.getByRole('searchbox',{name:'搜尋單字'}).fill('founder');
 await expect(page.locator('.vocabulary-card').getByText('[ˋfaʊndɚ]',{exact:true}).first()).toBeVisible();
 await expect(page.locator('.vocabulary-card').getByText('She is the founder of a small technology company.',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

for(const width of [390,1440])test(`memory cards flip, save, reload and remove at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});await page.goto('/demo/');
 const nav=()=>page.getByRole('navigation',{name:'主要導覽'});
 await openPersonalSection(page,'重點整理');
 await expect(page.getByRole('region',{name:'逐張記憶卡複習'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'記憶卡片',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('group',{name:'重點整理科目'}).getByRole('button',{name:/^資料處理大意/}).click();
 await expect(page.getByRole('region',{name:'逐張記憶卡複習'})).toBeInViewport();
 await page.evaluate(()=>window.scrollTo(0,0));
 await expect(page.locator('.personal-identity, .personal-tabs, .notes-subjects, .note-card, .course-outline, .statistics-guide')).toHaveCount(0);
 await page.getByRole('button',{name:'返回科目選擇',exact:true}).click();
 await expect(page.getByRole('region',{name:'逐張記憶卡複習'})).toHaveCount(0);
 await expect(page.getByRole('tab',{name:'重點整理',exact:true})).toBeVisible();
 await page.getByRole('group',{name:'重點整理科目'}).getByRole('button',{name:/^資料處理大意/}).click();
 await page.getByLabel('選擇資料處理章節').selectOption('3-3');
 const card=page.getByRole('article',{name:'資料鏈結層的責任',exact:true});await expect(card).toBeVisible();
 await expect(card.locator('.memory-back')).toHaveAttribute('aria-hidden','true');
 const heightBefore=await card.locator('.memory-flip-surface').evaluate(el=>el.getBoundingClientRect().height);
 await expect(page.getByRole('button',{name:'上一張',exact:true})).toBeDisabled();
 await expect(page.getByRole('button',{name:/^還不熟悉/})).toBeDisabled();
 await card.getByRole('button',{name:'翻面查看答案',exact:true}).press('Enter');await expect(card.locator('.memory-back')).toHaveAttribute('aria-hidden','false');await expect(card.locator('.memory-back')).toContainText('相鄰節點');
 await expect(card.locator('.memory-flip-rotor')).toHaveClass(/is-flipped/);
 await expect.poll(()=>card.locator('.memory-flip-rotor').evaluate(el=>getComputedStyle(el).transform)).toContain('matrix3d(-1');
 expect(await card.locator('.memory-flip-surface').evaluate(el=>el.getBoundingClientRect().height)).toBe(heightBefore);
 await card.getByRole('button',{name:'收藏卡片：資料鏈結層的責任',exact:true}).click();
 await expect(card.getByRole('button',{name:'取消收藏：資料鏈結層的責任',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByLabel('只看收藏卡片').check();await expect(page.locator('.memory-card')).toHaveCount(1);
 await card.getByRole('button',{name:'閱讀完整重點',exact:true}).click();await expect(page.locator('.note-card')).toHaveCount(1);await expect(page.locator('.note-card h3')).toHaveText('3-3 資料鏈結層');
 await page.reload();await openPersonalSection(page,'收藏與錯題');await page.getByRole('tab',{name:/^記憶卡片/}).click();
 const saved=page.getByRole('article',{name:'資料鏈結層的責任',exact:true});await expect(saved).toBeVisible();await expect(saved.locator('.memory-back')).toHaveAttribute('aria-hidden','true');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await saved.getByRole('button',{name:'取消收藏：資料鏈結層的責任',exact:true}).click();await expect(page.getByRole('heading',{name:'還沒有收藏記憶卡片',exact:true})).toBeVisible();
 await page.reload();await openPersonalSection(page,'收藏與錯題');await page.getByRole('tab',{name:/^記憶卡片/}).click();await expect(page.locator('.memory-card')).toHaveCount(0);
});

for(const width of [390,1440])test(`single-card navigation resets the face and rates without duplicate saves at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});await page.goto('/demo/');
 await openPersonalSection(page,'重點整理');
 await page.getByRole('group',{name:'重點整理科目'}).getByRole('button',{name:/^資料處理大意/}).click();await page.getByLabel('選擇資料處理章節').selectOption('3-3');
 await expect(page.locator('.memory-card')).toHaveCount(1);await expect(page.getByText('第 1 / 7 張',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'翻面查看答案',exact:true}).click();await page.getByRole('button',{name:/^還不熟悉/}).click();
 await expect(page.getByText('第 2 / 7 張',{exact:true})).toBeVisible();await expect(page.locator('.memory-front')).toHaveAttribute('aria-hidden','false');
 await page.getByRole('button',{name:'上一張',exact:true}).click();await expect(page.getByRole('button',{name:'取消收藏：資料鏈結層的責任',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'翻面查看答案',exact:true}).press('ArrowRight');await expect(page.getByText('第 2 / 7 張',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'翻面查看答案',exact:true}).click();await page.getByRole('button',{name:/^記住了/}).click();await expect(page.getByText('第 3 / 7 張',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'重新複習',exact:true}).click();await expect(page.getByText('第 1 / 7 張',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:/^記住了/})).toHaveText('記住了 · 0');
 await page.emulateMedia({reducedMotion:'reduce'});await page.getByRole('button',{name:'翻面查看答案',exact:true}).click();await expect(page.locator('.memory-flip-rotor')).toHaveCSS('transition-duration','0s');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('memory deck returns to its saved card after navigation and reload',async({page})=>{
 await page.goto('/demo/');
 const open=async()=>{await openPersonalSection(page,'重點整理');await page.getByRole('group',{name:'重點整理科目'}).getByRole('button',{name:/^資料處理大意/}).click();await page.getByLabel('選擇資料處理章節').selectOption('3-3');};
 await open();await page.getByRole('button',{name:'下一張',exact:true}).click();await expect(page.getByText('第 2 / 7 張',{exact:true})).toBeVisible();
 await page.getByRole('navigation',{name:'主要導覽'}).getByRole('button',{name:'學習總覽',exact:true}).click();await open();await expect(page.getByText('第 2 / 7 張',{exact:true})).toBeVisible();
 await page.reload();await open();await expect(page.getByText('第 2 / 7 張',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'重新複習',exact:true}).click();await page.reload();await open();await expect(page.getByText('第 1 / 7 張',{exact:true})).toBeVisible();
});

for(const width of [390,1440])test(`memory deck preserves ratings and revealed face at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});await page.goto('/demo/');
 const open=async()=>{await openPersonalSection(page,'重點整理');await page.getByRole('group',{name:'重點整理科目'}).getByRole('button',{name:/^資料處理大意/}).click();await page.getByLabel('選擇資料處理章節').selectOption('3-3');};
 await open();
 await page.getByRole('button',{name:'翻面查看答案',exact:true}).click();await page.getByRole('button',{name:/^記住了/}).click();
 await page.getByRole('button',{name:'翻面查看答案',exact:true}).click();await page.getByRole('button',{name:/^還不熟悉/}).click();
 await page.getByRole('button',{name:'翻面查看答案',exact:true}).click();
 await page.getByRole('navigation',{name:'主要導覽'}).getByRole('button',{name:'學習總覽',exact:true}).click();await open();
 await expect(page.getByText('第 3 / 7 張',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'翻回問題',exact:true})).toBeVisible();
 await page.reload();await open();
 await expect(page.getByText('第 3 / 7 張',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'翻回問題',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:/^記住了/})).toHaveText('記住了 · 1');
 await expect(page.getByRole('button',{name:/^還不熟悉/})).toHaveText('還不熟悉 · 1');
 await page.getByRole('button',{name:'重新複習',exact:true}).click();await page.reload();await open();
 await expect(page.getByText('第 1 / 7 張',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'翻面查看答案',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:/^記住了/})).toHaveText('記住了 · 0');
 await expect(page.getByRole('button',{name:/^還不熟悉/})).toHaveText('還不熟悉 · 0');
});
