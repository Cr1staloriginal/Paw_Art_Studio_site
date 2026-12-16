(() => {
  'use strict';
  const token=()=>localStorage.getItem('paw_token');
  const api=async(url,options={})=>{
    const headers={'Content-Type':'application/json',...(options.headers||{})};
    if(token())headers.Authorization='Bearer '+token();
    const res=await fetch(url,{...options,headers,body:options.body?JSON.stringify(options.body):undefined});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||('Ошибка '+res.status));
    return data;
  };
  let chatId=null,myId=null,pollHandle=null,loading=false;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function mount(){
    if(document.getElementById('pasSupportLauncher'))return;
    const root=document.createElement('div');root.id='pasSupportRoot';
    root.innerHTML=`
      <button id="pasSupportLauncher" class="pas-support-launcher" type="button" title="Открыть чат поддержки" aria-label="Открыть чат поддержки"><i class="fas fa-headset pas-support-icon" aria-hidden="true"></i><span>Чат поддержки</span></button>
      <section id="pasSupportPanel" class="pas-support-panel" aria-label="Чат с поддержкой" hidden>
        <header class="pas-support-head"><div><strong>Поддержка Paw Art Studio</strong><small>Ответим на вопросы о заказах и работе студии</small></div><button id="pasSupportClose" type="button" aria-label="Закрыть чат">×</button></header>
        <div id="pasSupportMessages" class="pas-support-messages"><p class="pas-support-empty">Здравствуйте! Напишите ваш вопрос — вам ответит первый освободившийся менеджер.</p></div>
        <form id="pasSupportForm" class="pas-support-form"><input id="pasSupportInput" maxlength="2000" autocomplete="off" placeholder="Напишите ваш вопрос…" required><button type="submit" aria-label="Отправить">➤</button></form>
        <p id="pasSupportHint" class="pas-support-hint">Войдите в аккаунт, чтобы отправить сообщение.</p>
      </section>`;
    document.body.appendChild(root);
    document.getElementById('pasSupportLauncher').addEventListener('click',toggle);
    document.getElementById('pasSupportClose').addEventListener('click',close);
    document.getElementById('pasSupportForm').addEventListener('submit',send);
  }
  function openSupportChat(){const panel=document.getElementById('pasSupportPanel');if(!panel)return;if(!token()){if(typeof window.openAuth==='function')window.openAuth();else alert('Войдите в аккаунт, чтобы написать в поддержку.');return;}
    panel.hidden=false;ensureChat();startPolling();document.getElementById('pasSupportInput')?.focus();}
  async function toggle(){const panel=document.getElementById('pasSupportPanel');if(!panel)return;if(panel.hidden)openSupportChat();else close();}
  function close(){const p=document.getElementById('pasSupportPanel');if(p)p.hidden=true;stopPolling();}
  async function ensureChat(){
    if(chatId||loading)return;loading=true;
    const box=document.getElementById('pasSupportMessages'),hint=document.getElementById('pasSupportHint');
    try{const data=await api('/api/support/chat',{method:'POST',body:{}});chatId=data.chatId;myId=Number(data.userId)||null;if(hint)hint.textContent='Напишите ваш вопрос — вам ответит первый освободившийся менеджер.';await loadMessages();}
    catch(e){if(box)box.innerHTML='<p class="pas-support-empty">'+esc(e.message)+'</p>';}
    finally{loading=false;}
  }
  async function loadMessages(){
    if(!chatId)return;
    try{const data=await api('/api/chats/'+chatId+'/messages');const box=document.getElementById('pasSupportMessages');if(!box)return;
      box.innerHTML=(data.messages||[]).map(m=>'<div class="pas-support-message '+(Number(m.senderId)===currentUserId()?'mine':'')+'"><p>'+esc(m.text)+'</p><time>'+new Date(Number(m.createdAt)).toLocaleString('ru-RU',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'})+'</time></div>').join('')||'<p class="pas-support-empty">Напишите ваш вопрос — вам ответит первый освободившийся менеджер.</p>';
      box.scrollTop=box.scrollHeight;
    }catch(e){console.warn('[PAS support chat]',e.message);}
  }
  function currentUserId(){return myId||-1;}
  async function send(event){
    event.preventDefault();const input=document.getElementById('pasSupportInput'),button=event.submitter,text=(input?.value||'').trim();if(!text||!chatId)return;
    if(button)button.disabled=true;
    try{await api('/api/chats/'+chatId+'/messages',{method:'POST',body:{text}});input.value='';const hint=document.getElementById('pasSupportHint');if(hint)hint.textContent='Сообщение отправлено. Менеджер ответит здесь, как только освободится.';await loadMessages();}
    catch(e){const hint=document.getElementById('pasSupportHint');if(hint)hint.textContent=e.message;}
    finally{if(button)button.disabled=false;}
  }
  function startPolling(){stopPolling();pollHandle=setInterval(loadMessages,5000);}
  function stopPolling(){if(pollHandle){clearInterval(pollHandle);pollHandle=null;}}
  window.openSupportChat=openSupportChat;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
