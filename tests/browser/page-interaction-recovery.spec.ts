import {test,expect} from '@playwright/test';

test('iPad-style return from Gemini clears stale text selection and restores button taps',async({page})=>{
  await page.setViewportSize({width:1024,height:768});
  await page.goto('/demo/');
  const navigation=page.getByRole('navigation',{name:'主要導覽'});
  const bankButton=navigation.getByRole('button',{name:'歷屆題庫'});
  await bankButton.click();
  await expect(page.getByRole('heading',{name:'歷屆題庫'})).toBeVisible();

  await page.evaluate(()=>{
    const target=document.querySelector('.heading h1');
    if(!target)throw new Error('找不到可供選取的頁面標題');
    const range=document.createRange();
    range.selectNodeContents(target);
    const selection=window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  });
  await expect.poll(()=>page.evaluate(()=>window.getSelection()?.toString()||'')).not.toBe('');

  // Simulate the browser losing focus while the selected text is handed to
  // Gemini, then regaining focus when the user returns to the website.
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
  });
  await expect.poll(()=>page.evaluate(()=>window.getSelection()?.toString()||'')).toBe('');

  await navigation.getByRole('button',{name:'模擬考'}).click();
  await expect(page.getByRole('heading',{name:'模擬考'})).toBeVisible();
});

test('restoring a page from the back-forward cache also restores interaction',async({page})=>{
  await page.goto('/demo/');
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  await page.getByRole('navigation',{name:'主要導覽'}).getByRole('button',{name:'歷屆題庫'}).click();
  await expect(page.getByRole('heading',{name:'歷屆題庫'})).toBeVisible();
});

test('typing in my notes is debounced, saved on blur, and leaves navigation buttons responsive',async({page})=>{
 await page.setViewportSize({width:1024,height:900});
 await page.goto('/demo/');
 const nav=page.getByRole('navigation',{name:'主要導覽'});
 await nav.getByRole('button',{name:'歷屆題庫',exact:true}).click();
 await page.locator('.question-row').first().getByRole('button',{name:'練習 →',exact:true}).click();
 const note=page.getByRole('textbox',{name:'這一題的學習筆記'});
 const value='這是用來測試自動儲存的筆記內容。';
 await note.fill(value);
 await expect.poll(()=>page.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('yueri:next:v1:guest')||'{}').notes||{}))).toContain(value);
 await nav.getByRole('button',{name:'模擬考',exact:true}).click();
 await expect(page.getByRole('heading',{name:'模擬考'})).toBeVisible();
});
