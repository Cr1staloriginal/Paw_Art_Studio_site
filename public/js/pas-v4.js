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
        <header class="pas-support-head"><div><strong>Поддержка Paw Art Studio</strong><small>Напишите ваш вопрос — вам ответит первый освободившийся менеджер.</small></div><button id="pasSupportClose" type="button" aria-label="Закрыть чат">×</button></header>
        <div id="pasSupportMessages" class="pas-support-messages" aria-live="polite"><p class="pas-support-empty">Напишите ваш вопрос — вам ответит первый освободившийся менеджер.</p></div>
        <form id="pasSupportForm" class="pas-support-form"><input id="pasSupportInput" maxlength="2000" autocomplete="off" placeholder="Напишите сообщение…" required disabled><button type="submit" aria-label="Отправить" disabled>➤</button></form>
      </section>`;
    document.body.appendChild(root);
    document.getElementById('pasSupportLauncher').addEventListener('click',toggle);
    document.getElementById('pasSupportClose').addEventListener('click',close);
    document.getElementById('pasSupportForm').addEventListener('submit',send);
  }
  function openSupportChat(){
    const panel=document.getElementById('pasSupportPanel'),launcher=document.getElementById('pasSupportLauncher');
    if(!panel)return;
    if(!token()){if(typeof window.openAuth==='function')window.openAuth();else alert('Войдите в аккаунт, чтобы написать в поддержку.');return;}
    panel.hidden=false;
    if(launcher)launcher.hidden=true;
    ensureChat();startPolling();
  }
  async function toggle(){const panel=document.getElementById('pasSupportPanel');if(!panel)return;if(panel.hidden)openSupportChat();else close();}
  function close(){
    const p=document.getElementById('pasSupportPanel'),launcher=document.getElementById('pasSupportLauncher');
    if(p)p.hidden=true;
    if(launcher)launcher.hidden=false;
    stopPolling();
  }
  function setFormEnabled(enabled){
    const input=document.getElementById('pasSupportInput'),button=document.querySelector('#pasSupportForm button[type="submit"]');
    if(input)input.disabled=!enabled;
    if(button)button.disabled=!enabled;
  }
  function showConnectionError(reason=''){
    const box=document.getElementById('pasSupportMessages');
    if(!box)return;
    const detail=reason?'<p class="pas-support-inline-error">Причина: '+esc(reason)+'</p>':'';
    box.innerHTML='<div class="pas-support-error"><p>Сейчас не удалось подключить чат. Попробуйте ещё раз чуть позже.</p>'+detail+'<button type="button" id="pasSupportRetry">Повторить подключение</button></div>';
    document.getElementById('pasSupportRetry')?.addEventListener('click',()=>{box.innerHTML='<p class="pas-support-empty">Подключаем чат…</p>';ensureChat();});
  }
  async function ensureChat(){
    if(chatId||loading)return;loading=true;setFormEnabled(false);
    const box=document.getElementById('pasSupportMessages');
    if(box)box.innerHTML='<p class="pas-support-empty">Подключаем чат…</p>';
    try{
      const data=await api('/api/support/chat',{method:'POST',body:{}});
      if(!data.ticketId||!Number.isSafeInteger(Number(data.ticketId))||Number(data.ticketId)<=0)throw new Error('Сервер не вернул корректный идентификатор обращения');
      chatId=Number(data.ticketId);myId=Number(data.userId)||null;
      setFormEnabled(true);
      await loadMessages();
      document.getElementById('pasSupportInput')?.focus();
    }catch(e){
      console.warn('[PAS support chat] Не удалось подключить чат:',e.message);
      showConnectionError(e.message);
    }finally{loading=false;}
  }
  async function loadMessages(){
    if(!chatId)return;
    try{const data=await api('/api/support/messages');const box=document.getElementById('pasSupportMessages');if(!box)return;
      const staffNotice=Number(data.staffAvailable)===0?'<p class="pas-support-inline-error">Сейчас менеджеры не подключены. Ваши сообщения сохраняются, а история появится у менеджеров, когда они подключатся.</p>':'';
      const messagesHtml=(data.messages||[]).map(m=>'<div class="pas-support-message '+(Number(m.senderId)===currentUserId()?'mine':'')+'"><p>'+esc(m.text)+'</p><time>'+new Date(Number(m.createdAt)).toLocaleString('ru-RU',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'})+'</time></div>').join('');
      box.innerHTML=staffNotice+(messagesHtml||'<p class="pas-support-empty">Напишите ваш вопрос — вам ответит первый освободившийся менеджер.</p>');
      box.scrollTop=box.scrollHeight;
    }catch(e){console.warn('[PAS support chat]',e.message);}
  }
  function currentUserId(){return myId||-1;}
  async function send(event){
    event.preventDefault();const input=document.getElementById('pasSupportInput'),button=event.submitter,text=(input?.value||'').trim();if(!text||!chatId||loading)return;
    if(button)button.disabled=true;
    try{
      await api('/api/support/messages',{method:'POST',body:{text}});
      input.value='';
      await loadMessages();
    }catch(e){
      console.warn('[PAS support chat] Не удалось отправить сообщение:',e.message);
      const box=document.getElementById('pasSupportMessages');
      if(box){const error=document.createElement('p');error.className='pas-support-inline-error';error.textContent='Не удалось отправить сообщение. Проверьте подключение и попробуйте ещё раз.';box.appendChild(error);box.scrollTop=box.scrollHeight;}
    }finally{if(button)button.disabled=false;}
  }
  function startPolling(){stopPolling();pollHandle=setInterval(loadMessages,5000);}
  function stopPolling(){if(pollHandle){clearInterval(pollHandle);pollHandle=null;}}
  window.openSupportChat=openSupportChat;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
