/* NeuralField V3 UI modes and safe keyboard shortcuts. No restart/reconnect on mode switch. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const root=document.body, modeButton=$('mode-toggle'),hideButton=$('ui-toggle');
let mode='experiment',hidden=false;
const editable=e=>{const el=e.target;return el instanceof Element && (el.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]')!==null)};
function setMode(next){mode=next;root.dataset.mode=mode;modeButton.innerHTML=(mode==='developer'?'DEVELOPER MODE':'EXPERIMENT MODE')+' <span>ALT+M</span>';modeButton.setAttribute('aria-pressed',String(mode==='developer'));modeButton.setAttribute('aria-label','Switch to '+(mode==='developer'?'experiment':'developer')+' mode');}
function setHidden(next){hidden=next;root.classList.toggle('interface-hidden',hidden);hideButton.innerHTML=(hidden?'SHOW UI':'HIDE UI')+' <span>ALT+H</span>';hideButton.setAttribute('aria-pressed',String(hidden));}
modeButton.addEventListener('click',()=>setMode(mode==='developer'?'experiment':'developer'));
hideButton.addEventListener('click',()=>setHidden(!hidden));
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.repeat||editable(e)||e.isComposing)return;
 if(e.key==='Escape'&&hidden){e.preventDefault();setHidden(false);return;}
 if(e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
  if(e.key.toLowerCase()==='m'){e.preventDefault();if(hidden)setHidden(false);setMode(mode==='developer'?'experiment':'developer');}
  else if(e.key.toLowerCase()==='h'){e.preventDefault();setHidden(!hidden);}
 }
});
const primary=$('corruption'),secondary=$('exp-corruption'),label=$('exp-corruption-value');
function sync(){const v=Number(primary.value)||0;secondary.value=v;label.textContent=v+'%';}
window.neuralFieldSyncCorruption=()=>{
 if(typeof state!=='undefined'){
  const v=Math.round(state.corruption*100);
  if(Number(primary.value)!==v)primary.value=v;
 }
 sync();
};
primary.addEventListener('input',sync);
sync();
setMode('experiment');setHidden(false);
window.neuralFieldSetMode=setMode;
})();
