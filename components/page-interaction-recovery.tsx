'use client';

import {useEffect} from 'react';

// iPadOS may leave a native text-selection gesture active after handing
// selected text to Gemini. Clear the stale selection and force WebKit to
// recalculate hit-testing when the page becomes active again.
export default function PageInteractionRecovery(){
  useEffect(()=>{
    let suspended=document.visibilityState==='hidden';
    let frame=0;
    const markSuspended=()=>{suspended=true;};
    const recover=()=>{
      if(document.visibilityState==='hidden'){
        suspended=true;
        return;
      }
      if(!suspended)return;
      suspended=false;
      window.getSelection()?.removeAllRanges();
      if(frame)cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        frame=0;
        void document.documentElement.getBoundingClientRect();
      });
    };
    const onVisibilityChange=()=>{
      if(document.visibilityState==='hidden')markSuspended();
      else recover();
    };
    const onPageShow=(event:PageTransitionEvent)=>{
      if(event.persisted)suspended=true;
      recover();
    };
    window.addEventListener('blur',markSuspended);
    window.addEventListener('pagehide',markSuspended);
    window.addEventListener('focus',recover);
    window.addEventListener('pageshow',onPageShow);
    document.addEventListener('visibilitychange',onVisibilityChange);
    return()=>{
      window.removeEventListener('blur',markSuspended);
      window.removeEventListener('pagehide',markSuspended);
      window.removeEventListener('focus',recover);
      window.removeEventListener('pageshow',onPageShow);
      document.removeEventListener('visibilitychange',onVisibilityChange);
      if(frame)cancelAnimationFrame(frame);
    };
  },[]);
  return null;
}
