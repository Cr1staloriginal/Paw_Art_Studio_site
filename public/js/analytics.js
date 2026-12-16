/* PAS Analytics — обезличенный сбор статистики после согласия посетителя. */
(() => {
  'use strict';
  const CONSENT_KEY = 'pas_analytics_consent';
  const VISITOR_KEY = 'pas_analytics_visitor';
  const SESSION_KEY = 'pas_analytics_session';
  const SESSION_TTL = 30 * 60 * 1000;
  const randomId = () => {
    if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '');
    return 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'.replace(/[x]/g, () => Math.floor(Math.random()*16).toString(16));
  };
  const getId = (storage, key) => {
    let value = storage.getItem(key);
    if (!value) { value = randomId(); storage.setItem(key, value); }
    return value;
  };
  const parseAgent = () => {
    const ua = navigator.userAgent || '';
    const deviceType = /ipad|tablet/i.test(ua) ? 'tablet' : /mobile|android|iphone|ipod/i.test(ua) ? 'mobile' : 'desktop';
    const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
    const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
    return {deviceType,browser,os};
  };
  let sessionId = null;
  let visitorId = null;
  let lastActivity = Date.now();
  let lastPage = '';
  let started = false;
  const session = () => {
    const now = Date.now();
    const saved = Number(sessionStorage.getItem(SESSION_KEY + ':time') || 0);
    if (!sessionId || now - saved > SESSION_TTL) {
      sessionId = randomId();
      sessionStorage.setItem(SESSION_KEY, sessionId);
    } else sessionId = sessionStorage.getItem(SESSION_KEY);
    sessionStorage.setItem(SESSION_KEY + ':time', String(now));
    return sessionId;
  };
  const send = (type, extra = {}, beacon = false) => {
    if (localStorage.getItem(CONSENT_KEY) !== 'yes') return;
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
      navigator.sendBeacon('/api/analytics/collect', new Blob([body], {type:'application/json'}));
    } else fetch('/api/analytics/collect', {method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
  };
  const addPrivacyControl = () => {
    if (document.getElementById('pasAnalyticsPrivacy')) return;
    const button = document.createElement('button');
    button.id = 'pasAnalyticsPrivacy';
    button.type = 'button';
    button.textContent = 'Настройки аналитики';
    button.style.cssText = 'position:fixed;z-index:2147482000;left:12px;bottom:12px;padding:7px 10px;border:1px solid #55415f;border-radius:10px;background:#17101d;color:#d4c7da;font:12px system-ui;cursor:pointer;opacity:.82';
    button.addEventListener('click', () => {
      const allow = window.confirm('Разрешить обезличенную аналитику посещений? Нажмите «Отмена», чтобы отключить сбор.');
      localStorage.setItem(CONSENT_KEY, allow ? 'yes' : 'no');
      if (!allow) { sessionStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY + ':time'); }
      button.textContent = allow ? 'Аналитика включена' : 'Аналитика отключена';
      if (allow) start();
    });
    document.body.appendChild(button);
  };
  const showConsent = () => {
    if (localStorage.getItem(CONSENT_KEY)) return;
    const box = document.createElement('aside');
    box.id = 'pasAnalyticsConsent';
    box.setAttribute('role','dialog');
    box.setAttribute('aria-label','Настройки аналитики');
    box.innerHTML = '<div><strong>Помогите улучшить Paw Art Studio</strong><p>Мы можем собирать обезличенную статистику посещений и кликов. Пароли, сообщения и данные форм не отслеживаются.</p><div class="pas-consent-actions"><button type="button" data-choice="yes">Разрешить аналитику</button><button type="button" data-choice="no">Не сейчас</button></div></div>';
    const style = document.createElement('style');
    style.textContent = '#pasAnalyticsConsent{position:fixed;z-index:2147483000;left:16px;right:16px;bottom:16px;display:flex;justify-content:center;font:14px/1.45 system-ui;color:#f8f2fa}#pasAnalyticsConsent>div{max-width:620px;width:100%;padding:18px;border:1px solid #55415f;border-radius:16px;background:#17101d;box-shadow:0 12px 40px #0008}#pasAnalyticsConsent p{margin:8px 0 14px;color:#d4c7da}#pasAnalyticsConsent .pas-consent-actions{display:flex;gap:8px;flex-wrap:wrap}#pasAnalyticsConsent button{border:0;border-radius:10px;padding:10px 14px;font-weight:650;cursor:pointer;background:#d946a6;color:white}#pasAnalyticsConsent button[data-choice=no]{background:#34283b;color:#f8f2fa}';
    document.head.appendChild(style); document.body.appendChild(box);
    box.addEventListener('click', e => {
      const choice=e.target.closest('button[data-choice]')?.dataset.choice;
      if (!choice) return;
      localStorage.setItem(CONSENT_KEY,choice);
      box.remove();
      addPrivacyControl();
      if(choice==='yes') start();
    });
  };
  // Сбор включается только после явного согласия посетителя.
  const start = () => {
    if (started || localStorage.getItem(CONSENT_KEY) !== 'yes') return;
    started = true;
    send('pageview');
    lastPage = location.pathname;
    const nativeFetch = window.fetch.bind(window);
    window.fetch = function(input, init = {}) {
      const url = typeof input === 'string' ? input : input?.url || '';
      const method = String(init?.method || input?.method || 'GET').toUpperCase();
      return nativeFetch(input, init).then(response => {
        if (response.ok && method === 'POST') {
          let route = '';
          try { route = new URL(url, location.href).pathname; } catch {}
          const conversions = {
            '/api/auth/register': 'registration_submitted',
            '/api/projects': 'order_created',
            '/api/requests': 'inquiry_sent',
            '/api/payments/create': 'payment_started'
          };
          if (conversions[route]) send('conversion', {name:conversions[route],target:route});
        }
        return response;
      });
    };
    document.addEventListener('click', e => {
      const el = e.target.closest('a,button,[role="button"],[data-analytics]');
      if (!el || el.closest('#pasAnalyticsConsent') || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const label = (el.getAttribute('data-analytics') || el.getAttribute('aria-label') || el.id || (el.getAttribute('href') ? (() => { try { return new URL(el.getAttribute('href'), location.href).pathname; } catch { return el.tagName; } })() : el.tagName)).slice(0,100);
      send('click',{name:'click',target:label});
    }, true);
    document.addEventListener('visibilitychange', () => { if(document.visibilityState==='visible') lastActivity=Date.now(); });
    window.addEventListener('pagehide', () => send('heartbeat',{},true));
    setInterval(() => {
      if(document.visibilityState==='visible') {
        send('heartbeat');
        lastActivity=Date.now();
      }
    },15000);
    const originalPush=history.pushState;
    history.pushState=function(...args){ originalPush.apply(this,args); if(location.pathname!==lastPage){lastPage=location.pathname;send('pageview');}};
    window.addEventListener('popstate',()=>{if(location.pathname!==lastPage){lastPage=location.pathname;send('pageview');}});
  };
  if (localStorage.getItem(CONSENT_KEY)==='yes') start();
  else {
    if (!localStorage.getItem(CONSENT_KEY)) {
      if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',showConsent,{once:true});
      else showConsent();
    }
    if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',addPrivacyControl,{once:true});
    else addPrivacyControl();
  }
})();
