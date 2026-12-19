/* PAS Analytics — обезличенный сбор статистики только после согласия посетителя. */
(() => {
  'use strict';
  const CONSENT_KEY = 'pas_analytics_consent';
  const VISITOR_KEY = 'pas_analytics_visitor';
  const SESSION_KEY = 'pas_analytics_session';
  const SESSION_TTL = 30 * 60 * 1000;
  const randomId = () => {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID().replace(/-/g, '');
    return 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'.replace(/[x]/g, () => Math.floor(Math.random() * 16).toString(16));
  };
  const safeGet = (storage, key) => { try { return storage.getItem(key); } catch { return null; } };
  const safeSet = (storage, key, value) => { try { storage.setItem(key, value); } catch {} };
  const safeRemove = (storage, key) => { try { storage.removeItem(key); } catch {} };
  const getId = (storage, key) => {
    let value = safeGet(storage, key);
    if (!value) { value = randomId(); safeSet(storage, key, value); }
    return value;
  };
  const parseAgent = () => {
    const ua = navigator.userAgent || '';
    const deviceType = /ipad|tablet/i.test(ua) ? 'tablet' : /mobile|android|iphone|ipod/i.test(ua) ? 'mobile' : 'desktop';
    const browser = /Edg\\//.test(ua) ? 'Edge' : /Firefox\\//.test(ua) ? 'Firefox' : /CriOS|Chrome\\//.test(ua) ? 'Chrome' : /Safari\\//.test(ua) ? 'Safari' : 'Other';
    const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
    return {deviceType,browser,os};
  };
  let sessionId = null, visitorId = null, lastPage = '', started = false, intervalId = null, controller = null;
  let nativeFetch = null, originalPushState = null;
  const session = () => {
    const now = Date.now();
    const savedTime = Number(safeGet(sessionStorage, SESSION_KEY + ':time') || 0);
    const savedId = safeGet(sessionStorage, SESSION_KEY);
    if (!savedId || now - savedTime > SESSION_TTL) {
      sessionId = randomId();
      safeSet(sessionStorage, SESSION_KEY, sessionId);
    } else sessionId = savedId;
    safeSet(sessionStorage, SESSION_KEY + ':time', String(now));
    return sessionId;
  };
  const send = (type, extra = {}, beacon = false) => {
    if (safeGet(localStorage, CONSENT_KEY) !== 'yes') return;
    visitorId = getId(localStorage, VISITOR_KEY);
    const sid = session();
    const agent = parseAgent();
    const params = new URLSearchParams(location.search);
    const payload = {
      sessionId:sid, visitorId, type, path:location.pathname || '/',
      deviceType:agent.deviceType,browser:agent.browser,os:agent.os,
      screen:Math.round(screen.width)+'x'+Math.round(screen.height),
      referrerHost: (() => { try { return document.referrer ? new URL(document.referrer).hostname : ''; } catch { return ''; } })(),
      utmSource:params.get('utm_source') || '', utmMedium:params.get('utm_medium') || '',
      utmCampaign:params.get('utm_campaign') || '', ...extra
    };
    const body = JSON.stringify(payload);
    if (beacon && navigator.sendBeacon) {
      try { if (navigator.sendBeacon('/api/analytics/collect', new Blob([body], {type:'application/json'}))) return; } catch {}
    }
    window.fetch('/api/analytics/collect', {method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
  };
  const addPrivacyControl = () => {
    if (!document.body || document.getElementById('pasAnalyticsPrivacy')) return;
    const button = document.createElement('button');
    button.id = 'pasAnalyticsPrivacy'; button.type = 'button';
    button.textContent = 'Настройки аналитики';
    button.style.cssText = 'position:fixed;z-index:2147482000;left:12px;bottom:12px;padding:7px 10px;border:1px solid #55415f;border-radius:10px;background:#17101d;color:#d4c7da;font:12px system-ui;cursor:pointer;opacity:.82';
    button.addEventListener('click', () => {
      const allow = window.confirm('Разрешить обезличенную аналитику посещений? Нажмите «Отмена», чтобы отключить сбор.');
      safeSet(localStorage, CONSENT_KEY, allow ? 'yes' : 'no');
      button.textContent = allow ? 'Аналитика включена' : 'Аналитика отключена';
      if (allow) start(); else stop();
    });
    document.body.appendChild(button);
  };
  const showConsent = () => {
    if (!document.body || safeGet(localStorage, CONSENT_KEY)) return;
    const box = document.createElement('aside');
    box.id = 'pasAnalyticsConsent'; box.setAttribute('role','dialog'); box.setAttribute('aria-label','Настройки аналитики');
    box.innerHTML = '<div><strong>Помогите улучшить Paw Art Studio</strong><p>Мы можем собирать обезличенную статистику посещений и кликов. Пароли, сообщения и данные форм не отслеживаются.</p><div class="pas-consent-actions"><button type="button" data-choice="yes">Разрешить аналитику</button><button type="button" data-choice="no">Не сейчас</button></div></div>';
    const style = document.createElement('style');
    style.textContent = '#pasAnalyticsConsent{position:fixed;z-index:2147483000;left:16px;right:16px;bottom:16px;display:flex;justify-content:center;font:14px/1.45 system-ui;color:#f8f2fa}#pasAnalyticsConsent>div{max-width:620px;width:100%;padding:18px;border:1px solid #55415f;border-radius:16px;background:#17101d;box-shadow:0 12px 40px #0008}#pasAnalyticsConsent p{margin:8px 0 14px;color:#d4c7da}#pasAnalyticsConsent .pas-consent-actions{display:flex;gap:8px;flex-wrap:wrap}#pasAnalyticsConsent button{border:0;border-radius:10px;padding:10px 14px;font-weight:650;cursor:pointer;background:#d946a6;color:white}#pasAnalyticsConsent button[data-choice=no]{background:#34283b;color:#f8f2fa}';
    document.head.appendChild(style); document.body.appendChild(box);
    box.addEventListener('click', e => {
      const choice=e.target.closest('button[data-choice]')?.dataset.choice;
      if (!choice) return;
      safeSet(localStorage, CONSENT_KEY, choice); box.remove(); addPrivacyControl();
      const privacy=document.getElementById('pasAnalyticsPrivacy');
      if(privacy) privacy.textContent=choice==='yes'?'Аналитика включена':'Аналитика отключена';
      if(choice==='yes') start(); else stop();
    });
  };
  const start = () => {
    if (started || safeGet(localStorage, CONSENT_KEY) !== 'yes') return;
    started = true; controller = new AbortController();
    send('pageview'); lastPage = location.pathname;
    nativeFetch = window.fetch;
    window.fetch = function(input, init = {}) {
      const url = typeof input === 'string' ? input : input?.url || '';
      const method = String(init?.method || input?.method || 'GET').toUpperCase();
      return nativeFetch.call(this, input, init).then(response => {
        if (response.ok && method === 'POST' && safeGet(localStorage, CONSENT_KEY) === 'yes') {
          let route = ''; try { route = new URL(url, location.href).pathname; } catch {}
          const conversions = {'/api/auth/register':'registration_submitted','/api/projects':'order_created','/api/requests':'inquiry_sent','/api/payments/create':'payment_started'};
          if (conversions[route]) send('conversion', {name:conversions[route],target:route});
        }
        return response;
      });
    };
    const signal = controller.signal;
    document.addEventListener('click', e => {
      const el = e.target.closest('a,button,[role="button"],[data-analytics]');
      if (!el || el.closest('#pasAnalyticsConsent,#pasAnalyticsPrivacy') || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const label = (el.getAttribute('data-analytics') || el.getAttribute('aria-label') || el.id || (el.getAttribute('href') ? (() => { try { return new URL(el.getAttribute('href'), location.href).pathname; } catch { return el.tagName; } })() : el.tagName)).slice(0,100);
      send('click',{name:'click',target:label});
    }, {capture:true,signal});
    window.addEventListener('pagehide', () => send('heartbeat',{ended:true},true), {signal});
    intervalId = window.setInterval(() => { if(document.visibilityState==='visible') send('heartbeat'); },15000);
    originalPushState = history.pushState;
    history.pushState = function(...args) { originalPushState.apply(this,args); if(location.pathname!==lastPage){lastPage=location.pathname;send('pageview');} };
    window.addEventListener('popstate',()=>{if(location.pathname!==lastPage){lastPage=location.pathname;send('pageview');}},{signal});
  };
  const stop = () => {
    if (!started) return;
    started = false;
    if (intervalId) window.clearInterval(intervalId);
    intervalId = null;
    controller?.abort(); controller = null;
    if (nativeFetch) window.fetch = nativeFetch;
    if (originalPushState) history.pushState = originalPushState;
    nativeFetch = null; originalPushState = null;
    sessionId = null;
    safeRemove(sessionStorage, SESSION_KEY); safeRemove(sessionStorage, SESSION_KEY + ':time');
  };
  const boot = () => {
    if (safeGet(localStorage, CONSENT_KEY) === 'yes') { addPrivacyControl(); start(); }
    else { addPrivacyControl(); if (!safeGet(localStorage, CONSENT_KEY)) showConsent(); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',boot,{once:true}); else boot();
})();
