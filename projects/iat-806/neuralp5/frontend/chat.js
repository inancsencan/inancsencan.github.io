/* NeuralField live integration — local Qwen/PyTorch streaming, no remote API key. */
(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 const api=(location.port==='8000'&&['127.0.0.1','localhost'].includes(location.hostname))?location.origin:'http://127.0.0.1:8000';
 let connected=false,busy=false,history=[],runId=0;
 const ui={connect:$('ai-connect'),clear:$('ai-clear'),form:$('ai-form'),input:$('ai-prompt'),send:$('ai-send'),log:$('ai-messages'),conn:$('ai-connection'),note:$('ai-note')};
 function status(txt){ui.conn.textContent=txt;}
 function note(txt){ui.note.textContent=txt;}
 function append(role,text){const d=document.createElement('div');d.className='ai-msg '+role;d.textContent=text;ui.log.append(d);ui.log.scrollTop=ui.log.scrollHeight;return d;}
 function setConnected(value){connected=value;ui.connect.textContent=value?'DISCONNECT':'CONNECT LOCAL QWEN';ui.input.disabled=!value;ui.send.disabled=!value;status(value?'QWEN READY':'DISCONNECTED');note(value?'Qwen3-0.6B · Layer 14 intervention · corruption slider controls the NEXT message.':'The field remains usable without Qwen. Start the local Python backend and connect.');}
 ui.connect.onclick=async()=>{
  if(connected){setConnected(false);return;}
  ui.connect.disabled=true;status('CONNECTING…');
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),5000);
  try{const r=await fetch(api+'/api/status',{signal:ac.signal,cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);const v=await r.json();setConnected(true);append('assistant','Connected to '+v.model+' ('+v.device+').');window.neuralFieldStartLive?.();}
  catch(err){setConnected(false);note('Cannot reach the local backend at '+api+'. '+err.message+'. The artwork continues without the model.');}
  finally{clearTimeout(timer);ui.connect.disabled=false;}
 };
 ui.clear.onclick=()=>{history=[];ui.log.replaceChildren();append('assistant','Conversation cleared. The existing fibers remain until the field is restarted.');};
 async function send(message){if(!connected||busy)return;busy=true;const myRun=++runId;ui.send.disabled=true;const corruption=Number($('corruption').value)/200;
  // Slider 0–100% maps to the tested model hook's range 0–0.5.
  append('user',message);const bubble=append('assistant','…');const messages=[...history,{role:'user',content:message}];
  status('GENERATING…');let answer='',gotDone=false;let step=0;
  try{
   const resp=await fetch(api+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages,corruption,max_new_tokens:120})});
   if(!resp.ok||!resp.body)throw Error('API HTTP '+resp.status);
   const reader=resp.body.getReader(),dec=new TextDecoder();let buf='';
   const consume=line=>{if(!line.trim())return;const ev=JSON.parse(line);
     if(ev.type==='token'){answer=ev.text||answer;step=ev.step||step;bubble.textContent=answer||'…';
       $('ai-tokens').textContent='TOKENS '+step;$('ai-delta').textContent='MEAN Δ '+Number(ev.mean_change||0).toFixed(4);
       window.neuralFieldReceiveActivation?.(ev);
     }else if(ev.type==='done'){gotDone=true;answer=ev.text||answer;bubble.textContent=answer||'(empty response)';}
     else if(ev.type==='error')throw Error(ev.message||'Qwen inference failed');
     else if(ev.type==='status'){status('MODEL LOADING…');}
   };
   while(true){const {done,value}=await reader.read();if(done)break;buf+=dec.decode(value,{stream:true});let nl;while((nl=buf.indexOf('\n'))!==-1){const line=buf.slice(0,nl);buf=buf.slice(nl+1);consume(line);}}
   buf+=dec.decode();if(buf.trim())consume(buf);
   if(answer){history.push({role:'user',content:message},{role:'assistant',content:answer});}
   if(!gotDone&&answer)bubble.textContent=answer;
   if(!answer)bubble.textContent='(No generated response)';status('QWEN READY');
  }catch(err){bubble.textContent='Error: '+err.message;status('ERROR');}
  finally{if(myRun===runId){busy=false;ui.send.disabled=!connected;}}
 }
 ui.form.onsubmit=e=>{e.preventDefault();const msg=ui.input.value.trim();if(!msg||!connected||busy)return;ui.input.value='';send(msg);};
 ui.input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();ui.form.requestSubmit();}};
})();
