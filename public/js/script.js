/* Paw Art Studio v3.8 — гибрид: старый дизайн + новые фичи */

const API = '';
const TOKEN_KEY = 'paw_token';
const ROLE_LABELS = { client: 'Клиент', executor: 'Исполнитель', manager: 'Менеджер', admin: 'Администратор' };
const STATUS_LABELS = { open: 'Открыт', in_progress: 'В работе', review: 'На проверке', completed: 'Завершён', cancelled: 'Отменён' };
const WD_STATUS = { pending: 'На рассмотрении', approved: 'Выплачено', rejected: 'Отклонено' };
const WD_STATUS_CLASS = { pending: 'status-review', approved: 'status-completed', rejected: 'status-cancelled' };

let partnerAttributionPromise = Promise.resolve();

const state = {
    user: null, transactions: [], userWithdrawals: [],
    adminUsers: [], adminRequests: [], adminContactRequests: [], adminStats: null, adminWithdrawals: [], adminTransactions: [],
    projects: [], projectFilter: 'all', currentProject: null,
    chats: [], chatMessages: {}, currentChatId: null, chatPeer: null,
    socket: null, onlineUsers: new Set(),
    moneyMode: 'deposit',
    allPortfolio: [], myPortfolio: [], portfolioFilter: 'all',
    content: null,
    pendingEmail: null,
};

function getToken() { return localStorage.getItem(TOKEN_KEY); }
function setToken(t) { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); }

async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const isForm = options.body instanceof FormData;
    if (isForm) delete headers['Content-Type'];
    const res = await fetch(API + path, { ...options, headers, body: isForm ? options.body : (options.body ? JSON.stringify(options.body) : undefined) });
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok) { const err = new Error(data?.message || data?.error || `Ошибка ${res.status}`); err.status = res.status; throw err; }
    return data;
}

function pasLocale() { return window.PAS_I18N?.language === 'en' ? 'en-US' : 'ru-RU'; }
function formatMoney(k) { const r = (Number(k) || 0) / 100; return new Intl.NumberFormat(pasLocale(), { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(r) + ' ₽'; }
function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function formatTime(ts) { const d = new Date(ts), now = new Date(), diff = (now - d) / 1000, en = pasLocale() === 'en-US'; if (diff < 60) return en ? 'now' : 'сейчас'; if (diff < 3600) return Math.floor(diff / 60) + (en ? ' min' : ' мин'); if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(pasLocale(), { hour: '2-digit', minute: '2-digit' }); return d.toLocaleDateString(pasLocale(), { day: '2-digit', month: '2-digit' }); }
function formatDateTime(ts) { const d = new Date(ts); return d.toLocaleDateString(pasLocale(), { day: '2-digit', month: '2-digit', year: '2-digit' }) + ' · ' + d.toLocaleTimeString(pasLocale(), { hour: '2-digit', minute: '2-digit' }); }
function userAvatarHtml(u) { if (u?.avatar) return `<img src="${escapeHtml(u.avatar)}" alt="">`; return `<span>${(u?.name || '?').charAt(0).toUpperCase()}</span>`; }

function scrollToSection(id) { const el = document.getElementById(id); if (!el) { console.warn(`Раздел не найден: #${id}`); showToast('Раздел временно недоступен', 'error'); return; } const header = document.querySelector('header'); const offset = (header?.getBoundingClientRect().height || 70) + 12; const top = el.getBoundingClientRect().top + window.pageYOffset - offset; window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); if (location.hash !== `#${id}`) history.replaceState(null, '', `#${id}`); closeMenu(); }
function dismissInquiryBar() {
    const bar = document.getElementById('pawInquiryBar');
    if (bar) bar.classList.add('is-dismissed');
}
function scrollToTop() { window.scrollTo({ top: 0, behavior: 'smooth' }); closeMenu(); }
function toggleMenu() { document.getElementById('navLinks').classList.toggle('open'); document.getElementById('burger').classList.toggle('active'); }
function closeMenu() { document.getElementById('navLinks').classList.remove('open'); document.getElementById('burger').classList.remove('active'); }

document.addEventListener('click', (e) => {
    const nav = document.getElementById('navLinks'), burger = document.getElementById('burger');
    if (nav && burger && !nav.contains(e.target) && !burger.contains(e.target)) closeMenu();
    const box = document.getElementById('userBox'), menu = document.getElementById('userMenu');
    if (box && menu && !box.contains(e.target)) menu.classList.add('hidden');
});
window.addEventListener('resize', () => { if (window.innerWidth > 900) closeMenu(); });

function showToast(text, type) { const t = document.getElementById('toast'); if (!t) return; t.textContent = text; t.classList.toggle('error', type === 'error'); t.classList.add('show'); clearTimeout(t._timeout); t._timeout = setTimeout(() => t.classList.remove('show'), 3500); }

/* EMAIL */
const CONTACT_EMAIL = 'pawartstudioofficial@gmail.com';

function openEmail() {
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    if (isMobile) window.location.href = `mailto:${CONTACT_EMAIL}`;
    else window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${CONTACT_EMAIL}&su=${encodeURIComponent('Заявка с сайта Paw Art Studio')}`, '_blank');
}
function copyEmail() {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(CONTACT_EMAIL).then(() => showToast(`📋 Email скопирован: ${CONTACT_EMAIL}`)).catch(() => fallbackCopy(CONTACT_EMAIL));
    } else fallbackCopy(CONTACT_EMAIL);
}
function fallbackCopy(text) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); showToast(`📋 Email скопирован: ${text}`); } catch (e) { showToast('❌ Не удалось скопировать', 'error'); }
    document.body.removeChild(ta);
}
function openSocial(type, value) {
    if (!value) return;
    if (type === 'discord') { const url = value.startsWith('http') ? value : `https://${value}`; window.open(url, '_blank'); }
    else if (type === 'telegram') { const username = value.replace(/^@/, '').replace(/^https?:\/\/t\.me\//, ''); window.open(`https://t.me/${username}`, '_blank'); }
}

/* AUTH */
function openAuth() {
    document.getElementById('authModal').classList.add('open');
    document.body.style.overflow = 'hidden';
    switchAuthTab('login');
}
function closeAuth() {
    document.getElementById('authModal').classList.remove('open');
    if (!isAnyModalOpen()) document.body.style.overflow = '';
    document.getElementById('loginForm')?.reset();
    document.getElementById('registerForm')?.reset();
    document.getElementById('verifyForm')?.reset();
    // Возвращаем табы на место
    document.getElementById('authTabs')?.classList.remove('hidden');
    document.getElementById('loginForm')?.classList.add('hidden');
    document.getElementById('registerForm')?.classList.add('hidden');
    document.getElementById('verifyForm')?.classList.add('hidden');
    document.getElementById('forgotPasswordForm')?.classList.add('hidden');
    document.getElementById('resetPasswordForm')?.classList.add('hidden');
    // Сбрасываем активный таб на login
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'login'));
}

function showForgotPassword() {
    ['loginForm','registerForm','verifyForm','resetPasswordForm'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
    document.getElementById('authTabs')?.classList.add('hidden');
    document.getElementById('forgotPasswordForm')?.classList.remove('hidden');
    const subtitle = document.getElementById('authSubtitle');
    if (subtitle) subtitle.textContent = 'Восстановление доступа';
    const loginEmail = document.getElementById('loginEmail')?.value.trim();
    const forgotEmail = document.getElementById('forgotEmail');
    if (forgotEmail && loginEmail && !forgotEmail.value) forgotEmail.value = loginEmail;
    const error = document.getElementById('resetPasswordError'); if (error) error.textContent = '';
}
async function handleForgotPassword(e) {
    e.preventDefault();
    const email = document.getElementById('forgotEmail').value.trim();
    const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
    try {
        await api('/api/auth/forgot-password', { method: 'POST', body: { email } });
        state.pendingEmail = email;
        document.getElementById('forgotPasswordForm').classList.add('hidden');
        document.getElementById('resetPasswordForm').classList.remove('hidden');
        document.getElementById('authSubtitle').textContent = 'Установить новый пароль';
        showToast('Если аккаунт существует, код отправлен на почту');
    } catch (err) { showToast('❌ ' + err.message, 'error'); }
    finally { btn.disabled = false; }
}
async function handleResetPassword(e) {
    e.preventDefault();
    const code = document.getElementById('resetCode').value.trim();
    const password = document.getElementById('resetNewPassword').value;
    const confirm = document.getElementById('resetConfirmPassword').value;
    const error = document.getElementById('resetPasswordError');
    if (password.length < 6) { error.textContent = 'Пароль должен содержать минимум 6 символов'; return; }
    if (password !== confirm) { error.textContent = 'Пароли не совпадают'; return; }
    const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
    try {
        await api('/api/auth/reset-password', { method: 'POST', body: { email: state.pendingEmail || document.getElementById('forgotEmail').value.trim(), code, password } });
        e.target.reset();
        document.getElementById('resetPasswordForm').classList.add('hidden');
        document.getElementById('authTabs').classList.remove('hidden');
        switchAuthTab('login');
        document.getElementById('loginEmail').value = state.pendingEmail || '';
        showToast('Пароль изменён. Теперь войдите с новым паролем.');
    } catch (err) { error.textContent = err.message; showToast('❌ ' + err.message, 'error'); }
    finally { btn.disabled = false; }
}

function switchAuthTab(tab) {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    document.getElementById('authTabs').classList.remove('hidden');
    document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
    document.getElementById('registerForm').classList.toggle('hidden', tab !== 'register');
    document.getElementById('verifyForm').classList.add('hidden');
    document.getElementById('forgotPasswordForm')?.classList.add('hidden');
    document.getElementById('resetPasswordForm')?.classList.add('hidden');
    const sub = document.getElementById('authSubtitle');
    if (sub) sub.textContent = tab === 'register' ? 'Создайте новый аккаунт' : 'Войдите или создайте аккаунт';
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
    try {
        const { token, user } = await api('/api/auth/login', { method: 'POST', body: { email, password } });
        setToken(token); state.user = user; closeAuth();
        await afterLogin();
        showToast(`👋 Добро пожаловать, ${user.name}!`);
    } catch (err) { showToast('❌ ' + err.message, 'error'); }
    finally { btn.disabled = false; }
}

async function handleRegister(e) {
    e.preventDefault();
    const name = document.getElementById('regName').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const password = document.getElementById('regPassword').value;
    const agreementAccepted = document.getElementById('regAgreement')?.checked === true;
    if (!agreementAccepted) { showToast('❌ Для регистрации необходимо принять Пользовательское соглашение.', 'error'); return; }
    const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
    try {
        const ref = localStorage.getItem('paw_ref') || null;
        await partnerAttributionPromise.catch(() => {});
        const partnerToken = localStorage.getItem('paw_partner_token') || null;
        const data = await api('/api/auth/register', { method: 'POST', body: { name, email, password, ref, partnerToken, agreementAccepted } });
        state.pendingEmail = data.email;

        // Показать панель верификации, скрыть остальные
        document.getElementById('authTabs').classList.add('hidden');
        document.getElementById('loginForm').classList.add('hidden');
        document.getElementById('registerForm').classList.add('hidden');
        document.getElementById('verifyForm').classList.remove('hidden');
        document.getElementById('verifyEmailTarget').textContent = data.email;
        const vErr = document.getElementById('verifyError'); if (vErr) vErr.textContent = '';
        showToast('📧 Код отправлен на ' + data.email);
    } catch (err) { showToast('❌ ' + err.message, 'error'); }
    finally { btn.disabled = false; }
}

async function handleVerify(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const codeInput = document.getElementById('verifyCode');
    const errorEl = document.getElementById('verifyError');
    const btn = form.querySelector('button[type="submit"]');
    const code = codeInput.value.replace(/\D/g, '').slice(0, 6);
    const email = state.pendingEmail;
    codeInput.value = code;
    if (errorEl) errorEl.textContent = '';

    if (!email) {
        if (errorEl) errorEl.textContent = 'Email не найден. Вернитесь к регистрации и запросите код заново.';
        return;
    }
    if (!/^\d{6}$/.test(code)) {
        if (errorEl) errorEl.textContent = 'Введите ровно 6 цифр из письма.';
        codeInput.focus();
        return;
    }

    if (btn) btn.disabled = true;
    codeInput.disabled = true;
    let data;
    try {
        data = await api('/api/auth/verify-email', { method: 'POST', body: { email, code } });
        if (!data || typeof data.token !== 'string' || !data.token || !data.user || !data.user.id) {
            throw new Error('Сервер вернул неполные данные. Попробуйте позже.');
        }
    } catch (err) {
        console.error('Ошибка подтверждения email:', err);
        if (errorEl) errorEl.textContent = err.message || 'Не удалось подтвердить email. Попробуйте ещё раз.';
        showToast('❌ ' + (err.message || 'Ошибка подтверждения email'), 'error');
        if (btn) btn.disabled = false;
        codeInput.disabled = false;
        return;
    }

    setToken(data.token);
    state.user = data.user;
    closeAuth();
    showToast('🎉 Email подтверждён! Добро пожаловать, ' + data.user.name + '!');
    try {
        await afterLogin();
    } catch (loginError) {
        console.error('Ошибка загрузки данных после авторизации:', loginError);
        showToast('Вы вошли, но не все данные кабинета удалось загрузить. Обновите страницу.', 'error');
    } finally {
        if (btn) btn.disabled = false;
        codeInput.disabled = false;
    }
}

async function resendCode() {
    if (!state.pendingEmail) return showToast('⚠️ Email не найден', 'error');
    try {
        await api('/api/auth/resend-code', { method: 'POST', body: { email: state.pendingEmail } });
        showToast('📧 Код отправлен повторно');
    } catch (err) {
        const vErr = document.getElementById('verifyError'); if (vErr) vErr.textContent = err.message;
        showToast('❌ ' + err.message, 'error');
    }
}

function getRefFromUrl() {
 const value=new URLSearchParams(location.search).get('ref');
 if(value){localStorage.setItem('paw_ref',value.trim().toUpperCase());localStorage.setItem('paw_ref_at',String(Date.now()));localStorage.removeItem('paw_partner_token');return value.trim().toUpperCase();}
 const saved=localStorage.getItem('paw_ref'),savedAt=Number(localStorage.getItem('paw_ref_at')||0);
 if(saved&&savedAt&&Date.now()-savedAt<30*24*60*60*1000)return saved;
 localStorage.removeItem('paw_ref');localStorage.removeItem('paw_ref_at');return null;
}

async function logout() {
    setToken(null); localStorage.removeItem('paw_partner_token'); localStorage.removeItem('paw_ref'); localStorage.removeItem('paw_ref_at'); state.user = null; state.chats = []; state.chatMessages = {}; state.currentChatId = null;
    if (state.socket) { state.socket.disconnect(); state.socket = null; }
    closeDashboard(); closeAdminPanel(); closeMessenger(); closeProfileEditor(); closeMyPortfolio(); closeUserFull(); closeContentEditor();
    updateUI(); loadProjects(); loadAllPortfolio();
    showToast('👋 Вы вышли');
}
async function afterLogin() { updateUI(); connectSocket(); await Promise.all([loadProjects(), loadAllPortfolio(), loadChats()]); }

/* UI */
function updateUI() {
    const u = state.user;
    const loginBtn = document.getElementById('loginBtn'), userBox = document.getElementById('userBox');
    const adminBtn = document.getElementById('adminBtn'), adminMenuLink = document.getElementById('adminMenuLink');
    const createProjectBtn = document.getElementById('createProjectBtn');
    const contentLink = document.getElementById('contentMenuLink');

    if (u) {
        loginBtn.classList.add('hidden'); userBox.classList.remove('hidden');
        document.getElementById('userName').textContent = u.name;
        document.getElementById('userRole').textContent = ROLE_LABELS[u.role] || u.role;
        document.getElementById('balanceChip').textContent = formatMoney(u.balance);
        document.getElementById('dashName').textContent = u.name;
        document.getElementById('dashRole').textContent = ROLE_LABELS[u.role] || u.role;
        document.getElementById('dashBalance').textContent = formatMoney(u.balance);
        document.getElementById('roleCurrentValue').textContent = ROLE_LABELS[u.role] || u.role;

        const avatarEl = document.getElementById('dashAvatar'), userAvatarEl = document.getElementById('userAvatar');
        if (u.avatar) {
            avatarEl.innerHTML = `<img src="${escapeHtml(u.avatar)}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`;
            userAvatarEl.innerHTML = `<img src="${escapeHtml(u.avatar)}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`;
        } else {
            avatarEl.textContent = u.name.charAt(0).toUpperCase();
            userAvatarEl.innerHTML = `<span id="userInitial">${u.name.charAt(0).toUpperCase()}</span>`;
        }

        const pendingBlock = document.getElementById('rolePending'), requestBlock = document.getElementById('roleRequestBlock');
        if (u.requestedRole) { pendingBlock.classList.remove('hidden'); requestBlock.classList.add('hidden'); document.getElementById('rolePendingText').textContent = `Заявка на роль «${ROLE_LABELS[u.requestedRole]}» на рассмотрении`; }
        else if (u.role === 'admin') { pendingBlock.classList.add('hidden'); requestBlock.classList.add('hidden'); }
        else { pendingBlock.classList.add('hidden'); requestBlock.classList.remove('hidden'); }

        // Не предлагаем пользователю повторно запрашивать уже назначенную ему роль.
        document.getElementById('requestExecutorRoleBtn')?.classList.toggle('hidden', u.role === 'executor' || u.role === 'admin');
        document.getElementById('requestManagerRoleBtn')?.classList.toggle('hidden', u.role === 'manager' || u.role === 'admin');

        const canEditSite = u.role === 'admin' || u.role === 'manager';
        if (u.role === 'admin') {
            adminBtn.classList.remove('hidden'); adminMenuLink.classList.remove('hidden');
            const isRoot = u.isRoot === true || Number(u.isRoot ?? u.is_root ?? 0) === 1;
            const editorAdminButton = document.getElementById('contentEditorAdminButton');
            adminBtn.style.background = isRoot ? 'linear-gradient(135deg, #fbbf24, #f59e0b)' : '';
            adminBtn.title = isRoot ? '👑 Главный админ' : 'Админ';
            if (contentLink) contentLink.classList.remove('hidden');
            if (editorAdminButton) editorAdminButton.classList.remove('hidden');
        } else {
            adminBtn.classList.add('hidden'); adminMenuLink.classList.add('hidden');
            if (contentLink) contentLink.classList.toggle('hidden', !canEditSite);
            const editorAdminButton = document.getElementById('contentEditorAdminButton');
            if (editorAdminButton) editorAdminButton.classList.toggle('hidden', !canEditSite);
        }
        const isExecutor = u.role === 'executor';
        if (isExecutor) createProjectBtn.classList.add('hidden'); else createProjectBtn.classList.remove('hidden');

        // Показываем инструменты только тем ролям, которым они действительно доступны.
        document.getElementById('dashWithdrawalsTab')?.classList.toggle('hidden', !isExecutor);
        document.getElementById('withdrawBtn')?.classList.toggle('hidden', !isExecutor);
        const portfolioLink = document.getElementById('myPortfolioMenuLink');
        const canManagePortfolio = ['executor', 'manager', 'admin'].includes(u.role);
        if (portfolioLink) portfolioLink.classList.toggle('hidden', !canManagePortfolio);

        // Если роль изменилась во время открытого кабинета, не оставляем недоступную вкладку активной.
        if (!isExecutor && document.querySelector('.dash-tab.active')?.dataset.dtab === 'withdrawals') {
            switchDashTab('wallet');
        }
    } else {
        loginBtn.classList.remove('hidden'); userBox.classList.add('hidden');
        adminBtn.classList.add('hidden'); adminMenuLink.classList.add('hidden');
        if (contentLink) contentLink.classList.add('hidden');
        const editorAdminButton = document.getElementById('contentEditorAdminButton');
        if (editorAdminButton) editorAdminButton.classList.add('hidden');
        document.getElementById('dashWithdrawalsTab')?.classList.add('hidden');
        document.getElementById('withdrawBtn')?.classList.add('hidden');
        document.getElementById('myPortfolioMenuLink')?.classList.add('hidden');
        document.getElementById('requestExecutorRoleBtn')?.classList.add('hidden');
        document.getElementById('requestManagerRoleBtn')?.classList.add('hidden');
    }
}
function toggleUserMenu() { document.getElementById('userMenu').classList.toggle('hidden'); }
function isAnyModalOpen() {
    return ['adminModal','authModal','moneyModal','dashboardModal','profileModal','projectModal','projectDetailModal','myPortfolioModal','userFullModal','contentModal','packageModal']
        .some(id => document.getElementById(id)?.classList.contains('open'));
}

async function fetchMe() {
    if (!getToken()) return;
    try {
        const { user } = await api('/api/me');
        state.user = user; updateUI(); connectSocket();
        await Promise.all([loadProjects(), loadAllPortfolio(), loadChats()]);
    } catch {
        setToken(null); state.user = null; updateUI(); loadProjects(); loadAllPortfolio();
    }
}

/* CONTENT */
async function loadAndApplyContent() {
    try { const { content } = await api('/api/content'); state.content = content; applyContent(content); }
    catch (err) { console.warn('Контент не загружен:', err.message); }
}
function applyPackagePrices(content) {
    if (!content || typeof PACKAGES === 'undefined') return;
    Object.entries(PACKAGES).forEach(([packageId, pkg]) => {
        pkg.items.forEach(item => {
            const key = `package_${packageId}_${item.id.replace(/-/g, '_')}_price`;
            const saved = content[key];
            if (saved === undefined || saved === null || String(saved).trim() === '') return;
            const price = Number(saved);
            if (Number.isFinite(price) && price >= 0) item.price = price;
        });
    });
}

function applyContent(c) {
    if (!c) return;
    applyPackagePrices(c);
    ['hero_eyebrow','hero_title','hero_subtitle','hero_badge_1','hero_badge_2','hero_badge_3'].forEach(k => setText(`[data-content="${k}"]`, c[k]));
    if (c.hero_image) {
        const heroBg = document.querySelector('.hero-bg');
        if (heroBg) {
            heroBg.style.backgroundImage = `url("${String(c.hero_image).replace(/["\\\\]/g, '')}")`;
            heroBg.style.backgroundSize = 'cover';
            heroBg.style.backgroundPosition = 'center';
        }
    }
    for (let i = 1; i <= 6; i++) {
        setText(`[data-content="service_${i}_name"]`, c[`service_${i}_name`]);
        setText(`[data-content="service_${i}_desc"]`, c[`service_${i}_desc`]);
        const priceNode = document.querySelector(`[data-content="service_${i}_price"]`);
        const card = priceNode?.closest('.service-card');
        const unitValue = c[`service_${i}_unit_price`];
        const minValue = c[`service_${i}_min_qty`];
        const maxValue = c[`service_${i}_max_qty`];
        if (card && unitValue !== undefined && String(unitValue).trim() !== '') {
            const unit = Number(String(unitValue).replace(',', '.'));
            if (Number.isFinite(unit) && unit >= 0) card.dataset.unitPrice = String(unit);
        }
        if (card && minValue !== undefined && String(minValue).trim() !== '') {
            const min = Number(minValue);
            if (Number.isInteger(min) && min >= 0) card.dataset.min = String(min);
        }
        if (card && maxValue !== undefined && String(maxValue).trim() !== '') {
            const max = Number(maxValue);
            if (Number.isInteger(max) && max >= 0) card.dataset.max = String(max);
        }
        const unit = Number(card?.dataset.unitPrice);
        const min = Number(card?.dataset.min ?? 1);
        const legacyPrice = String(c[`service_${i}_price`] ?? '').trim();
        if (card && Number.isFinite(unit) && unit >= 0) {
            const display = `от ${new Intl.NumberFormat('ru-RU').format(unit * min)} ₽`;
            card.dataset.price = display;
            if (priceNode) priceNode.textContent = display;
        } else if (priceNode && legacyPrice) {
            priceNode.textContent = legacyPrice;
            if (card) card.dataset.price = legacyPrice;
        }
        if (card && c[`service_${i}_name`]) card.dataset.service = c[`service_${i}_name`];
        if (card && c[`service_${i}_desc`]) card.dataset.detail = c[`service_${i}_desc`];
        const image = document.querySelector(`[data-content="service_${i}_image"]`);
        if (image && c[`service_${i}_image`]) {
            if (image.matches('img')) image.src = c[`service_${i}_image`];
            else image.style.backgroundImage = `url("${String(c[`service_${i}_image`]).replace(/["\\\\]/g, '')}")`;
        }
    }
    for (let i = 1; i <= 5; i++) {
        setText(`[data-content="pricing_${i}_name"]`, c[`pricing_${i}_name`]);
        setText(`[data-content="pricing_${i}_price"]`, c[`pricing_${i}_price`]);
        const features = (c[`pricing_${i}_features`] || '').split('|').filter(Boolean);
        const ul = document.querySelector(`[data-content="pricing_${i}_features"]`);
        if (ul && features.length) ul.innerHTML = features.map(f => `<li><i class="fas fa-check"></i> ${escapeHtml(f.trim())}</li>`).join('');
    }
    setText('[data-content="package_offer_1_price"]', c.package_offer_1_price);
    setText('[data-content="package_offer_2_price"]', c.package_offer_2_price);
    ['about_text','about_quote','about_stat_1','about_stat_1_desc','about_stat_2','about_stat_2_desc','about_stat_3','about_stat_3_desc'].forEach(k => setText(`[data-content="${k}"]`, c[k]));
    setText('[data-content="contact_discord"]', c.contact_discord);
    setText('[data-content="contact_telegram"]', c.contact_telegram);
    setText('[data-content="contact_email"]', c.contact_email);
    setText('[data-content="footer_text"]', c.footer_text);
    for (let i = 1; i <= 5; i++) {
        setText(`[data-content="faq_${i}_q"]`, c[`faq_${i}_q`]);
        setText(`[data-content="faq_${i}_a"]`, c[`faq_${i}_a`]);
    }
}
function setText(selector, value) { if (value === undefined || value === null) return; const el = document.querySelector(selector); if (el) el.textContent = value; }

/* CONTENT EDITOR */
const CONTENT_FIELDS = [
    { section: '🎨 Hero', fields: [
        { key: 'hero_eyebrow', label: 'Надзаголовок' }, { key: 'hero_title', label: 'Заголовок' },
        { key: 'hero_subtitle', label: 'Подзаголовок', type: 'textarea' },
        { key: 'hero_badge_1', label: 'Бейдж 1' }, { key: 'hero_badge_2', label: 'Бейдж 2' }, { key: 'hero_badge_3', label: 'Бейдж 3' },
        { key: 'hero_image', label: 'Фоновое изображение', type: 'image' },
    ]},
    { section: '🛠 Услуги', fields: Array.from({ length: 6 }, (_, i) => { const n = i + 1; return [
        { key: `service_${n}_name`, label: `Услуга ${n} — название` }, { key: `service_${n}_desc`, label: `Услуга ${n} — описание`, type: 'textarea' }, { key: `service_${n}_unit_price`, label: `Услуга ${n} — цена за единицу (₽)`, type: 'number', step: '0.01' }, { key: `service_${n}_min_qty`, label: `Услуга ${n} — минимум количества`, type: 'number', step: '1' }, { key: `service_${n}_max_qty`, label: `Услуга ${n} — максимум количества`, type: 'number', step: '1' }, { key: `service_${n}_image`, label: `Услуга ${n} — изображение`, type: 'image' },
    ]; }).flat() },
    { section: '💰 Тарифы', fields: Array.from({ length: 5 }, (_, i) => { const n = i + 1; return [
        { key: `pricing_${n}_name`, label: `Тариф ${n} — название` }, { key: `pricing_${n}_price`, label: `Тариф ${n} — цена` }, { key: `pricing_${n}_features`, label: `Тариф ${n} — фичи (через |)`, type: 'textarea' },
    ]; }).flat() },
    { section: '📌 Отображаемые цены пакетов', fields: [
        { key: 'package_offer_1_price', label: 'Пак «Бренд» — текст цены' },
        { key: 'package_offer_2_price', label: 'Пак «Под ключ» — текст цены' },
    ]},
    { section: '📦 Цены элементов пакетов (₽ за штуку)', fields: [
        { key: 'package_ds_avatar_price', label: 'Пак DS — Ава', type: 'number' },
        { key: 'package_ds_banner_price', label: 'Пак DS — Баннер сезонный', type: 'number' },
        { key: 'package_ds_sticker_price', label: 'Пак DS — Стикер', type: 'number' },
        { key: 'package_ds_mascot_price', label: 'Пак DS — Маскот', type: 'number' },
        { key: 'package_ds_roles_price', label: 'Пак DS — Настройка ролей и каналов', type: 'number' },
        { key: 'package_ds_boost_price', label: 'Пак DS — Буст', type: 'number' },
        { key: 'package_streamer_model2d_price', label: 'Пак стримера — 2D моделька', type: 'number' },
        { key: 'package_streamer_emoji_price', label: 'Пак стримера — Эмодзи', type: 'number' },
        { key: 'package_streamer_art_price', label: 'Пак стримера — Арт', type: 'number' },
        { key: 'package_streamer_overlay_price', label: 'Пак стримера — Оверлей', type: 'number' },
        { key: 'package_brand_brand_mascot_price', label: 'Пак «Бренд» — Маскот', type: 'number' },
        { key: 'package_brand_brand_sticker_price', label: 'Пак «Бренд» — Стикер', type: 'number' },
        { key: 'package_brand_brand_overlay_price', label: 'Пак «Бренд» — Оверлей', type: 'number' },
        { key: 'package_full_full_mascot_price', label: 'Пак «Под ключ» — Маскот', type: 'number' },
        { key: 'package_full_full_sticker_price', label: 'Пак «Под ключ» — Стикер', type: 'number' },
        { key: 'package_full_full_overlay_price', label: 'Пак «Под ключ» — Оверлей', type: 'number' },
        { key: 'package_full_full_banner_price', label: 'Пак «Под ключ» — Баннер', type: 'number' },
        { key: 'package_full_full_animation_price', label: 'Пак «Под ключ» — Анимация', type: 'number' },
    ]},
    { section: '👥 О нас', fields: [
        { key: 'about_text', label: 'Текст', type: 'textarea' }, { key: 'about_quote', label: 'Цитата', type: 'textarea' },
        { key: 'about_stat_1', label: 'Цифра 1' }, { key: 'about_stat_1_desc', label: 'Подпись 1' },
        { key: 'about_stat_2', label: 'Цифра 2' }, { key: 'about_stat_2_desc', label: 'Подпись 2' },
        { key: 'about_stat_3', label: 'Цифра 3' }, { key: 'about_stat_3_desc', label: 'Подпись 3' },
    ]},
    { section: '📞 Контакты', fields: [{ key: 'contact_discord', label: 'Discord' }, { key: 'contact_telegram', label: 'Telegram' }, { key: 'contact_email', label: 'Email' }] },
    { section: '❓ FAQ', fields: Array.from({ length: 5 }, (_, i) => { const n = i + 1; return [{ key: `faq_${n}_q`, label: `Вопрос ${n}` }, { key: `faq_${n}_a`, label: `Ответ ${n}`, type: 'textarea' }]; }).flat() },
    { section: '📄 Footer', fields: [{ key: 'footer_text', label: 'Текст под логотипом' }] },
];

async function openContentEditor() {
    if (!state.user) return openAuth();
    if (!['admin', 'manager'].includes(state.user.role)) return showToast('⛔ Нет доступа к редактору сайта', 'error');

    const modal = document.getElementById('contentModal');
    if (!modal) return showToast('❌ Окно редактора не найдено', 'error');

    try {
        const { content } = await api('/api/content');
        state.content = content || {};
    } catch (err) {
        showToast('❌ Не удалось загрузить редактор: ' + err.message, 'error');
        return;
    }

    renderContentEditor();
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
    document.getElementById('userMenu')?.classList.add('hidden');
}
function closeContentEditor() {
    document.getElementById('contentModal')?.classList.remove('open');
    if (!isAnyModalOpen()) document.body.style.overflow = '';
}

function renderContentEditor() {
    const c = state.content || {};
    // Seed editable prices and quantity limits from the six live service cards.
    for (let i = 1; i <= 6; i++) {
        const card = document.querySelector(`[data-content="service_${i}_price"]`)?.closest('.service-card');
        const values = {
            [`service_${i}_unit_price`]: card?.dataset.unitPrice,
            [`service_${i}_min_qty`]: card?.dataset.min,
            [`service_${i}_max_qty`]: card?.dataset.max
        };
        for (const [key, value] of Object.entries(values)) {
            if ((c[key] === undefined || String(c[key]).trim() === '') && value !== undefined && value !== '') c[key] = String(value);
        }
    }
    for (let i = 1; i <= 5; i++) {
        const node = document.querySelector(`[data-content="pricing_${i}_price"]`);
        const key = `pricing_${i}_price`;
        if ((c[key] === undefined || String(c[key]).trim() === '') && node?.textContent.trim()) c[key] = node.textContent.trim();
    }
    for (const [key, selector] of [
        ['package_offer_1_price', '[data-content="package_offer_1_price"]'],
        ['package_offer_2_price', '[data-content="package_offer_2_price"]']
    ]) {
        const node = document.querySelector(selector);
        if ((c[key] === undefined || String(c[key]).trim() === '') && node?.textContent.trim()) c[key] = node.textContent.trim();
    }
    Object.entries(PACKAGES).forEach(([packageId, pkg]) => pkg.items.forEach(item => {
        const key = `package_${packageId}_${item.id.replace(/-/g, '_')}_price`;
        if (c[key] === undefined || c[key] === null || String(c[key]).trim() === '') c[key] = String(item.price);
    }));
    applyPackagePrices(c);
    const wrap = document.getElementById('contentEditorWrap');
    if (!wrap) return;
    wrap.innerHTML = CONTENT_FIELDS.map(group => `
        <section class="content-group">
            <h4 class="content-group-title">${escapeHtml(group.section)}</h4>
            ${group.fields.map(f => {
                const val = c[f.key] ?? '';
                const label = escapeHtml(f.label);
                const key = escapeHtml(f.key);
                if (f.type === 'number') return `<label class="content-label">${label}<input type="number" min="0" step="${escapeHtml(f.step || '1')}" data-content-key="${key}" class="content-input" value="${escapeHtml(val)}" /></label>`;
                if (f.type === 'textarea') return `<label class="content-label">${label}<textarea data-content-key="${key}" class="content-input">${escapeHtml(val)}</textarea></label>`;
                if (f.type === 'image') return `<div class="content-label"><span>${label}</span><div class="content-image-row"><input type="text" data-content-key="${key}" class="content-input" value="${escapeHtml(val)}" placeholder="/uploads/content/..." /><input type="file" id="content-img-${key}" accept="image/png,image/jpeg,image/webp,image/gif" hidden onchange="uploadContentImage(event, '${key}')" /><button type="button" class="btn btn-outline" onclick="document.getElementById('content-img-${key}').click()" aria-label="Загрузить изображение"><i class="fas fa-camera"></i></button></div><img data-content-preview="${key}" src="${escapeHtml(val)}" alt="" ${val ? '' : 'hidden'} style="max-width:200px;max-height:140px;object-fit:contain;margin-top:8px;border-radius:8px;"></div>`;
                return `<label class="content-label">${label}<input type="text" data-content-key="${key}" class="content-input" value="${escapeHtml(val)}" /></label>`;
            }).join('')}
        </section>
    `).join('');
}
async function uploadContentImage(e, key) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpe?g|gif|webp)$/i.test(file.type) || file.size > 20 * 1024 * 1024) {
        showToast('Выберите PNG, JPG, WEBP или GIF до 20 МБ', 'error');
        e.target.value = '';
        return;
    }
    const fd = new FormData();
    fd.append('image', file);
    const input = document.querySelector(`#contentEditorWrap [data-content-key="${key}"]`);
    const preview = document.querySelector(`#contentEditorWrap [data-content-preview="${key}"]`);
    try {
        const { url } = await api('/api/admin/content/upload', { method: 'POST', body: fd });
        if (input) input.value = url;
        if (preview) { preview.src = url; preview.hidden = false; }
        showToast('✅ Картинка загружена. Нажмите «Сохранить всё»');
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    } finally {
        e.target.value = '';
    }
}
async function saveContent() {
    const inputs = document.querySelectorAll('#contentEditorWrap [data-content-key]');
    const updates = {};
    let invalidPriceInput = null;
    inputs.forEach(input => {
        const key = input.dataset.contentKey;
        const value = input.value.trim();
        updates[key] = value;
        if (/^service_\d+_unit_price$/.test(key) && value !== '') {
            const normalized = value.replace(',', '.');
            const price = Number(normalized);
            if (!/^\d+(?:\.\d{1,2})?$/.test(normalized) || !Number.isFinite(price) || price < 0 || price > 10000000) invalidPriceInput = input;
        }
        if (/^service_\d+_(?:min_qty|max_qty)$/.test(key) && value !== '') {
            const qty = Number(value);
            if (!/^\d+$/.test(value) || !Number.isSafeInteger(qty) || qty < 0 || qty > 100000) invalidPriceInput = input;
        }
    });
    for (let i = 1; i <= 6; i++) {
        const minInput = document.querySelector(`[data-content-key="service_${i}_min_qty"]`);
        const maxInput = document.querySelector(`[data-content-key="service_${i}_max_qty"]`);
        if (!minInput || !maxInput) continue;
        const min = Number(minInput.value), max = Number(maxInput.value);
        if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < min || max > 100000) {
            invalidPriceInput = maxInput;
            maxInput.setCustomValidity('Максимум должен быть целым числом и не меньше минимума');
            break;
        }
    }
    if (invalidPriceInput) {
        invalidPriceInput.focus();
        invalidPriceInput.setCustomValidity('Проверьте цену и диапазон количества: цена — до 10 000 000 ₽, количество — целые числа, максимум не меньше минимума');
        invalidPriceInput.reportValidity();
        invalidPriceInput.addEventListener('input', () => invalidPriceInput.setCustomValidity(''), { once: true });
        showToast('⚠️ Проверьте цены и диапазоны количества услуг', 'error');
        return;
    }
    const btn = document.getElementById('contentSaveBtn');
    if (!btn) return;
    btn.disabled = true;
    const oldLabel = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Сохраняем…';
    try {
        const result = await api('/api/admin/content', { method: 'POST', body: { updates } });
        state.content = { ...(state.content || {}), ...updates };
        applyContent(state.content);
        showToast(`✅ Контент сохранён (${result.count ?? Object.keys(updates).length} полей)`);
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldLabel;
    }
}

/* PACKAGE CONFIGURATOR */
const PACKAGES = {
    ds: { title: 'Пак DS', items: [
        { id: 'avatar',  name: 'Ава',                       price: 1200, min: 0, max: 5,  default: 1  },
        { id: 'banner',  name: 'Баннер (сезонный)',         price: 1500, min: 0, max: 12, default: 3  },
        { id: 'sticker', name: 'Стикер',                    price: 300,  min: 0, max: 30, default: 10 },
        { id: 'mascot',  name: 'Маскот',                    price: 4000, min: 0, max: 3,  default: 1  },
        { id: 'roles',   name: 'Настройка ролей и каналов', price: 2000, min: 0, max: 1,  default: 1  },
        { id: 'boost',   name: 'Буст',                      price: 250,  min: 0, max: 50, default: 18 },
    ]},
    streamer: { title: 'Пак стримера', items: [
        { id: 'model2d', name: '2D моделька', price: 6000, min: 0, max: 2,  default: 1 },
        { id: 'emoji',   name: 'Эмодзи',      price: 400,  min: 0, max: 20, default: 5 },
        { id: 'art',     name: 'Арт',         price: 1500, min: 0, max: 10, default: 3 },
        { id: 'overlay', name: 'Оверлей',     price: 2500, min: 0, max: 10, default: 4 },
    ]},
    // Возвращены только комплекты без прямого дубля самостоятельных услуг.
    brand: { title: 'Пак «Бренд»', items: [
        { id: 'brand-mascot',  name: 'Маскот',  price: 4000, min: 0, max: 1,  default: 1 },
        { id: 'brand-sticker', name: 'Стикер',  price: 300,  min: 0, max: 30, default: 10 },
        { id: 'brand-overlay', name: 'Оверлей', price: 3000, min: 0, max: 3,  default: 1 },
    ]},
    full: { title: 'Пак «Под ключ»', items: [
        { id: 'full-mascot',    name: 'Маскот',   price: 4000, min: 0, max: 1,  default: 1 },
        { id: 'full-sticker',   name: 'Стикер',   price: 300,  min: 0, max: 30, default: 10 },
        { id: 'full-overlay',   name: 'Оверлей',  price: 3000, min: 0, max: 3,  default: 1 },
        { id: 'full-banner',    name: 'Баннер',   price: 1500, min: 0, max: 5,  default: 2 },
        { id: 'full-animation', name: 'Анимация', price: 5000, min: 0, max: 2,  default: 1 },
    ]},
};

let currentPackageId = null;
let currentPackageConfig = {};

function openPackageConfigurator(packageId) {
    if (!state.user) return openAuth();
    const pkg = PACKAGES[packageId]; if (!pkg) return;
    currentPackageId = packageId; currentPackageConfig = {};
    pkg.items.forEach(item => { currentPackageConfig[item.id] = item.default; });
    document.getElementById('packageTitle').textContent = pkg.title;
    renderPackageConfigurator();
    document.getElementById('packageModal').classList.add('open');
    document.body.style.overflow = 'hidden';
}
function closePackageConfigurator() { document.getElementById('packageModal').classList.remove('open'); if (!isAnyModalOpen()) document.body.style.overflow = ''; }
function renderPackageConfigurator() {
    const pkg = PACKAGES[currentPackageId]; if (!pkg) return;
    document.getElementById('packageConfigurator').innerHTML = pkg.items.map(item => `
        <div class="package-item">
            <div class="package-item-info"><span class="package-item-name">${item.name}</span><span class="package-item-price">${formatMoney(item.price * 100)} / шт.</span></div>
            <div class="package-item-controls"><button type="button" onclick="changePackageItem('${item.id}', -1)">−</button><span class="package-item-count" id="count-${item.id}">${currentPackageConfig[item.id]}</span><button type="button" onclick="changePackageItem('${item.id}', 1)">+</button></div>
        </div>
    `).join('');
    updatePackageTotal();
}
function changePackageItem(itemId, delta) {
    const pkg = PACKAGES[currentPackageId]; const item = pkg.items.find(i => i.id === itemId); if (!item) return;
    let v = currentPackageConfig[itemId] + delta;
    if (v < item.min) v = item.min; if (v > item.max) v = item.max;
    currentPackageConfig[itemId] = v;
    document.getElementById(`count-${itemId}`).textContent = v;
    updatePackageTotal();
}
function updatePackageTotal() {
    const pkg = PACKAGES[currentPackageId]; if (!pkg) return;
    let total = 0;
    pkg.items.forEach(item => { total += item.price * (currentPackageConfig[item.id] || 0); });
    document.getElementById('packageTotalPrice').textContent = formatMoney(total * 100);
}
function orderCustomPackage() {
    const pkg = PACKAGES[currentPackageId]; if (!pkg) return;
    let total = 0; const details = [];
    pkg.items.forEach(item => {
        const count = currentPackageConfig[item.id] || 0;
        if (count > 0) {
            total += item.price * count;
            details.push(`${item.name}: ${count} шт. — ${formatMoney(item.price * count * 100)}`);
        }
    });
    if (!details.length) return showToast('⚠️ Добавьте хотя бы один элемент в пак', 'error');

    const titleInput = document.getElementById('projTitle');
    const description = document.getElementById('projDescription');
    const category = document.getElementById('projCategory');
    if (titleInput) titleInput.value = pkg.title;
    if (description) description.value = `Состав пакета «${pkg.title}»:\n${details.join('\n')}\n\nПредварительная стоимость: ${formatMoney(total * 100)}. Итоговую стоимость и сроки согласуем перед началом работы.`;
    if (category) category.value = 'Другое';

    closePackageConfigurator();
    showToast(`✅ ${pkg.title} добавлен в заявку — ${formatMoney(total * 100)}`);
    if (typeof openProjectCreator === 'function') openProjectCreator();
    else document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth' });
}

/* DASHBOARD */
function openDashboard() { if (!state.user) return openAuth(); document.getElementById('dashboardModal').classList.add('open'); document.body.style.overflow = 'hidden'; document.getElementById('userMenu').classList.add('hidden'); switchDashTab('wallet'); loadDashboardData(); }
function closeDashboard() { document.getElementById('dashboardModal').classList.remove('open'); if (!isAnyModalOpen()) document.body.style.overflow = ''; }
function switchDashTab(tab) {
    document.querySelectorAll('.dash-tab').forEach(t => {
        t.classList.toggle('active', t.dataset.dtab === tab);
    });

    const panels = {
        wallet: document.getElementById('dashWallet'),
        withdrawals: document.getElementById('dashWithdrawals'),
        history: document.getElementById('dashHistory'),
        role: document.getElementById('dashRolePanel')
    };
    Object.entries(panels).forEach(([name, panel]) => {
        if (panel) panel.classList.toggle('hidden', name !== tab);
    });

    const showWalletExtras = tab === 'wallet';
    ['pawUpgradeTabs', 'pawUpgradePanels'].forEach(id => {
        const element = document.getElementById(id);
        if (element) element.classList.toggle('hidden', !showWalletExtras);
    });
}
async function loadDashboardData() {
    updateUI();
    try {
        const isExecutor = state.user?.role === 'executor';
        const [txRes, wdRes] = await Promise.all([
            api('/api/wallet/transactions'),
            isExecutor ? api('/api/wallet/withdrawals') : Promise.resolve({ withdrawals: [] })
        ]);
        state.transactions = txRes.transactions;
        state.userWithdrawals = Array.isArray(wdRes.withdrawals) ? wdRes.withdrawals : [];
        renderTransactions();
        renderWalletStats();
        if (isExecutor) renderUserWithdrawals();
    }
    catch (err) { showToast('❌ ' + err.message, 'error'); }
}
function renderWalletStats() { const totalIn = state.transactions.filter(t => t.type === 'in').reduce((s, t) => s + t.amount, 0); const totalOut = state.transactions.filter(t => t.type === 'out').reduce((s, t) => s + t.amount, 0); const userId = Number(state.user?.id); const userProjects = userId ? state.projects.filter(p => Number(p.client_id ?? p.clientId ?? p.client?.id) === userId || Number(p.executor_id ?? p.executorId ?? p.executor?.id) === userId) : []; document.getElementById('wsIn').textContent = formatMoney(totalIn); document.getElementById('wsOut').textContent = formatMoney(totalOut); document.getElementById('wsProjects').textContent = userProjects.length; }
function renderTransactions() {
    const list = document.getElementById('txList'); if (!list) return;
    if (!state.transactions.length) { list.innerHTML = '<div class="tx-empty">Пока нет операций</div>'; return; }
    list.innerHTML = state.transactions.map(tx => { const dateStr = formatDateTime(tx.date); const sign = tx.type === 'in' ? '+' : '−'; const icon = tx.type === 'in' ? 'fa-arrow-down' : 'fa-arrow-up'; return `<div class="tx-row"><div class="tx-icon ${tx.type}"><i class="fas ${icon}"></i></div><div class="tx-info"><div class="tx-title">${escapeHtml(tx.title)}</div><div class="tx-date">${dateStr}</div></div><div class="tx-amount ${tx.type}">${sign} ${formatMoney(tx.amount)}</div></div>`; }).join('');
}
function renderUserWithdrawals() {
    const list = document.getElementById('userWithdrawalsList'); if (!list) return;
    if (!state.userWithdrawals.length) { list.innerHTML = '<div class="tx-empty">Пока нет заявок</div>'; return; }
    list.innerHTML = state.userWithdrawals.map(w => {
        const cls = WD_STATUS_CLASS[w.status] || 'status-review';
        const commentText = w.adminComment || w.comment;
        const comment = commentText ? `<div class="wd-comment">💬 ${escapeHtml(commentText)}</div>` : '';
        const card = w.cardNumber ? `<div class="wd-date">💳 ${escapeHtml(w.cardNumber)}</div>` : '';
        const bank = w.bankName ? `<div class="wd-date">🏦 Банк: ${escapeHtml(w.bankName)}</div>` : '';
        return `<div class="withdrawal-card"><div class="wd-head"><div class="wd-amount">${formatMoney(w.amount)}</div><span class="project-status ${cls}">${WD_STATUS[w.status]}</span></div>${card}${bank}<div class="wd-date">Создано: ${formatDateTime(w.createdAt)}</div>${w.reviewedAt ? `<div class="wd-date">Рассмотрено: ${formatDateTime(w.reviewedAt)}</div>` : ''}${comment}</div>`;
    }).join('');
}
async function requestRole(role) {
    if (!state.user) return openAuth();
    try { const { user } = await api('/api/role/request', { method: 'POST', body: { role } }); state.user = user; updateUI(); showToast(`✅ Заявка отправлена`); }
    catch (err) { showToast('❌ ' + err.message, 'error'); }
}

/* MONEY */
function openDeposit() {
    state.moneyMode = 'deposit';
    document.getElementById('moneyTitle').textContent = 'Пополнение баланса';
    document.getElementById('moneySub').textContent = 'Выберите сумму или введите свою';
    document.getElementById('moneyNote').innerHTML = 'Комиссия <strong>0%</strong>. Оплата через ЮKassa.';
    document.getElementById('moneySubmit').textContent = 'Перейти к оплате';
    document.getElementById('moneyAmount').value = '';
    document.getElementById('moneyCardBlock').classList.add('hidden');
    document.getElementById('moneyBank').value = '';
    document.getElementById('moneyDetailsConfirmed').checked = false;
    document.getElementById('moneyAmount').min = 1;
    document.getElementById('moneyModal').classList.add('open');
    document.body.style.overflow = 'hidden';
}
function openWithdraw() {
    if (!state.user) return openAuth();
    if (state.user.role !== 'executor') return showToast('Вывод средств доступен только исполнителям заказов', 'error');
    state.moneyMode = 'withdraw';
    document.getElementById('moneyTitle').textContent = 'Заявка на вывод';
    document.getElementById('moneySub').textContent = 'Админ подтвердит вручную';
    document.getElementById('moneyNote').innerHTML = 'Комиссия <strong>0%</strong>. Минимум <strong>1 ₽</strong>.';
    document.getElementById('moneySubmit').textContent = 'Отправить заявку';
    document.getElementById('moneyAmount').value = '';
    document.getElementById('moneyCard').value = '';
    document.getElementById('moneyBank').value = '';
    document.getElementById('moneyDetailsConfirmed').checked = false;
    document.getElementById('moneyCardBlock').classList.remove('hidden');
    document.getElementById('moneyAmount').min = 1;
    document.getElementById('moneyModal').classList.add('open');
    document.body.style.overflow = 'hidden';
}
function closeMoney() { document.getElementById('moneyModal').classList.remove('open'); if (!isAnyModalOpen()) document.body.style.overflow = ''; }
function setMoney(n) { document.getElementById('moneyAmount').value = n; }
async function submitMoney() {
    if (!state.user) return openAuth();
    const amount = Number(document.getElementById('moneyAmount').value);
    if (!amount || isNaN(amount) || amount <= 0) return showToast('⚠️ Введите сумму', 'error');
    if (amount < 1) return showToast('⚠️ Минимум 1 ₽', 'error');

    const btn = document.getElementById('moneySubmit'); btn.disabled = true; const oldText = btn.textContent;
    try {
        if (state.moneyMode === 'withdraw') {
            const cardNumber = document.getElementById('moneyCard').value.replace(/[\s-]/g, '');
            const bankName = document.getElementById('moneyBank').value.trim();
            const detailsConfirmed = document.getElementById('moneyDetailsConfirmed').checked;
            if (!/^\d{16,19}$/.test(cardNumber)) { showToast('⚠️ Введите номер карты из 16–19 цифр', 'error'); btn.disabled = false; return; }
            if (bankName.length < 2 || bankName.length > 80) { showToast('⚠️ Укажите название банка', 'error'); btn.disabled = false; return; }
            if (!detailsConfirmed) { showToast('⚠️ Подтвердите правильность указанных данных', 'error'); btn.disabled = false; return; }
            btn.textContent = 'Отправляем заявку…';
            const { user } = await api('/api/wallet/withdraw', { method: 'POST', body: { amount, cardNumber, bankName, detailsConfirmed } });
            state.user = user; updateUI(); closeMoney(); await loadDashboardData();
            showToast(`⏳ Заявка на вывод отправлена`);
        } else {
            btn.textContent = 'Создаём платёж...';
            const { confirmationUrl } = await api('/api/payments/create', { method: 'POST', body: { amount } });
            closeMoney();
            showToast('🔄 Перенаправляем на ЮKassa...');
            setTimeout(() => { window.location.href = confirmationUrl; }, 800);
        }
    } catch (err) { showToast('❌ ' + err.message, 'error'); }
    finally { btn.disabled = false; btn.textContent = oldText; }
}

/* PROFILE */
function openProfileEditor() {
    if (!state.user) return openAuth();
    const u = state.user;
    document.getElementById('profileName').value = u.name;
    document.getElementById('profileBio').value = u.bio || '';
    document.getElementById('profileCurrentPass').value = '';
    document.getElementById('profileNewPass').value = '';
    const preview = document.getElementById('avatarPreview');
    if (u.avatar) preview.innerHTML = `<img src="${escapeHtml(u.avatar)}" alt="">`; else preview.textContent = u.name.charAt(0).toUpperCase();
    document.getElementById('profileModal').classList.add('open');
    document.body.style.overflow = 'hidden';
    document.getElementById('userMenu').classList.add('hidden');
}
function closeProfileEditor() { document.getElementById('profileModal').classList.remove('open'); if (!isAnyModalOpen()) document.body.style.overflow = ''; }
async function handleProfileUpdate(e) {
    e.preventDefault();
    const name = document.getElementById('profileName').value.trim();
    const bio = document.getElementById('profileBio').value.trim();
    const currentPassword = document.getElementById('profileCurrentPass').value;
    const newPassword = document.getElementById('profileNewPass').value;
    const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
    try { const { user } = await api('/api/profile/update', { method: 'POST', body: { name, bio, currentPassword, newPassword } }); state.user = user; updateUI(); closeProfileEditor(); showToast('✅ Профиль обновлён'); }
    catch (err) { showToast('❌ ' + err.message, 'error'); }
    finally { btn.disabled = false; }
}
async function uploadAvatar(e) {
    const file = e.target.files?.[0]; if (!file) return;
    if (file.size > 20 * 1024 * 1024) return showToast('❌ Максимум 20 МБ', 'error');
    const fd = new FormData(); fd.append('avatar', file);
    try { const { user } = await api('/api/profile/avatar', { method: 'POST', body: fd }); state.user = user; updateUI(); document.getElementById('avatarPreview').innerHTML = `<img src="${escapeHtml(user.avatar)}" alt="">`; showToast('✅ Аватар обновлён'); }
    catch (err) { showToast('❌ ' + err.message, 'error'); }
    e.target.value = '';
}

/* PROJECTS */
function normalizeProject(p) {
    if (!p || typeof p !== 'object') return p;
    const client = p.client && typeof p.client === 'object' ? p.client : {};
    const executor = p.executor && typeof p.executor === 'object' ? p.executor : {};
    const clientId = p.clientId ?? p.client_id ?? client.id ?? 0;
    const executorId = p.executorId ?? p.executor_id ?? executor.id ?? null;
    return {
        ...p, clientId, executorId,
        client: { id: client.id ?? clientId, name: client.name || p.client_name || 'Пользователь', avatar: client.avatar ?? p.client_avatar ?? null },
        executor: executorId ? { id: executor.id ?? executorId, name: executor.name || p.executor_name || 'Исполнитель', avatar: executor.avatar ?? p.executor_avatar ?? null } : null,
    };
}
async function loadProjects() {
    const list = document.getElementById('projectsList'); if (!list) return;
    if (!state.user) { list.innerHTML = `<div class="empty-state"><i class="fas fa-folder-open"></i><p>Войдите, чтобы увидеть заказы</p></div>`; return; }
    try {
        const data = await api('/api/projects');
        state.projects = (Array.isArray(data?.projects) ? data.projects : []).map(normalizeProject);
        renderProjects();
    } catch (err) {
        list.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><p>${escapeHtml(err.message)}</p></div>`;
    }
}
function renderProjects() {
    const list = document.getElementById('projectsList'); if (!list) return;
    let items = state.projects;
    if (state.projectFilter !== 'all') items = items.filter(p => p.status === state.projectFilter);
    if (!items.length) { list.innerHTML = `<div class="empty-state"><i class="fas fa-folder-open"></i><p>${state.projects.length ? 'Пусто' : 'Нет заказов'}</p></div>`; return; }
    list.innerHTML = items.map(p => {
        const userId = Number(state.user?.id);
        const clientId = Number(p.clientId ?? p.client_id);
        const executorId = Number(p.executor?.id ?? p.executorId ?? p.executor_id);
        const isClient = state.user?.role === 'client';
        const isExecutor = state.user?.role === 'executor';
        const isPrivileged = state.user?.role === 'admin' || state.user?.role === 'manager';
        const canTake = isExecutor && p.status === 'open' && !p.executor;
        const canOpen = isPrivileged || (isClient && clientId === userId) || (isExecutor && (p.status === 'open' || executorId === userId));
        // Старые/неполные записи могут не содержать объект client — карточка всё равно должна отображаться.
        const client = p.client && typeof p.client === 'object' ? p.client : {};
        const clientName = typeof (client.name || p.client_name) === 'string' && (client.name || p.client_name).trim()
            ? (client.name || p.client_name).trim() : 'Пользователь';
        const clientAvatarUrl = client.avatar ?? p.client_avatar ?? null;
        const clientAvatar = clientAvatarUrl ? `<img src="${escapeHtml(clientAvatarUrl)}" alt="">` : escapeHtml(clientName.charAt(0).toUpperCase() || 'П');
        return `<div class="project-card" onclick="${canOpen ? `openProjectDetail(${p.id})` : `showToast('Возьмите в работу')`}"><div class="project-head"><div><div class="project-title">${escapeHtml(p.title || 'Без названия')}</div><div class="project-client"><span class="project-client-avatar">${clientAvatar}</span>${escapeHtml(clientName)}</div></div><span class="project-status status-${p.status}">${STATUS_LABELS[p.status] || p.status || 'Неизвестен'}</span></div><div class="project-desc">${escapeHtml(p.description || '')}</div><div class="project-meta"><span class="project-category">${escapeHtml(p.category || 'Без категории')}</span><span class="project-budget">${p.budget > 0 ? formatMoney(p.budget) : '—'}</span></div>${p.executor ? `<div class="project-executor" style="margin-top:8px">Исполнитель: <b>${escapeHtml(p.executor.name || 'Исполнитель')}</b></div>` : ''}${canTake ? `<div class="project-actions"><button class="project-act-btn primary" onclick="event.stopPropagation(); acceptProject(${p.id})"><i class="fas fa-hand-paper"></i> Взять</button></div>` : ''}</div>`;
    }).join('');
}
function filterProjects(status) { state.projectFilter = status; document.querySelectorAll('#projectFilters .filter').forEach(b => b.classList.toggle('active', b.dataset.status === status)); renderProjects(); }
function openProjectCreator() { if (!state.user) return openAuth(); if (state.user.role === 'executor') return showToast('⚠️ Исполнители не создают заказы', 'error'); document.getElementById('projectModal').classList.add('open'); document.body.style.overflow = 'hidden'; }
function closeProjectCreator() { document.getElementById('projectModal').classList.remove('open'); if (!isAnyModalOpen()) document.body.style.overflow = ''; }
function updateProjectContactDetail() {
    const method = document.getElementById('projContactMethod')?.value || 'Сайт';
    const wrap = document.getElementById('projContactDetailWrap');
    const input = document.getElementById('projContactDetail');
    const needsExternalContact = method !== 'Сайт';
    wrap?.classList.toggle('hidden', !needsExternalContact);
    if (input) { input.required = needsExternalContact; if (!needsExternalContact) input.value = ''; }
}
async function handleProjectCreate(e) {
    e.preventDefault();
    const title = document.getElementById('projTitle').value.trim();
    const description = document.getElementById('projDescription').value.trim();
    const category = document.getElementById('projCategory').value;
    const budget = Number(document.getElementById('projBudget')?.value || 0);
    const promoCode = document.getElementById('projPromoCode')?.value.trim().toUpperCase() || '';
    const contactMethod = document.getElementById('projContactMethod')?.value || 'Сайт';
    const contactDetail = document.getElementById('projContactDetail')?.value.trim() || '';
    const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
    try { const result = await api('/api/projects', { method: 'POST', body: { title, description, category, budget, promoCode, contactMethod, contactDetail } }); closeProjectCreator(); e.target.reset(); updateProjectContactDetail(); await loadProjects(); showToast('✅ Заказ создан'); }
    catch (err) { showToast('❌ ' + err.message, 'error'); }
    finally { btn.disabled = false; }
}
async function acceptProject(id) { try { await api(`/api/projects/${id}/accept`, { method: 'POST' }); await loadProjects(); showToast('✅ Взято в работу'); } catch (err) { showToast('❌ ' + err.message, 'error'); } }
async function openProjectDetail(id) {
    try {
        const { project } = await api(`/api/projects/${id}`);
        const normalized = normalizeProject(project);
        state.currentProject = normalized;
        renderProjectDetail(normalized);
        document.getElementById('projectDetailModal').classList.add('open');
        document.body.style.overflow = 'hidden';
        loadProjectDeliveries(normalized.id);
    } catch (err) { showToast('❌ ' + err.message, 'error'); }
}
function closeProjectDetail() { document.getElementById('projectDetailModal').classList.remove('open'); if (!isAnyModalOpen()) document.body.style.overflow = ''; }

async function loadProjectDeliveries(projectId) {
    const host = document.getElementById('projectDeliveries');
    if (!host) return;
    host.innerHTML = '<div class="empty-state small">Загрузка файлов…</div>';
    try {
        const data = await api('/api/projects/' + projectId + '/deliveries');
        const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
        const p = state.currentProject || {};
        const isClient = Number(p.clientId ?? p.client_id) === Number(state.user?.id);
        const isExecutor = Number(p.executorId ?? p.executor_id) === Number(state.user?.id);
        const canUpload = isExecutor && ['in_progress','review'].includes(p.status);
        const latest = deliveries[0];
        const versions = deliveries.length ? deliveries.map(d => `
            <section class="pd-delivery-version" style="border:1px solid var(--border);border-radius:12px;padding:12px;margin:10px 0">
                <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><strong>Версия ${d.version}</strong><small>${escapeHtml(d.uploaderName)} · ${formatDateTime(d.createdAt)}</small></div>
                ${d.note ? '<p class="form-hint">' + escapeHtml(d.note) + '</p>' : ''}
                <div style="display:grid;gap:8px;margin-top:10px">${d.files.map(f => `
                    <button type="button" class="project-act-btn" style="text-align:left" onclick="downloadDeliveryFile(${projectId},${f.id},'${escapeHtml(f.name).replace(/'/g,"&#39;")}')">
                        <i class="fas fa-download"></i> ${escapeHtml(f.name)} <small>(${formatDeliverySize(f.size)})</small>
                    </button>`).join('')}</div>
            </section>`).join('') : '<p class="form-hint">Исполнитель ещё не передавал файлы.</p>';
        const reviewActions = isClient && p.status === 'review' && latest ? `
            <div class="pd-actions" style="margin-top:12px;flex-wrap:wrap">
                <button class="btn" onclick="acceptProjectDelivery(${projectId})"><i class="fas fa-check"></i> Принять работу</button>
                <button class="btn btn-outline" onclick="requestProjectRevision(${projectId})"><i class="fas fa-rotate"></i> Запросить исправления</button>
            </div>` : '';
        const uploadForm = canUpload ? `
            <form onsubmit="uploadProjectDelivery(event,${projectId})" style="margin-top:14px">
                <label>Файлы готовой работы *</label>
                <input type="file" name="files" id="deliveryFiles" multiple required accept="image/*,.zip,.7z,.rar,.pdf,.psd,.txt,.clip,.kra,.blend,.mp4,.mov,.webm">
                <small class="form-hint">До 10 файлов за раз, максимум 50 МБ на файл. Можно отправлять новые версии после исправлений.</small>
                <label style="display:block;margin-top:10px">Комментарий к сдаче</label>
                <textarea name="note" id="deliveryNote" maxlength="2000" placeholder="Что готово, какие файлы приложены…" style="min-height:70px"></textarea>
                <button class="btn" type="submit" style="margin-top:10px"><i class="fas fa-cloud-upload-alt"></i> Передать заказчику</button>
            </form>` : '';
        host.innerHTML = '<div class="section-divider"><span>Передача готовой работы</span></div>' +
            '<p class="form-hint">Файлы доступны только заказчику, назначенному исполнителю и администрации. Предыдущие версии сохраняются.</p>' +
            versions + reviewActions + uploadForm;
    } catch (e) {
        host.innerHTML = '<p class="form-hint">Не удалось загрузить материалы: ' + escapeHtml(e.message) + '</p>';
    }
}
function formatDeliverySize(bytes) {
    const n = Number(bytes)||0;
    return n >= 1048576 ? (n/1048576).toFixed(1)+' МБ' : Math.max(1,Math.round(n/1024))+' КБ';
}
async function downloadDeliveryFile(projectId,fileId,name) {
    try {
        const token=getToken();
        const response=await fetch(API+'/api/projects/'+projectId+'/deliveries/files/'+fileId,{headers:token?{Authorization:'Bearer '+token}:{}});
        if(!response.ok){let data={};try{data=await response.json();}catch{}throw new Error(data.error||'Не удалось скачать файл');}
        const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');
        a.href=url;a.download=name||'delivery-file';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
    } catch(e){showToast('❌ '+e.message,'error');}
}
async function uploadProjectDelivery(event,id) {
    event.preventDefault();
    const form=event.currentTarget,files=form.querySelector('input[type=file]')?.files;
    if(!files?.length)return showToast('Выберите файлы','error');
    if(files.length>10)return showToast('Можно загрузить не больше 10 файлов за раз','error');
    for(const f of files)if(f.size>50*1024*1024)return showToast('Файл '+f.name+' превышает 50 МБ','error');
    const data=new FormData();for(const f of files)data.append('files',f);data.append('note',form.querySelector('textarea')?.value||'');
    const btn=form.querySelector('button[type=submit]');btn.disabled=true;
    try{await api('/api/projects/'+id+'/deliveries',{method:'POST',body:data});await openProjectDetail(id);showToast('Работа передана заказчику');}
    catch(e){showToast('❌ '+e.message,'error');}finally{btn.disabled=false;}
}
async function acceptProjectDelivery(id) {
    if(!confirm('Подтвердить, что работа получена и вас устраивает?'))return;
    try{await api('/api/projects/'+id+'/deliveries/accept',{method:'POST',body:{}});await openProjectDetail(id);await loadProjects();showToast('Работа принята, заказ завершён');}
    catch(e){showToast('❌ '+e.message,'error');}
}
async function requestProjectRevision(id) {
    const note=prompt('Опишите, какие исправления необходимо внести:');if(!note||!note.trim())return;
    try{await api('/api/projects/'+id+'/deliveries/revision',{method:'POST',body:{note:note.trim()}});await openProjectDetail(id);await loadProjects();showToast('Запрос на исправления отправлен исполнителю');}
    catch(e){showToast('❌ '+e.message,'error');}
}

function renderProjectDetail(p) {
    const wrap = document.getElementById('projectDetailContent');
    if (!p || typeof p !== 'object' || !wrap) return;
    p = normalizeProject(p);
    const client = p.client && typeof p.client === 'object' ? p.client : {};
    const clientName = client.name || p.client_name || 'Пользователь';
    const isClient = Number(p.clientId ?? p.client_id) === Number(state.user?.id);
    const isExecutor = Number(p.executor?.id ?? p.executor_id) === Number(state.user?.id);
    const isAdmin = state.user?.role === 'admin' || state.user?.role === 'manager' || Number(state.user?.is_root) === 1;
    const canDeleteProject = state.user?.role === 'admin' || Number(state.user?.is_root) === 1;
    // Администратор управляет рабочими статусами из карточки.
    // Проверка прав и допустимых переходов дополнительно выполняется сервером.
    const adminStatusActions = isAdmin && p.status !== 'cancelled'
        ? [
            p.status !== 'open' ? `<button class="btn btn-outline" onclick="changeStatus(${p.id}, 'open')">Вернуть в открытые</button>` : '',
            p.status !== 'in_progress' ? `<button class="btn btn-outline" onclick="changeStatus(${p.id}, 'in_progress')">Перевести в работу</button>` : '',
            `<button class="btn btn-outline" onclick="changeStatus(${p.id}, 'cancelled')">Отменить заказ</button>`
          ].filter(Boolean).join('')
        : '';
    wrap.innerHTML = `
        <div class="pd-title">${escapeHtml(p.title)}</div>
        <div style="margin-bottom:12px"><span class="project-status status-${p.status}">${STATUS_LABELS[p.status]}</span></div>
        <div class="pd-row"><span class="pd-label">Заказчик</span><span class="pd-value">${escapeHtml(clientName)}</span></div>
        <div class="pd-row"><span class="pd-label">Категория</span><span class="pd-value">${escapeHtml(p.category)}</span></div>
        <div class="pd-row"><span class="pd-label">Бюджет</span><span class="pd-value">${p.budget > 0 ? formatMoney(p.budget) : '—'}</span></div>
        ${Number(p.discount_percent)>0?`<div class="pd-row"><span class="pd-label">Промокод</span><span class="pd-value">${escapeHtml(p.promo_code)} · скидка ${Number(p.discount_percent)}%</span></div><div class="pd-row"><span class="pd-label">До скидки</span><span class="pd-value">${formatMoney(p.base_budget||p.budget)}</span></div>`:''}
        ${p.payment_status==='paid'?'<div class="pd-row"><span class="pd-label">Оплата</span><span class="pd-value">Оплачен</span></div>':p.payment_status==='refund_required'?'<div class="pd-row"><span class="pd-label">Оплата</span><span class="pd-value">Требуется возврат</span></div>':p.payment_status==='pending'?'<div class="pd-row"><span class="pd-label">Оплата</span><span class="pd-value">Ожидает подтверждения ЮKassa</span></div>':''}
        ${p.executor ? `<div class="pd-row"><span class="pd-label">Исполнитель</span><span class="pd-value">${escapeHtml(p.executor.name)}</span></div>` : ''}
        ${p.contactMethod && p.contactMethod !== 'Сайт' ? `<div class="pd-row"><span class="pd-label">Способ связи</span><span class="pd-value">${escapeHtml(p.contactMethod)}${p.contactDetail ? ': ' + escapeHtml(p.contactDetail) : ''}</span></div>` : `<div class="pd-row"><span class="pd-label">Связь</span><span class="pd-value">Через мессенджер сайта</span></div>`}
        <div class="pd-desc">${escapeHtml(p.description)}</div>
        <div id="projectDeliveries"></div>
        ${adminStatusActions ? `<div class="pd-status-controls"><div class="pd-status-controls-title">Управление статусом</div>${adminStatusActions}<p class="form-hint">Передача на проверку и завершение доступны через систему передачи готовой работы. Отменённый заказ нельзя открыть повторно.</p></div>` : ''}
        ${canDeleteProject ? `<div class="pd-status-controls pd-danger-zone"><div class="pd-status-controls-title">Опасная зона</div><button class="btn btn-outline danger" onclick="deleteProject(${p.id})"><i class="fas fa-trash"></i> Удалить заказ навсегда</button><p class="form-hint">Удаление необратимо. Заказы с подтверждённой оплатой или возвратом удалить нельзя.</p></div>` : ''}
        <div class="pd-actions">${!isExecutor && Number(p.clientId ?? p.client_id) === Number(state.user?.id) && Number(p.executor?.id ?? p.executor_id) > 0 && (p.contactMethod || p.contact_method || "Сайт") === "Сайт" && p.status !== "cancelled" ? `<button class="btn btn-outline" onclick="openChatWith(${Number(p.executor?.id ?? p.executor_id)}, ${Number(p.id)})"><i class="fas fa-comments"></i> Написать исполнителю</button>` : ""}${isExecutor && Number(p.executor?.id ?? p.executor_id) === Number(state.user?.id) && (p.contactMethod || 'Сайт') === 'Сайт' && p.status !== 'cancelled' ? `<button class="btn btn-outline" onclick="openChatWith(${p.clientId ?? p.client_id}, ${p.id})"><i class="fas fa-comments"></i> Написать заказчику</button>` : ''}
        ${isClient && p.executor && p.status !== 'cancelled' && (p.contactMethod || 'Сайт') === 'Сайт' ? `<span class="pd-contact-note">Исполнитель сможет написать вам здесь. Ответить можно в мессенджере сайта.</span>` : ''}${isClient&&Number(p.budget)>0&&p.payment_status!=='paid'&&p.payment_status!=='pending'&&p.payment_status!=='refund_required'&&p.payment_status!=='refunded'?`<button class="btn" onclick="payProject(${p.id})"><i class="fas fa-credit-card"></i> Оплатить заказ</button>`:''}${isAdmin&&p.payment_status==='refund_required'?`<button class="btn btn-outline" onclick="adminRefundProject(${p.id})">Зафиксировать возврат</button>`:''}</div>

    `;
}
function showProjectDeleteConfirmation(title) {
    return new Promise(resolve => {
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay open';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(5,8,24,.78);backdrop-filter:blur(8px)';
        const dialog = document.createElement('div');
        dialog.setAttribute('role', 'alertdialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-labelledby', 'projectDeleteTitle');
        dialog.style.cssText = 'width:min(440px,100%);padding:24px;border:1px solid rgba(255,90,150,.55);border-radius:18px;background:var(--card-bg,#171b3b);box-shadow:0 24px 80px rgba(0,0,0,.45);color:var(--text,#fff)';
        const heading = document.createElement('h3');
        heading.id = 'projectDeleteTitle';
        heading.textContent = 'Удалить заказ?';
        heading.style.cssText = 'margin:0 0 12px;font-size:1.2rem';
        const message = document.createElement('p');
        message.textContent = '«' + title + '» будет удалён вместе с перепиской и файлами сдачи. Это действие нельзя отменить.';
        message.style.cssText = 'margin:0 0 22px;line-height:1.55;color:var(--text-secondary,#c4c8df)';
        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap';
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'btn btn-outline';
        cancel.textContent = 'Отмена';
        const confirmButton = document.createElement('button');
        confirmButton.type = 'button';
        confirmButton.className = 'btn danger';
        confirmButton.textContent = 'Удалить навсегда';
        actions.append(cancel, confirmButton);
        dialog.append(heading, message, actions);
        overlay.append(dialog);
        document.body.append(overlay);
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        let settled = false;
        const finish = value => {
            if (settled) return;
            settled = true;
            document.removeEventListener('keydown', onKeyDown);
            overlay.remove();
            document.body.style.overflow = previousOverflow;
            resolve(value);
        };
        const onKeyDown = event => {
            if (event.key === 'Escape') finish(false);
        };
        cancel.addEventListener('click', () => finish(false));
        confirmButton.addEventListener('click', () => finish(true));
        overlay.addEventListener('click', event => {
            if (event.target === overlay) finish(false);
        });
        document.addEventListener('keydown', onKeyDown);
        confirmButton.focus();
    });
}

async function deleteProject(id) {
    const numericId = Number(id);
    if (!Number.isSafeInteger(numericId) || numericId <= 0) {
        return showToast('❌ Некорректный номер заказа', 'error');
    }
    const project = state.currentProject;
    const title = project && Number(project.id) === numericId ? (project.title || 'этот заказ') : 'этот заказ';
    const approved = await showProjectDeleteConfirmation(title);
    if (!approved) return;
    try {
        await api('/api/admin/projects/' + numericId, { method: 'DELETE' });
        state.projects = state.projects.filter(item => Number(item.id) !== numericId);
        state.currentProject = null;
        closeProjectDetail();
        renderProjects();
        showToast('Заказ удалён');
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    }
}
async function adminRefundProject(id){const reference=prompt('Подтверждение фактического возврата клиенту (номер операции):');if(!reference)return;const comment=prompt('Комментарий:','')||'';try{await api('/api/admin/projects/'+id+'/refund',{method:'POST',body:{reference,comment}});await openProjectDetail(id);showToast('Возврат зафиксирован');}catch(e){showToast('❌ '+e.message,'error');}}
async function payProject(id){try{const result=await api('/api/projects/'+id+'/pay',{method:'POST',body:{}});if(result.confirmationUrl)location.href=result.confirmationUrl;else showToast('Не удалось получить ссылку на оплату','error');}catch(e){showToast('❌ '+e.message,'error');}}
async function changeStatus(id, status) {
    if (status === 'cancelled' && !confirm('Отменить заказ? Это действие нельзя отменить через карточку заказа.')) return;
    try {
        await api(`/api/projects/${id}/status`, { method: 'POST', body: { status } });
        await loadProjects();
        await openProjectDetail(id);
        showToast('✅ Статус заказа обновлён');
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    }
}

/* PORTFOLIO */
async function loadAllPortfolio() {
    const wrap = document.getElementById('portfolioGallery');
    if (!wrap) return;

    try {
        const data = await api('/api/portfolio/all');
        state.allPortfolio = Array.isArray(data?.items)
            ? data.items.filter(item => item && typeof item === 'object')
            : [];
        renderAllPortfolio();
    } catch (err) {
        console.error('Не удалось загрузить портфолио:', err);
        state.allPortfolio = [];
        wrap.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-image"></i>
                <p>Работы появятся здесь</p>
            </div>`;
    }
}

async function openPublicProfile(userId) {
    const id = Number(userId);
    if (!Number.isSafeInteger(id) || id <= 0) return;
    const modal = document.getElementById('publicProfileModal');
    const content = document.getElementById('publicProfileContent');
    if (!modal || !content) return;
    content.innerHTML = '<div class="empty-state small"><i class="fas fa-spinner fa-spin"></i><p>Загрузка профиля…</p></div>';
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
    try {
        const data = await api('/api/users/' + id + '/public');
        const user = data?.user;
        const items = Array.isArray(data?.items) ? data.items : [];
        if (!user) throw new Error('Пользователь не найден');
        const name = String(user.name || 'Пользователь');
        const avatar = String(user.avatar || '').trim();
        const bio = String(user.bio || '').trim();
        const avatarHtml = avatar
            ? '<img src="' + escapeHtml(avatar) + '" alt="" style="width:84px;height:84px;object-fit:cover;border-radius:50%">'
            : '<div class="avatar-preview" style="width:84px;height:84px;font-size:2rem">' + escapeHtml(name.charAt(0).toUpperCase()) + '</div>';
        const worksHtml = items.length
            ? '<div class="public-profile-works">' + items.map(item => {
                const title = escapeHtml(item.title || 'Без названия');
                const image = String(item.filename || '');
                return '<article class="my-portfolio-item" style="position:relative">' +
                    (image ? '<img src="' + escapeHtml(image) + '" alt="' + title + '" loading="lazy">' : '<div class="portfolio-image-placeholder">Изображение недоступно</div>') +
                    '<div style="padding:8px"><strong>' + title + '</strong>' +
                    (item.description ? '<p>' + escapeHtml(item.description) + '</p>' : '') +
                    '<small>' + escapeHtml(item.category || 'Другое') + '</small></div></article>';
            }).join('') + '</div>'
            : '<div class="empty-state small"><i class="fas fa-image"></i><p>У этого автора пока нет опубликованных работ</p></div>';
        content.innerHTML = '<div class="auth-head" style="display:flex;align-items:center;gap:16px;text-align:left">' +
            avatarHtml + '<div><h3 style="margin:0">' + escapeHtml(name) + '</h3>' +
            '<p style="margin:6px 0 0;color:var(--text-mute)">' + (bio ? escapeHtml(bio) : 'Публичный профиль автора') + '</p></div></div>' +
            '<h4 style="margin:22px 0 12px">Работы автора</h4>' + worksHtml;
    } catch (err) {
        content.innerHTML = '<div class="empty-state small"><i class="fas fa-user-slash"></i><p>' +
            escapeHtml(err.message || 'Не удалось загрузить профиль') + '</p></div>';
    }
}
function closePublicProfile() {
    const modal = document.getElementById('publicProfileModal');
    if (modal) modal.classList.remove('open');
    if (!isAnyModalOpen()) document.body.style.overflow = '';
}

function renderAllPortfolio() {
    const wrap = document.getElementById('portfolioGallery');
    if (!wrap) return;

    const allItems = Array.isArray(state.allPortfolio) ? state.allPortfolio : [];
    let items = allItems.filter(it => it && typeof it === 'object');

    if (state.portfolioFilter !== 'all') {
        items = items.filter(it => it.category === state.portfolioFilter);
    }

    if (!items.length) {
        wrap.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-image"></i>
                <p>Работы появятся здесь</p>
            </div>`;
        return;
    }

    wrap.innerHTML = items.map((it, i) => {
        const title = String(it.title || 'Без названия');
        const category = String(it.category || 'Другое');
        const authorName = String(it.authorName || 'Аноним');
        const avatar = String(it.authorAvatar || '').trim();
        const filename = String(it.filename || '').trim();
        const initial = escapeHtml(authorName.charAt(0).toUpperCase());

        const avatarHtml = avatar
            ? `<img src="${escapeHtml(avatar)}" alt="" loading="lazy"
                   onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden')">
               <span class="portfolio-author-initial hidden">${initial}</span>`
            : `<span class="portfolio-author-initial">${initial}</span>`;

        const imageHtml = filename
            ? `<img src="${escapeHtml(filename)}" alt="${escapeHtml(title)}"
                    loading="lazy"
                    onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
               <div class="portfolio-image-placeholder" style="display:none">
                   <i class="fas fa-image"></i><span>Изображение недоступно</span>
               </div>`
            : `<div class="portfolio-image-placeholder">
                   <i class="fas fa-image"></i><span>Изображение недоступно</span>
               </div>`;

        return `
            <div class="portfolio-item" onclick="openLightbox(${i})">
                <span class="portfolio-tag">${escapeHtml(category)}</span>
                ${imageHtml}
                <div class="portfolio-info">
                    <div class="portfolio-title">${escapeHtml(title)}</div>
                    <div class="portfolio-author">
                        <span class="project-client-avatar">${avatarHtml}</span>
                        ${Number.isSafeInteger(Number(it.authorUserId)) && Number(it.authorUserId) > 0
                            ? `<button type="button" class="portfolio-author-link" onclick="event.stopPropagation(); openPublicProfile(${Number(it.authorUserId)})" title="Открыть профиль автора">${escapeHtml(authorName)}</button>`
                            : `<span>${escapeHtml(authorName)}</span>`}
                    </div>
                </div>
            </div>`;
    }).join('');
}
function openLightbox(index) {
    let items = state.allPortfolio;
    if (state.portfolioFilter !== 'all') items = items.filter(i => i.category === state.portfolioFilter);
    const it = items[index]; if (!it) return;
    document.getElementById('lbImg').src = it.filename;
    document.getElementById('lbTitle').textContent = it.title;
    document.getElementById('lbDesc').textContent = `${it.category} · ${it.authorName || ''}${it.description ? ' · ' + it.description : ''}`;
    document.getElementById('lightbox').classList.add('open'); document.body.style.overflow = 'hidden';
}
function closeLightbox() { document.getElementById('lightbox').classList.remove('open'); if (!isAnyModalOpen()) document.body.style.overflow = ''; }
async function openMyPortfolio() {
    if (!state.user) return openAuth();

    const user = state.user;
    const isAdmin = user.role === 'admin' || user.isRoot === true || Number(user.is_root) === 1;
    const isEditor = user.role === 'manager';
    const isExecutor = user.role === 'executor';

    if (!isAdmin && !isEditor && !isExecutor) {
        return showToast('⚠️ Портфолио доступно редакторам, исполнителям и администраторам', 'error');
    }

    const modal = document.getElementById('myPortfolioModal');
    const authorBlock = document.getElementById('adminAuthorBlock');
    if (authorBlock) authorBlock.classList.toggle('hidden', !isAdmin && !isEditor);

    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
    document.getElementById('userMenu')?.classList.add('hidden');

    if (isAdmin || isEditor) await loadPortfolioAuthors();
    await loadMyPortfolio();
}

async function loadPortfolioAuthors() {
    const select = document.getElementById('portAuthorUser');
    if (!select) return;

    select.innerHTML = '<option value="">Указать автора вручную</option>';
    try {
        const data = await api('/api/users/list');
        const users = Array.isArray(data?.users) ? data.users : [];
        const currentUserId = Number(state.user?.id);
        let hasCurrentUser = false;
        for (const user of users) {
            const option = document.createElement('option');
            option.value = String(user.id);
            option.textContent = user.name || `Пользователь ${user.id}`;
            if (Number(user.id) === currentUserId) hasCurrentUser = true;
            select.appendChild(option);
        }
        if (currentUserId > 0 && !hasCurrentUser) {
            const option = document.createElement('option');
            option.value = String(currentUserId);
            option.textContent = state.user.name || 'Мой профиль';
            select.appendChild(option);
        }
        if (currentUserId > 0) select.value = String(currentUserId);
    } catch (err) {
        console.error('Не удалось загрузить авторов:', err);
        showToast('❌ Не удалось загрузить список авторов', 'error');
    }
    select.onchange = syncPortfolioAuthor;
    syncPortfolioAuthor();
}

function syncPortfolioAuthor() {
    const select = document.getElementById('portAuthorUser');
    const input = document.getElementById('portAuthorName');
    if (!select || !input) return;

    const selected = select.options[select.selectedIndex];
    if (select.value) {
        // A profile link supplies avatar/profile navigation, while the visible
        // portfolio nickname remains editable and is saved independently.
        if (!input.value.trim() || input.dataset.linkedUserId !== select.value) {
            input.value = selected?.textContent || '';
        }
        input.readOnly = false;
        input.dataset.linkedUserId = select.value;
    } else {
        input.readOnly = false;
        input.value = '';
        input.dataset.linkedUserId = '';
    }
}
function closeMyPortfolio() { document.getElementById('myPortfolioModal').classList.remove('open'); if (!isAnyModalOpen()) document.body.style.overflow = ''; }
async function loadMyPortfolio() { try { const { items } = await api('/api/portfolio/me'); state.myPortfolio = items; renderMyPortfolio(); } catch (err) { showToast('❌ ' + err.message, 'error'); } }
function renderMyPortfolio() {
    const grid = document.getElementById('myPortfolioGrid'); if (!grid) return;
    if (!state.myPortfolio.length) { grid.innerHTML = `<div class="empty-state small"><i class="fas fa-image"></i><p>Пока нет работ</p></div>`; return; }
    grid.innerHTML = state.myPortfolio.map(it => `<div class="my-portfolio-item"><img src="${escapeHtml(it.filename)}" alt="${escapeHtml(it.title)}"><button class="my-portfolio-delete" onclick="deletePortfolioItem(${it.id})">×</button></div>`).join('');
}
function previewPortfolioFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) {
        showToast('Файл слишком большой. Максимум — 5 МБ', 'error');
        e.target.value = '';
        return;
    }
    if (f.type && !/^image\/(png|jpe?g|gif|webp|avif)$/i.test(f.type)) {
        showToast('Поддерживаются PNG, JPG, WEBP, AVIF и GIF', 'error');
        e.target.value = '';
        return;
    }
    const label = document.getElementById('uploadZoneText');
    if (label) label.textContent = f.name;
}
async function handlePortfolioUpload(e) {
    e.preventDefault();

    const user = state.user;
    if (!user) return showToast('⚠️ Сначала войдите в аккаунт', 'error');

    const isAdmin = user.role === 'admin' || user.isRoot === true || Number(user.is_root) === 1;
    const isEditor = user.role === 'manager';
    const isExecutor = user.role === 'executor';
    if (!isAdmin && !isEditor && !isExecutor) return showToast('❌ Недостаточно прав', 'error');

    const form = e.currentTarget;
    const fileInput = document.getElementById('portfolioInput');
    const file = fileInput?.files?.[0];
    if (!file) return showToast('⚠️ Выберите изображение', 'error');
    if (file.size > 20 * 1024 * 1024) return showToast('⚠️ Максимальный размер — 20 МБ', 'error');
    if (file.type && !/^image\/(png|jpe?g|gif|webp|avif)$/i.test(file.type)) {
        return showToast('Поддерживаются PNG, JPG, WEBP, AVIF и GIF', 'error');
    }

    const title = document.getElementById('portTitle').value.trim();
    const description = document.getElementById('portDescription').value.trim();
    const category = document.getElementById('portCategory').value;
    if (!title) return showToast('⚠️ Укажите название работы', 'error');

    const fd = new FormData();
    fd.append('image', file);
    fd.append('title', title);
    fd.append('description', description);
    fd.append('category', category);

    if (isAdmin || isEditor) {
        const authorName = document.getElementById('portAuthorName')?.value.trim() || '';
        const authorUserId = document.getElementById('portAuthorUser')?.value || '';
        if (!authorUserId && !authorName) return showToast('⚠️ Укажите имя автора', 'error');
        fd.append('authorName', authorName);
        if (authorUserId) fd.append('authorUserId', authorUserId);
    }

    const button = form.querySelector('button[type="submit"]');
    if (button) button.disabled = true;

    try {
        await api('/api/portfolio', { method: 'POST', body: fd });
        form.reset();

        const uploadZoneText = document.getElementById('uploadZoneText');
        if (uploadZoneText) uploadZoneText.textContent = 'Нажмите, чтобы выбрать изображение';

        const authorNameInput = document.getElementById('portAuthorName');
        if (authorNameInput) authorNameInput.readOnly = false;

        await Promise.all([loadMyPortfolio(), loadAllPortfolio()]);
        showToast('✅ Работа успешно загружена');
    } catch (err) {
        console.error('Ошибка загрузки работы:', err);
        showToast('❌ ' + err.message, 'error');
    } finally {
        if (button) button.disabled = false;
    }
}
async function deletePortfolioItem(id) { if (!confirm('Удалить работу?')) return; try { await api(`/api/portfolio/${id}`, { method: 'DELETE' }); await loadMyPortfolio(); await loadAllPortfolio(); showToast('🗑️ Удалено'); } catch (err) { showToast('❌ ' + err.message, 'error'); } }

/* SOCKET + REST fallback */
let chatFallbackTimer = null;
let socketErrorToastShown = false;

function stopChatFallback() {
    if (chatFallbackTimer) {
        clearInterval(chatFallbackTimer);
        chatFallbackTimer = null;
    }
}

async function syncOpenChatMessages() {
    const chatId = Number(state.currentChatId);
    if (!state.user || !chatId || document.hidden) return;
    try {
        const { messages = [] } = await api('/api/chats/' + chatId + '/messages');
        if (Number(state.currentChatId) !== chatId) return;
        const previous = state.chatMessages[chatId] || [];
        const previousIds = new Set(previous.map(message => Number(message.id)));
        state.chatMessages[chatId] = messages;
        if (messages.some(message => !previousIds.has(Number(message.id)))) {
            renderChatMessages(messages);
        }
    } catch (err) {
        // REST remains the source of truth; don't spam users during temporary network loss.
        console.warn('[Messenger] fallback sync failed:', err.message);
    }
}

function startChatFallback() {
    if (chatFallbackTimer) return;
    chatFallbackTimer = setInterval(syncOpenChatMessages, 10000);
    syncOpenChatMessages();
}

function connectSocket() {
    if (!getToken() || typeof io !== 'function') return;
    if (state.socket) state.socket.disconnect();
    state.socket = io({
        auth: { token: getToken() },
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000,
        timeout: 20000,
    });
    state.socket.on('connect', () => {
        socketErrorToastShown = false;
        stopChatFallback();
        if (state.currentChatId) state.socket.emit('chat:join', { chatId: state.currentChatId });
    });
    state.socket.on('connect_error', (err) => {
        if (state.currentChatId) startChatFallback();
        if (state.currentChatId && !socketErrorToastShown) {
            socketErrorToastShown = true;
            showToast('Чат временно работает в резервном режиме. Сообщения будут обновляться автоматически.', 'error');
        }
        console.warn('[Messenger] Socket.IO connection failed:', err?.message || err);
    });
    state.socket.on('disconnect', (reason) => {
        if (state.currentChatId) {
            startChatFallback();
            console.warn('[Messenger] Socket.IO disconnected:', reason);
        }
    });
    state.socket.on('chat:error', (data) => showToast('❌ ' + (data?.message || 'Сообщение не отправлено'), 'error'));
    state.socket.on('support:claimed', () => loadChats());
    state.socket.on('chat:new', (msg) => {
        const arr = state.chatMessages[msg.chatId] || [];
        const isNew = !arr.some(m => Number(m.id) === Number(msg.id));
        if (isNew) {
            arr.push(msg);
            state.chatMessages[msg.chatId] = arr;
            if (state.currentChatId === Number(msg.chatId)) appendMessageToWindow(msg);
            loadChats();
        }
    });
    state.socket.on('chat:notify', ({ chatId, message }) => {
        if (state.currentChatId !== Number(chatId)) {
            incrementUnreadBadge();
            showToast(`💬 ${message.senderName}: ${message.text.slice(0, 40)}`);
        }
    });
    state.socket.on('presence', ({ userId, online }) => {
        if (online) state.onlineUsers.add(userId);
        else state.onlineUsers.delete(userId);
        renderChatList();
    });
    state.socket.on('chat:typing', ({ name }) => {
        const el = document.getElementById('chatHeadRole');
        if (el) {
            const orig = el.dataset.orig || el.textContent;
            el.dataset.orig = orig;
            el.textContent = `${name} печатает...`;
            clearTimeout(el._t);
            el._t = setTimeout(() => { el.textContent = orig; }, 2000);
        }
    });
}

document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !state.socket?.connected && state.currentChatId) syncOpenChatMessages();
});
function incrementUnreadBadge() { const badge = document.getElementById('chatBadge'); if (!badge) return; const cur = parseInt(badge.textContent || '0', 10) || 0; badge.textContent = cur + 1; badge.classList.remove('hidden'); }

/* MESSENGER */
let chatSearchTimer=null;
function openMessenger() {
    if (!state.user) return openAuth();
    document.getElementById('messenger').classList.add('open');
    document.body.style.overflow='hidden';
    document.getElementById('userMenu').classList.add('hidden');
    closeChat();
    loadChats();
    const search=document.getElementById('chatUserSearch');
    if(search) setTimeout(()=>search.focus(),120);
}
function closeMessenger() {
    document.getElementById('messenger').classList.remove('open');
    if(!isAnyModalOpen()) document.body.style.overflow='';
    if(state.currentChatId) state.socket?.emit('chat:leave',{chatId:state.currentChatId});
    closeChat();
}
async function loadChats() {
    if(!state.user)return;
    try { const {chats}=await api('/api/chats');state.chats=chats;renderChatList();updateTotalUnread(); }
    catch(err){console.error('[Messenger] load chats:',err);showToast('Не удалось загрузить переписки: '+err.message,'error');}
}
function updateTotalUnread() {
    const total=state.chats.reduce((sum,c)=>sum+Number(c.unread||0),0),badge=document.getElementById('chatBadge');
    if(!badge)return;
    if(total>0){badge.textContent=total>99?'99+':total;badge.classList.remove('hidden');}
    else badge.classList.add('hidden');
}
function renderChatList() {
    const list=document.getElementById('chatList');if(!list)return;
    if(!state.chats.length){list.innerHTML='<div class="empty-state small"><i class="fas fa-comments"></i><p>Пока нет переписок. Найдите пользователя выше, чтобы написать первым.</p></div>';return;}
    list.innerHTML=state.chats.map(c=>{
        const peer=c.peer,preview=c.lastMessage?.text||'Нет сообщений',time=c.lastMessage?formatTime(c.lastMessage.createdAt):'';
        const unread=c.unread>0?'<span class="chat-unread">'+c.unread+'</span>':'';
        const online=state.onlineUsers.has(peer.id)?'<span class="chat-online"></span>':'';
        const context=c.isSupport?'Обращение в поддержку':(c.projectTitle?escapeHtml(c.projectTitle):'Личное сообщение');
        return '<div class="chat-row" onclick="openChatWith('+peer.id+','+(c.projectId||'null')+','+c.id+')">'+
          '<div class="chat-avatar">'+userAvatarHtml(peer)+online+'</div><div class="chat-info">'+
          '<div class="chat-name">'+escapeHtml(peer.name)+'</div><div class="chat-project">'+context+'</div>'+
          '<div class="chat-preview">'+escapeHtml(preview)+'</div></div><div class="chat-meta">'+
          '<div class="chat-time">'+time+'</div>'+unread+'</div></div>';
    }).join('');
}
async function searchChatUsers(value) {
    const q=String(value||'').trim(),results=document.getElementById('chatSearchResults');
    if(!results)return;
    if(q.length<2){results.innerHTML='';results.classList.add('hidden');return;}
    results.classList.remove('hidden');
    results.innerHTML='<div class="chat-search-hint">Ищем пользователей…</div>';
    try {
        const data=await api('/api/users/search?q='+encodeURIComponent(q));
        if(document.getElementById('chatUserSearch')?.value.trim()!==q)return;
        if(!data.users?.length){results.innerHTML='<div class="chat-search-hint">Пользователи не найдены</div>';return;}
        results.innerHTML=data.users.map(u=>'<button type="button" class="chat-search-user" onclick="openChatWith('+Number(u.id)+')">'+
          '<span class="chat-avatar">'+userAvatarHtml(u)+'</span><span class="chat-search-user-info"><strong>'+escapeHtml(u.name)+'</strong>'+
          '<small>'+escapeHtml(ROLE_LABELS[u.role]||'Пользователь')+'</small></span><i class="fas fa-comment-dots"></i></button>').join('');
    } catch(err) {
        results.innerHTML='<div class="chat-search-hint">Ошибка поиска: '+escapeHtml(err.message)+'</div>';
    }
}
function handleChatUserSearch(value) {
    clearTimeout(chatSearchTimer);
    chatSearchTimer=setTimeout(()=>searchChatUsers(value),250);
}
async function openChatWith(peerId,projectId=null,existingChatId=null) {
    if(!state.user)return openAuth();
    try {
        if(state.currentChatId)state.socket?.emit('chat:leave',{chatId:state.currentChatId});
        let chatId=Number(existingChatId)||null,peer=null;
        if(!chatId){
            const body={peerId:Number(peerId)};
            if(projectId)body.projectId=Number(projectId);
            const opened=await api('/api/chats',{method:'POST',body});
            chatId=Number(opened.chatId);peer=opened.peer;
        }
        state.currentChatId=Number(chatId);
        if (state.socket?.connected) stopChatFallback();
        else startChatFallback();
        state.chatPeer=peer||state.chats.find(c=>c.id===chatId)?.peer||null;
        const {messages}=await api('/api/chats/'+chatId+'/messages');
        state.chatMessages[chatId]=messages;
        document.getElementById('chatList').classList.add('hidden');
        document.getElementById('chatSearchResults')?.classList.add('hidden');
        document.getElementById('chatWindow').classList.remove('hidden');
        document.getElementById('chatHead').classList.remove('hidden');
        document.getElementById('msgrBack').classList.remove('hidden');
        document.getElementById('msgrTitle').innerHTML='<i class="fas fa-comments"></i> Чат';
        document.getElementById('chatHeadAvatar').innerHTML=userAvatarHtml(state.chatPeer);
        document.getElementById('chatHeadName').textContent=state.chatPeer?.name||'—';
        document.getElementById('chatHeadRole').textContent=ROLE_LABELS[state.chatPeer?.role]||'Пользователь';
        renderChatMessages(messages);
        state.socket?.emit('chat:join',{chatId:Number(chatId)});
        document.getElementById('messenger').classList.add('open');
        document.body.style.overflow='hidden';
        await loadChats();
        setTimeout(()=>document.getElementById('chatInput')?.focus(),120);
    } catch(err){showToast('Не удалось открыть чат: '+err.message,'error');}
}
function closeChat() {
    if(state.currentChatId)state.socket?.emit('chat:leave',{chatId:state.currentChatId});
    stopChatFallback();
    state.currentChatId=null;state.chatPeer=null;
    document.getElementById('chatWindow')?.classList.add('hidden');
    document.getElementById('chatList')?.classList.remove('hidden');
    document.getElementById('msgrBack')?.classList.add('hidden');
    document.getElementById('msgrTitle').innerHTML='<i class="fas fa-comments"></i> Сообщения';
    document.getElementById('chatSearchResults')?.classList.remove('hidden');
    renderChatList();
}
function renderChatMessages(messages) {
    const wrap=document.getElementById('chatMessages');if(!wrap)return;
    if(!messages.length){wrap.innerHTML='<div class="empty-state small"><i class="fas fa-comment"></i><p>Начните переписку</p></div>';return;}
    wrap.innerHTML=messages.map(m=>msgHtml(m)).join('');wrap.scrollTop=wrap.scrollHeight;
}
function msgHtml(m) {
    const isOut=Number(m.senderId)===Number(state.user.id);
    return '<div class="msg '+(isOut?'msg-out':'msg-in')+'">'+escapeHtml(m.text)+'<span class="msg-time">'+formatTime(m.createdAt)+'</span></div>';
}
function appendMessageToWindow(m) {
    const wrap=document.getElementById('chatMessages');if(!wrap)return;
    if(wrap.querySelector('.empty-state'))wrap.innerHTML='';
    if(wrap.querySelector('[data-message-id="'+Number(m.id)+'"]'))return;
    const node=document.createElement('div');node.innerHTML=msgHtml(m);const item=node.firstElementChild;
    item.dataset.messageId=String(m.id);wrap.appendChild(item);wrap.scrollTop=wrap.scrollHeight;
}
async function sendMessage(e) {
    e.preventDefault();
    const input=document.getElementById('chatInput'),text=input.value.trim(),chatId=Number(state.currentChatId);
    if(!text||!chatId)return;
    const submit=input.form?.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
    try {
        const result=await api('/api/chats/'+chatId+'/messages',{method:'POST',body:{text}});
        const message=result.message,messages=state.chatMessages[chatId]||(state.chatMessages[chatId]=[]);
        if(!messages.some(item=>Number(item.id)===Number(message.id))){messages.push(message);if(state.currentChatId===chatId)appendMessageToWindow(message);}
        input.value='';await loadChats();
    } catch(err){showToast('Не удалось отправить сообщение: '+err.message,'error');}
    finally{if(submit)submit.disabled=false;input.focus();}
}
document.addEventListener('input',e=>{
    if(e.target.id==='chatUserSearch')handleChatUserSearch(e.target.value);
    if(e.target.id==='chatInput'&&state.currentChatId&&state.socket){
        clearTimeout(window._typingTimer);
        window._typingTimer=setTimeout(()=>state.socket.emit('chat:typing',{chatId:state.currentChatId}),300);
    }
});

/* ADMIN */
async function openAdminPanel() { if (!state.user || state.user.role !== 'admin') return showToast('⛔ Нет доступа', 'error'); document.getElementById('adminModal').classList.add('open'); document.body.style.overflow = 'hidden'; document.getElementById('userMenu').classList.add('hidden'); await loadAdminData(); switchAdminTab('dashboard'); }
function closeAdminPanel() { document.getElementById('adminModal').classList.remove('open'); if (!isAnyModalOpen()) document.body.style.overflow = ''; }
function switchAdminTab(tab) {
 document.querySelectorAll('.admin-tab').forEach(t=>t.classList.toggle('active',t.dataset.atab===tab));
 const ids={dashboard:'adminDashboard',withdrawals:'adminWithdrawals',requests:'adminRequests',finance:'adminFinance',users:'adminUsers',partners:'adminPartners',analytics:'adminAnalytics'};
 Object.entries(ids).forEach(([key,id])=>document.getElementById(id)?.classList.toggle('hidden',key!==tab));
 if(tab==='partners')loadPartnerAdmin();
 if(tab==='finance')loadAdminTransactions();
}

async function loadAdminData() {
    const usersList = document.getElementById('usersList');
    if (usersList) usersList.innerHTML = '<div class="admin-empty">Загружаем пользователей…</div>';

    // Load sections independently so one unavailable endpoint cannot block users.
    const results = await Promise.allSettled([
        api('/api/admin/users'),
        api('/api/admin/requests'),
        api('/api/admin/stats'),
        api('/api/admin/withdrawals'),
        api('/api/admin/transactions')
    ]);
    const [usersResult, requestsResult, statsResult, withdrawalsResult, financeResult] = results;

    if (usersResult.status === 'fulfilled') {
        const data = usersResult.value;
        state.adminUsers = Array.isArray(data?.users) ? data.users.map(u => ({
            ...u,
            id: Number(u.id),
            name: String(u.name || 'Без имени'),
            email: String(u.email || ''),
            role: String(u.role || 'client'),
            balance: Number(u.balance ?? 0),
            isRoot: u.isRoot === true || Number(u.isRoot ?? u.is_root ?? 0) === 1,
            createdAt: Number(u.createdAt ?? u.created_at ?? 0)
        })) : [];
        renderAdminUsers();
    } else {
        state.adminUsers = [];
        if (usersList) usersList.innerHTML =
            '<div class="admin-empty">Не удалось загрузить пользователей. Проверьте авторизацию и Network.</div>';
        console.error('[Admin] Не удалось загрузить пользователей:', usersResult.reason);
        showToast('❌ Не удалось загрузить пользователей: ' +
            (usersResult.reason?.message || 'ошибка запроса'), 'error');
    }

    if (requestsResult.status === 'fulfilled') {
        state.adminRequests = Array.isArray(requestsResult.value?.requests)
            ? requestsResult.value.requests : [];
        state.adminContactRequests = Array.isArray(requestsResult.value?.contactRequests)
            ? requestsResult.value.contactRequests : [];
        renderAdminRequests();
    } else {
        state.adminRequests = [];
        const requestsList = document.getElementById('requestsList');
        if (requestsList) requestsList.innerHTML = '<div class="admin-empty">Не удалось загрузить заявки. Проверьте права и серверные логи.</div>';
        const reqCount = document.getElementById('reqCount');
        if (reqCount) reqCount.textContent = '—';
        console.error('[Admin] Ошибка загрузки заявок:', requestsResult.reason);
    }

    if (statsResult.status === 'fulfilled') {
        state.adminStats = statsResult.value;
        renderAdminDashboard();
    } else {
        state.adminStats = null;
        const dashboard = document.getElementById('dashboardStats');
        if (dashboard) dashboard.innerHTML = '<div class="admin-empty">Не удалось загрузить статистику. Проверьте права, API и логи сервера.</div>';
        console.error('[Admin] Ошибка загрузки статистики:', statsResult.reason);
    }

    if (financeResult.status === 'fulfilled') {
        state.adminTransactions = Array.isArray(financeResult.value?.transactions) ? financeResult.value.transactions : [];
        renderAdminTransactions(financeResult.value?.totals || {});
    } else {
        state.adminTransactions = [];
        const financeList = document.getElementById('adminTransactionsList');
        if (financeList) financeList.innerHTML = '<div class="admin-empty">Не удалось загрузить финансовую историю.</div>';
        console.error('[Admin] Ошибка загрузки финансов:', financeResult.reason);
    }

    if (withdrawalsResult.status === 'fulfilled') {
        state.adminWithdrawals = Array.isArray(withdrawalsResult.value?.withdrawals)
            ? withdrawalsResult.value.withdrawals : [];
        renderAdminWithdrawals();
    } else {
        state.adminWithdrawals = [];
        const withdrawalsList = document.getElementById('withdrawalsList');
        if (withdrawalsList) withdrawalsList.innerHTML = '<div class="admin-empty">Не удалось загрузить выплаты. Проверьте права и серверные логи.</div>';
        const wdCount = document.getElementById('wdCount');
        if (wdCount) wdCount.textContent = '—';
        console.error('[Admin] Ошибка загрузки выплат:', withdrawalsResult.reason);
    }
}
function renderAdminDashboard() {
    const wrap = document.getElementById('dashboardStats'); if (!wrap || !state.adminStats) return;
    const s = state.adminStats;
    wrap.innerHTML = `
        <div class="stats-grid">
            <div class="stat-card stat-money stats-wide"><span class="stat-card-icon"><i class="fas fa-coins"></i></span><div class="stat-card-value">${formatMoney(s.money.totalBalance)}</div><div class="stat-card-label">Всего на счетах</div></div>
            <div class="stat-card" style="border-color:rgba(250,204,21,0.35)"><span class="stat-card-icon"><i class="fas fa-hourglass-half"></i></span><div class="stat-card-value">${s.withdrawals.pendingCount}</div><div class="stat-card-label">Заявок на вывод</div></div>
            <div class="stat-card" style="border-color:rgba(250,204,21,0.35)"><span class="stat-card-icon"><i class="fas fa-clock"></i></span><div class="stat-card-value" style="font-size:1.1rem">${formatMoney(s.withdrawals.pendingSum)}</div><div class="stat-card-label">Заморожено</div></div>
            <div class="stat-card stat-card-clickable" role="button" tabindex="0" onclick="openAdminUsersFromStats('all')" title="Открыть список аккаунтов"><span class="stat-card-icon"><i class="fas fa-users"></i></span><div class="stat-card-value">${s.users.total}</div><div class="stat-card-label">Пользователей · открыть список ↗</div></div>
            <div class="stat-card stat-card-clickable" role="button" tabindex="0" onclick="openAdminUsersFromStats('recent')" title="Посмотреть новые регистрации"><span class="stat-card-icon"><i class="fas fa-user-plus"></i></span><div class="stat-card-value">+${s.users.new7}</div><div class="stat-card-label">Новых за 7 дней · посмотреть ↗</div></div>
            <div class="stat-card"><span class="stat-card-icon"><i class="fas fa-folder-open"></i></span><div class="stat-card-value">${s.projects.total}</div><div class="stat-card-label">Заказов</div></div>
            <div class="stat-card"><span class="stat-card-icon"><i class="fas fa-spinner"></i></span><div class="stat-card-value">${s.projects.inProgress}</div><div class="stat-card-label">В работе</div></div>
            <div class="stat-card"><span class="stat-card-icon"><i class="fas fa-check-circle"></i></span><div class="stat-card-value">${s.projects.completed}</div><div class="stat-card-label">Завершено</div></div>
            <div class="stat-card"><span class="stat-card-icon"><i class="fas fa-times-circle"></i></span><div class="stat-card-value">${s.projects.cancelled || 0}</div><div class="stat-card-label">Отменено</div></div>
            <div class="stat-card"><span class="stat-card-icon"><i class="fas fa-comments"></i></span><div class="stat-card-value">${s.messages.total}</div><div class="stat-card-label">Сообщений</div></div>
            <div class="stat-card"><span class="stat-card-icon"><i class="fas fa-image"></i></span><div class="stat-card-value">${s.portfolio.total}</div><div class="stat-card-label">Работ</div></div>
            <div class="stat-card"><span class="stat-card-icon"><i class="fas fa-credit-card"></i></span><div class="stat-card-value" style="font-size:1.1rem">${formatMoney(s.payments?.succeededSum || 0)}</div><div class="stat-card-label">Оплачено ЮKassa</div></div>
            <div class="stat-card"><span class="stat-card-icon"><i class="fas fa-arrow-down"></i></span><div class="stat-card-value" style="font-size:1.1rem">${formatMoney(s.money.totalIn)}</div><div class="stat-card-label">Пополнений</div></div>
            <div class="stat-card"><span class="stat-card-icon"><i class="fas fa-arrow-up"></i></span><div class="stat-card-value" style="font-size:1.1rem">${formatMoney(s.money.totalOut)}</div><div class="stat-card-label">Списаний</div></div>
        </div>
        <div class="section-divider"><span>Роли</span></div>
        <div class="stats-grid">
            <div class="stat-card"><div class="stat-card-value">${s.users.clients}</div><div class="stat-card-label">Клиентов</div></div>
            <div class="stat-card"><div class="stat-card-value">${s.users.executors}</div><div class="stat-card-label">Исполнителей</div></div>
            <div class="stat-card"><div class="stat-card-value">${s.users.managers}</div><div class="stat-card-label">Менеджеров</div></div>
            <div class="stat-card"><div class="stat-card-value">${s.users.admins}</div><div class="stat-card-label">Админов</div></div>
        </div>`;
}
function renderAdminWithdrawals() {
    const list = document.getElementById('withdrawalsList');
    const badge = document.getElementById('wdCount');
    if (!list) return;
    const pending = state.adminWithdrawals.filter(w => w.status === 'pending');
    if (badge) badge.textContent = pending.length;
    if (!state.adminWithdrawals.length) {
        list.innerHTML = '<div class="admin-empty">💸 Нет заявок</div>';
        return;
    }
    list.innerHTML = state.adminWithdrawals.map(w => {
        const cls = WD_STATUS_CLASS[w.status] || 'status-review';
        const avatar = w.user.avatar
            ? `<img src="${escapeHtml(w.user.avatar)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`
            : escapeHtml((w.user.name || '?').charAt(0).toUpperCase());
        const actions = w.status === 'pending'
            ? `<div class="request-actions wd-actions" style="margin-top:12px">
                <button class="admin-act-btn primary" onclick="approveWithdrawal(${w.id})"><i class="fas fa-check"></i> Подтвердить перевод</button>
                <button class="admin-act-btn danger" onclick="rejectWithdrawal(${w.id})"><i class="fas fa-times"></i> Отклонить</button>
              </div>`
            : '';
        const card = w.cardNumber ? `<div class="wd-detail">💳 <span>${escapeHtml(w.cardNumber)}</span></div>` : '';
        const bank = w.bankName ? `<div class="wd-detail">🏦 <span>Банк: ${escapeHtml(w.bankName)}</span></div>` : '';
        return `<article class="withdrawal-card ${w.status === 'pending' ? 'pending' : ''}">
            <div class="wd-user-row">
                <div class="admin-user-avatar wd-avatar">${avatar}</div>
                <div class="wd-identity">
                    <div class="wd-user">${escapeHtml(w.user.name || 'Без имени')}</div>
                    <div class="wd-email">${escapeHtml(w.user.email || 'Email не указан')}</div>
                </div>
            </div>
            <div class="wd-summary">
                <strong class="wd-amount">${formatMoney(w.amount)}</strong>
                <span class="project-status ${cls}">${WD_STATUS[w.status] || 'Статус неизвестен'}</span>
            </div>
            <div class="wd-details">
                ${card}${bank}
                <div class="wd-detail">Создано: <span>${formatDateTime(w.createdAt)}</span></div>
                ${w.reviewedAt ? `<div class="wd-detail">Рассмотрено: <span>${formatDateTime(w.reviewedAt)}</span></div>` : ''}
                ${(w.adminComment || w.comment) ? `<div class="wd-comment">💬 ${escapeHtml(w.adminComment || w.comment)}</div>` : ''}
            </div>
            ${actions}
        </article>`;
    }).join('');
}
async function approveWithdrawal(id) {
    const button = document.querySelector(`.withdrawal-card button[onclick="approveWithdrawal(${Number(id)})"]`);
    if (button?.disabled) return;
    if (!window.confirm('Перед подтверждением убедитесь, что перевод действительно выполнен вручную по реквизитам из заявки. Отметить выплату как выполненную?')) return;
    if (button) { button.disabled = true; button.dataset.originalText = button.textContent; button.textContent = 'Обрабатываем…'; }
    try {
        await api(`/api/admin/withdrawals/${Number(id)}/approve`, { method: 'POST', body: { adminComment: 'Перевод выполнен вручную' } });
        showToast('✅ Выплата отмечена как выполненная');
        await loadAdminData();
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
        if (button) { button.disabled = false; button.textContent = button.dataset.originalText || 'Подтвердить перевод'; }
    }
}
async function rejectWithdrawal(id) {
    const numericId = Number(id);
    if (!Number.isSafeInteger(numericId) || numericId <= 0) return showToast('Некорректный номер заявки', 'error');
    const button = document.querySelector(`.withdrawal-card button[onclick="rejectWithdrawal(${numericId})"]`);
    if (button?.disabled) return;
    if (!window.confirm('Отклонить заявку? Сумма будет возвращена на баланс пользователя.')) return;
    if (button) { button.disabled = true; button.dataset.originalText = button.textContent; button.textContent = 'Обрабатываем…'; }
    try {
        await api(`/api/admin/withdrawals/${numericId}/reject`, {
            method: 'POST',
            body: { adminComment: 'Отклонено администратором' }
        });
        showToast('↩️ Заявка отклонена, деньги возвращены на баланс');
        await loadAdminData();
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
        if (button) { button.disabled = false; button.textContent = button.dataset.originalText || 'Отклонить'; }
    }
}
// Явно публикуем обработчики для кнопок админ-панели, созданных через inline onclick.
window.approveWithdrawal = approveWithdrawal;
window.rejectWithdrawal = rejectWithdrawal;
window.toggleTransactionExcluded = toggleTransactionExcluded;

function renderAdminRequests() {
    const list = document.getElementById('requestsList');
    const badge = document.getElementById('reqCount');
    if (!list) return;
    const roleRequests = Array.isArray(state.adminRequests) ? state.adminRequests : [];
    const contactRequests = Array.isArray(state.adminContactRequests) ? state.adminContactRequests : [];
    if (badge) badge.textContent = roleRequests.length + contactRequests.length;
    const roleHtml = roleRequests.map(u => {
        const dateStr = new Date(Number(u.createdAt) || 0).toLocaleDateString('ru-RU');
        const name = String(u.name || 'Без имени');
        const avatar = u.avatar ? `<img src="${escapeHtml(u.avatar)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">` : escapeHtml(name.charAt(0).toUpperCase());
        return `<div class="request-card"><div class="request-head"><div class="admin-user-avatar">${avatar}</div><div class="request-info"><div class="request-name">${escapeHtml(name)}</div><div class="request-role">→ ${escapeHtml(ROLE_LABELS[u.requestedRole] || u.requestedRole || '')}</div><div class="request-date">${escapeHtml(u.email || '')} · с ${escapeHtml(dateStr)}</div></div></div><div class="request-actions"><button class="admin-act-btn primary" onclick="approveRequest(${Number(u.id)})"><i class="fas fa-check"></i> Одобрить</button><button class="admin-act-btn danger" onclick="rejectRequest(${Number(u.id)})"><i class="fas fa-times"></i> Отклонить</button></div></div>`;
    }).join('');
    const contactHtml = contactRequests.map(r => {
        const dateStr = new Date(Number(r.createdAt) || 0).toLocaleString('ru-RU');
        const details = [['Проект',r.project],['Услуга',r.service],['Бюджет',r.budget],['Способ связи',r.contactMethod],['Контакт',r.contactDetail],['Референсы',r.reference],['Промокод',r.promo_code],['Скидка',r.discount_percent ? (r.discount_percent+'%') : ''],['Email аккаунта',r.userEmail]].filter(([,v]) => String(v || '').trim());
const statusLabels = {new:'Новая',accepted:'Принята',in_progress:'В работе',waiting:'Ожидает ответа',completed:'Завершена',rejected:'Отклонена',archived:'В архиве'};
        const status = r.status || 'new';
        const guestLabel = r.accountLinked ? 'Аккаунт привязан' : 'Гостевая заявка · имя не подтверждено';
        const statusOptions = Object.entries(statusLabels).map(([value,label])=>`<option value="${value}" ${status===value?'selected':''}>${label}</option>`).join('');
        return `<div class="request-card"><div class="request-head"><div class="admin-user-avatar">✉</div><div class="request-info"><div class="request-name">${escapeHtml(r.name || 'Без имени')}</div><div class="request-role">Заявка с сайта #${Number(r.id)}</div><div class="request-date">${escapeHtml(dateStr)} · ${escapeHtml(guestLabel)}</div></div></div><div style="display:grid;gap:6px;margin-top:12px">${details.map(([label,value]) => `<div><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</div>`).join('')}</div><div class="request-actions"><button class="admin-act-btn" onclick="openContactRequest(${Number(r.id)})"><i class="fas fa-eye"></i> Подробности</button><select aria-label="Статус заявки" onchange="setContactRequestStatus(${Number(r.id)},this.value)" class="pas-request-status">${statusOptions}</select><button class="admin-act-btn danger" onclick="archiveContactRequest(${Number(r.id)})"><i class="fas fa-box-archive"></i> Убрать</button></div></div>`;
    }).join('');
    list.innerHTML = (roleHtml ? '<h3 style="margin:16px 0 10px">Заявки на роли</h3>' + roleHtml : '') +
        (contactHtml ? '<h3 style="margin:24px 0 10px">Заявки с сайта</h3>' + contactHtml : '') ||
        '<div class="admin-empty">🎉 Нет заявок</div>';
}
async function openContactRequest(id) {
    try {
        const r = (await api(`/api/admin/requests/${Number(id)}`)).request;
        const lines = [
            `Заявка #${r.id}`, `Имя: ${r.name}`, `Проект: ${r.project || '—'}`,
            `Услуга: ${r.service}`, `Бюджет: ${r.budget || '—'}`,
            `Способ связи: ${r.contactMethod}`, `Контакт: ${r.contactDetail || '—'}`,
            `Референсы: ${r.reference || '—'}`,
            `Промокод: ${r.promoCode || '—'} · Скидка: ${r.discountPercent || 0}%`,
            `Дата: ${new Date(r.createdAt).toLocaleString('ru-RU')}`,
            r.account ? `Аккаунт: ${r.account.name} (${r.account.email})` : 'Гость без аккаунта'
        ];
        window.alert(lines.join('\\n'));
    } catch (err) { showToast('❌ ' + err.message, 'error'); }
}


async function setContactRequestStatus(id,status){
 try{await api(`/api/admin/requests/${Number(id)}`,{method:'PATCH',body:{status}});showToast('Статус заявки обновлён');await loadAdminData();}
 catch(e){showToast('Не удалось изменить заявку: '+e.message,'error');}
}
async function archiveContactRequest(id){
 if(!confirm('Убрать заявку в архив? История сохранится.'))return;
 try{await api(`/api/admin/requests/${Number(id)}`,{method:'DELETE'});showToast('Заявка перемещена в архив');await loadAdminData();}
 catch(e){showToast('Не удалось убрать заявку: '+e.message,'error');}
}
async function loadAdminTransactions(){
 const el=document.getElementById('adminTransactionsList');if(el)el.innerHTML='<div class="admin-empty">Загружаем финансовую историю…</div>';
 try{const data=await api('/api/admin/transactions');state.adminTransactions=data.transactions||[];renderAdminTransactions(data.totals||{});}
 catch(e){if(el)el.innerHTML='<div class="admin-empty">Ошибка загрузки: '+escapeHtml(e.message)+'</div>';}
}
function renderAdminTransactions(totals={}){
 const el=document.getElementById('adminTransactionsList');if(!el)return;
 const totalIn=Number(totals.totalIn||0)/100,totalOut=Number(totals.totalOut||0)/100;
 const rows=state.adminTransactions||[];
 el.innerHTML=`<div class="pas-finance-summary"><div><small>Пополнения без исключённых</small><strong>${totalIn.toLocaleString('ru-RU')} ₽</strong></div><div><small>Списания без исключённых</small><strong>${totalOut.toLocaleString('ru-RU')} ₽</strong></div><div><small>Исключено операций</small><strong>${Number(totals.excludedCount||0)}</strong></div></div><div class="pas-finance-filters"><input id="pasFinanceSearch" placeholder="Поиск по пользователю или операции"><select id="pasFinanceType"><option value="">Все операции</option><option value="in">Пополнения</option><option value="out">Списания</option></select><select id="pasFinanceExcluded"><option value="all">Все</option><option value="active">Учитываемые</option><option value="excluded">Исключённые</option></select><button class="admin-act-btn" onclick="filterAdminTransactions()">Применить</button></div><div class="pas-finance-rows">${rows.map(t=>`<article class="pas-finance-row ${t.excluded?'is-excluded':''}"><div><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml(t.userName)} · ${escapeHtml(t.userEmail)} · ${new Date(t.createdAt).toLocaleString('ru-RU')}</small>${t.excluded?'<small>Исключено: '+escapeHtml(t.exclusionReason)+'</small>':''}</div><b class="${t.type==='in'?'is-in':'is-out'}">${t.type==='in'?'+':'−'}${(Number(t.amount)/100).toLocaleString('ru-RU')} ₽</b><button class="admin-act-btn ${t.excluded?'primary':'danger'}" onclick="toggleTransactionExcluded(${Number(t.id)},${!t.excluded})">${t.excluded?'Вернуть в учёт':'Исключить'}</button></article>`).join('')||'<div class="admin-empty">Операций пока нет</div>'}</div>`;
}
async function filterAdminTransactions(){
 const q=document.getElementById('pasFinanceSearch')?.value||'',type=document.getElementById('pasFinanceType')?.value||'',excluded=document.getElementById('pasFinanceExcluded')?.value||'all';
 try{const data=await api('/api/admin/transactions?'+new URLSearchParams({q,type,excluded}));state.adminTransactions=data.transactions||[];renderAdminTransactions(data.totals||{});}
 catch(e){showToast('Ошибка фильтрации: '+e.message,'error');}
}
async function toggleTransactionExcluded(id, excluded) {
    const numericId = Number(id);
    if (!Number.isSafeInteger(numericId) || numericId <= 0) return showToast('Некорректный ID операции', 'error');
    const button = document.querySelector(`.pas-finance-row button[onclick="toggleTransactionExcluded(${numericId},${Boolean(excluded)})"]`);
    if (button?.disabled) return;
    if (excluded && !window.confirm('Скрыть эту операцию из финансовой статистики? Запись останется в истории, её можно будет вернуть в учёт.')) return;
    if (button) { button.disabled = true; button.dataset.originalText = button.textContent; button.textContent = 'Сохраняем…'; }
    try {
        await api(`/api/admin/transactions/${numericId}/exclusion`, {
            method: 'PATCH',
            body: {
                excluded: Boolean(excluded),
                reason: excluded ? 'Скрыто из финансовой статистики администратором' : ''
            }
        });
        showToast(excluded ? 'Операция скрыта из финансовой статистики' : 'Операция снова учитывается');
        await filterAdminTransactions();
    } catch (error) {
        showToast('Не удалось изменить операцию: ' + error.message, 'error');
        if (button) { button.disabled = false; button.textContent = button.dataset.originalText || (excluded ? 'Исключить' : 'Вернуть в учёт'); }
    }
}

function openAdminUsersFromStats(filter) {
    state.adminUserStatsFilter = filter === 'recent' ? 'recent' : 'all';
    switchAdminTab('users');
    const search = document.getElementById('userSearch');
    if (search) search.value = '';
    renderAdminUsers();
}

function renderAdminUsers() {
    const list = document.getElementById('usersList');
    if (!list) return;

    const allUsers = Array.isArray(state.adminUsers) ? state.adminUsers : [];
    if (!allUsers.length) {
        list.innerHTML = '<div class="admin-empty">В системе пока нет пользователей</div>';
        return;
    }

    const search = (document.getElementById('userSearch')?.value || '').trim().toLowerCase();
    const statsFilter = state.adminUserStatsFilter || 'all';
    const recentCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let users = allUsers.filter(u => {
        const name = String(u.name || '').toLowerCase();
        const email = String(u.email || '').toLowerCase();
        const createdAt = Number(u.createdAt ?? u.created_at ?? 0);
        const matchesSearch = !search || name.includes(search) || email.includes(search) || String(u.id ?? '').includes(search);
        return matchesSearch && (statsFilter !== 'recent' || createdAt >= recentCutoff);
    });

    users.sort((a, b) => {
        const aRoot = a.isRoot === true || Number(a.isRoot ?? a.is_root ?? 0) === 1;
        const bRoot = b.isRoot === true || Number(b.isRoot ?? b.is_root ?? 0) === 1;
        if (aRoot !== bRoot) return aRoot ? -1 : 1;
        if ((a.role === 'admin') !== (b.role === 'admin')) return a.role === 'admin' ? -1 : 1;
        return Number(b.createdAt ?? b.created_at ?? 0) -
            Number(a.createdAt ?? a.created_at ?? 0);
    });

    if (!users.length) {
        list.innerHTML = '<div class="admin-empty">По вашему запросу ничего не найдено</div>';
        return;
    }

    const me = state.user;
    const myId = Number(me?.id);
    const iAmRoot = me?.role === 'admin' &&
        (me?.isRoot === true || Number(me?.is_root ?? 0) === 1);

    const filterBanner = statsFilter === 'recent' ? '<div style="margin:0 0 14px;padding:12px;border:1px solid var(--accent);border-radius:12px">🆕 Регистрации за последние 7 дней <button class="admin-act-btn" onclick="openAdminUsersFromStats(\'all\')">Показать всех</button></div>' : '<div style="margin-bottom:12px;color:var(--text-mute);font-size:.88rem">Аккаунты · сначала последние регистрации</div>';
    list.innerHTML = filterBanner + users.map(u => {
        const id = Number(u.id);
        const name = String(u.name || 'Без имени');
        const email = String(u.email || '');
        const role = String(u.role || 'client');
        const isSelf = Number.isFinite(myId) && id === myId;
        const isRootUser = u.isRoot === true || Number(u.isRoot ?? u.is_root ?? 0) === 1;
        const isAdminUser = role === 'admin';
        const avatar = u.avatar
            ? `<img src="${escapeHtml(u.avatar)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`
            : escapeHtml(name.charAt(0).toUpperCase() || '?');

        const canChangeRole = iAmRoot ? !isSelf : (!isAdminUser && !isSelf);
        const canAdjustBalance = iAmRoot ? true : (!isAdminUser || isSelf);
        const canSetAdmin = iAmRoot && !isSelf;
        const roleButtons = canChangeRole
            ? `<button class="admin-act-btn" onclick="adminSetRole(${id},'client')">Клиент</button><button class="admin-act-btn" onclick="adminSetRole(${id},'executor')">Исполнитель</button><button class="admin-act-btn" onclick="adminSetRole(${id},'manager')">Менеджер</button>${canSetAdmin ? `<button class="admin-act-btn" onclick="adminSetRole(${id},'admin')">Админ</button>` : ''}`
            : `<span style="color:var(--text-mute);font-size:0.78rem;padding:6px 12px">${isRootUser ? '👑 Главный админ' : '🔒 Недоступно'}</span>`;
        const balanceButton = canAdjustBalance
            ? `<button class="admin-act-btn" onclick="adminAdjustBalance(${id})"><i class="fas fa-coins"></i> Баланс</button><button class="admin-act-btn" onclick="adminZeroBalance(${id})" ${Number(u.balance) > 0 ? '' : 'disabled'}><i class="fas fa-eraser"></i> Обнулить</button>`
            : '';

        return `<div class="admin-user-row"><div class="admin-user-avatar" ${isRootUser ? 'style="box-shadow:0 0 0 2px #fbbf24;"' : ''}>${avatar}</div><div class="admin-user-info"><div class="admin-user-name">${escapeHtml(name)}${isRootUser ? ' <span style="color:#fbbf24;font-weight:700">👑</span>' : ''}${isSelf ? ' <span style="color:var(--text-mute);font-weight:500">(вы)</span>' : ''}</div><div class="admin-user-email">${escapeHtml(email)}<br><span style="opacity:.72;font-size:.78rem">Регистрация: ${Number(u.createdAt ?? u.created_at ?? 0) ? new Date(Number(u.createdAt ?? u.created_at ?? 0)).toLocaleString("ru-RU") : "дата неизвестна"} · ID #${id}</span></div></div><span class="admin-user-role role-badge-${escapeHtml(role)}">${escapeHtml(ROLE_LABELS[role] || role)}</span><span class="admin-user-balance">${escapeHtml(formatMoney(Number(u.balance) || 0))}</span><div class="admin-user-actions"><button class="admin-act-btn primary" onclick="openUserFull(${id})"><i class="fas fa-eye"></i> История</button>${roleButtons}${balanceButton}</div></div>`;
    }).join('');
}
async function approveRequest(userId) { try { await api('/api/admin/approve', { method: 'POST', body: { userId } }); showToast('✅ Одобрено'); await loadAdminData(); await fetchMe(); } catch (err) { showToast('❌ ' + err.message, 'error'); } }
async function rejectRequest(userId) { try { await api('/api/admin/reject', { method: 'POST', body: { userId } }); showToast('❌ Отклонено'); await loadAdminData(); } catch (err) { showToast('❌ ' + err.message, 'error'); } }
async function adminSetRole(userId, role) { try { await api('/api/admin/role', { method: 'POST', body: { userId, role } }); showToast(`✅ Роль → ${ROLE_LABELS[role]}`); await loadAdminData(); await fetchMe(); } catch (err) { showToast('❌ ' + err.message, 'error'); } }
async function adminZeroBalance(userId) {
    const u = state.adminUsers.find(x => Number(x.id) === Number(userId));
    if (!u) return showToast('❌ Пользователь не найден', 'error');

    const currentKopecks = Number(u.balance ?? 0);
    if (!Number.isSafeInteger(currentKopecks) || currentKopecks < 0) {
        return showToast('❌ Некорректный баланс пользователя', 'error');
    }
    if (currentKopecks === 0) {
        return showToast('ℹ️ Баланс уже равен 0 ₽');
    }

    const amount = -(currentKopecks / 100);
    if (!confirm(`Обнулить баланс пользователя «${u.name}»?\\nБудет списано: ${formatMoney(currentKopecks)}\\nПосле операции: 0 ₽`)) return;

    try {
        await api('/api/admin/balance', {
            method: 'POST',
            body: { userId: Number(userId), amount }
        });
        showToast('✅ Баланс обнулён');
        await loadAdminData();
        await fetchMe();
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    }
}
async function adminAdjustBalance(userId) {
    const u = state.adminUsers.find(x => Number(x.id) === Number(userId));
    if (!u) return showToast('❌ Пользователь не найден', 'error');

    const input = prompt(
        `Изменить баланс ${u.name}\\nТекущий: ${formatMoney(u.balance)}\\nВведите сумму в рублях (положительная — добавить, отрицательная — списать):`,
        '0'
    );
    if (input === null) return;

    const normalized = input.trim().replace(',', '.');
    if (!/^-?\d+(?:\.\d{1,2})?$/.test(normalized)) {
        return showToast('⚠️ Введите сумму с точностью до копеек', 'error');
    }

    const amount = Number(normalized);
    if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 1_000_000) {
        return showToast('⚠️ Сумма должна быть в пределах ±1 000 000 ₽ и не равна нулю', 'error');
    }

    const amountKopecks = Math.round(amount * 100);
    if (!Number.isSafeInteger(amountKopecks)) {
        return showToast('⚠️ Сумма слишком большая', 'error');
    }

    try {
        await api('/api/admin/balance', {
            method: 'POST',
            body: { userId: Number(userId), amount }
        });
        showToast('✅ Баланс обновлён');
        await loadAdminData();
        await fetchMe();
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    }
}
async function openUserFull(userId) {
    try { const data = await api(`/api/admin/users/${userId}/full`); renderUserFull(data); document.getElementById('userFullModal').classList.add('open'); document.body.style.overflow = 'hidden'; } catch (err) { showToast('❌ ' + err.message, 'error'); }
}
function closeUserFull() { document.getElementById('userFullModal').classList.remove('open'); if (!isAnyModalOpen()) document.body.style.overflow = ''; }
function renderUserFull(data) {
    const { user, transactions, withdrawals, stats } = data;
    const av = user.avatar ? `<img src="${escapeHtml(user.avatar)}" alt="">` : escapeHtml(user.name.charAt(0).toUpperCase());
    document.getElementById('userFullContent').innerHTML = `
        <div class="user-modal-head"><div class="user-modal-avatar">${av}</div><div><h3>${escapeHtml(user.name)}</h3><div class="user-modal-email">${escapeHtml(user.email)}</div><div style="margin-top:6px"><span class="admin-user-role role-badge-${user.role}">${ROLE_LABELS[user.role] || user.role}</span></div></div></div>
        <div class="user-modal-stats">
            <div class="user-modal-stat"><div class="user-modal-stat-value">${formatMoney(user.balance)}</div><div class="user-modal-stat-label">Баланс</div></div>
            <div class="user-modal-stat"><div class="user-modal-stat-value" style="color:var(--accent-3)">+${formatMoney(stats.totalIn)}</div><div class="user-modal-stat-label">Пополнено</div></div>
            <div class="user-modal-stat"><div class="user-modal-stat-value" style="color:var(--accent)">−${formatMoney(stats.totalOut)}</div><div class="user-modal-stat-label">Списано</div></div>
        </div>
        <div class="user-modal-tabs">
            <button class="user-modal-tab active" data-utab="tx" onclick="switchUserTab('tx')"><i class="fas fa-history"></i> Платежи (${transactions.length})</button>
            <button class="user-modal-tab" data-utab="wd" onclick="switchUserTab('wd')"><i class="fas fa-money-check-alt"></i> Выводы (${withdrawals.length})</button>
        </div>
        <div class="user-modal-panel" id="userFullTx">${transactions.length ? transactions.map(t => { const dateStr = formatDateTime(t.date); const sign = t.type === 'in' ? '+' : '−'; const icon = t.type === 'in' ? 'fa-arrow-down' : 'fa-arrow-up'; return `<div class="tx-row"><div class="tx-icon ${t.type}"><i class="fas ${icon}"></i></div><div class="tx-info"><div class="tx-title">${escapeHtml(t.title)}</div><div class="tx-date">${dateStr}</div></div><div class="tx-amount ${t.type}">${sign} ${formatMoney(t.amount)}</div></div>`; }).join('') : '<div class="tx-empty">Нет операций</div>'}</div>
        <div class="user-modal-panel hidden" id="userFullWd">${withdrawals.length ? withdrawals.map(w => { const cls = WD_STATUS_CLASS[w.status] || 'status-review'; return `<div class="withdrawal-card ${w.status === 'pending' ? 'pending' : ''}"><div class="wd-head"><div class="wd-amount">${formatMoney(w.amount)}</div><span class="project-status ${cls}">${WD_STATUS[w.status]}</span></div>${w.cardNumber ? `<div class="wd-date">💳 ${escapeHtml(w.cardNumber)}</div>` : ''}<div class="wd-date">Создано: ${formatDateTime(w.createdAt)}</div>${w.reviewedAt ? `<div class="wd-date">Рассмотрено: ${formatDateTime(w.reviewedAt)}</div>` : ''}${w.comment ? `<div class="wd-comment">💬 ${escapeHtml(w.comment)}</div>` : ''}</div>`; }).join('') : '<div class="tx-empty">Нет заявок</div>'}</div>
    `;
}
function switchUserTab(tab) { document.querySelectorAll('.user-modal-tab').forEach(t => t.classList.toggle('active', t.dataset.utab === tab)); document.getElementById('userFullTx').classList.toggle('hidden', tab !== 'tx'); document.getElementById('userFullWd').classList.toggle('hidden', tab !== 'wd'); }

/* SERVICE / PLAN / CONTACT */
function selectService(name, price) { showToast(`✨ ${name} — ${price}`); const select = document.getElementById('formService'); if (select) { const found = Array.from(select.options).find(o => o.value === name || o.text === name); if (found) select.value = found.value; } scrollToSection('services'); }
function selectPlan(name, price) { document.getElementById('planDisplay').textContent = `${name} — ${price}`; document.getElementById('selectedPlan').style.display = 'block'; const msg = document.getElementById('formMessage'); if (!msg.value.includes('Пакет:')) msg.value = msg.value ? `${msg.value}\nПакет: ${name} (${price})` : `Пакет: ${name} (${price})`; showToast(`✅ ${name}`); scrollToSection('services'); }
const contactLabels = {
    Сайт: { label: 'Ваш контакт на сайте', placeholder: 'Имя пользователя или ссылка на профиль' },
    Discord: { label: 'Ваш ник в Discord', placeholder: 'Например, username' },
    Telegram: { label: 'Ваш ник в Telegram', placeholder: '@username' },
    VK: { label: 'Ссылка на профиль VK', placeholder: 'https://vk.com/...' },
    Телефон: { label: 'Ваш номер телефона', placeholder: '+7 ...' },
    Email: { label: 'Ваша электронная почта', placeholder: 'name@example.com' }
};
function updateContactDetailField() {
    const method = document.getElementById('formContactMethod');
    const block = document.getElementById('contactDetailBlock');
    const input = document.getElementById('formContactDetail');
    const label = document.getElementById('contactDetailLabel');
    if (!method || !block || !input || !label) return;

    const config = contactLabels[method.value];
    const visible = Boolean(config);
    block.hidden = !visible;
    block.style.display = visible ? 'grid' : 'none';
    if (visible) block.removeAttribute('hidden');
    else block.setAttribute('hidden', '');

    input.required = visible;
    input.autocomplete = method.value === 'Телефон' ? 'tel' : method.value === 'Email' ? 'email' : 'off';
    input.inputMode = method.value === 'Телефон' ? 'tel' : method.value === 'Email' ? 'email' : 'text';
    if (config) {
        label.textContent = config.label;
        input.placeholder = config.placeholder;
        input.setAttribute('aria-label', config.label);
    } else {
        input.value = '';
        input.placeholder = 'Укажите контакт';
        input.removeAttribute('aria-label');
    }
}
window.updateContactDetailField = updateContactDetailField;
const contactMethodSelect = document.getElementById('formContactMethod');
contactMethodSelect?.addEventListener('change', updateContactDetailField);
contactMethodSelect?.addEventListener('input', updateContactDetailField);
if (contactMethodSelect) {
    contactMethodSelect.dispatchEvent(new Event('change', { bubbles: true }));
}
updateContactDetailField();

async function handleSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.reportValidity()) return;
    const button = document.getElementById('contactSubmitBtn');
    const payload = {
        name: document.getElementById('formName').value.trim(),
        project: document.getElementById('formProject').value.trim(),
        service: document.getElementById('formService').value,
        reference: document.getElementById('formMessage').value.trim(),
        contactMethod: document.getElementById('formContactMethod').value,
        contactDetail: document.getElementById('formContactDetail').value.trim(),
        promoCode: document.getElementById('formPromoCode')?.value.trim().toUpperCase() || ''
    };
    if (button) { button.disabled = true; button.textContent = 'Отправляем...'; }
    try {
        const result = await api('/api/requests', { method: 'POST', body: payload });
        showToast(result.message || `🎉 ${payload.name}, заявка успешно отправлена!`);
        form.reset();
        updateContactDetailField();
        const selectedPlan = document.getElementById('selectedPlan');
        if (selectedPlan) selectedPlan.style.display = 'none';
    } catch (err) {
        console.error('[Contact form] Ошибка:', err);
        showToast('❌ Не удалось отправить заявку. Попробуйте ещё раз.', 'error');
    } finally {
        if (button) { button.disabled = false; button.textContent = 'Отправить заявку'; }
    }
}

/* FILTERS */
document.querySelectorAll('#projectFilters .filter').forEach(btn => { btn.addEventListener('click', () => filterProjects(btn.dataset.status)); });
document.querySelectorAll('.port-filters .filter').forEach(btn => { btn.addEventListener('click', () => { state.portfolioFilter = btn.dataset.filter; document.querySelectorAll('.port-filters .filter').forEach(b => b.classList.toggle('active', b === btn)); renderAllPortfolio(); }); });
document.querySelectorAll('.service-card').forEach(card => { card.addEventListener('click', () => selectService(card.dataset.service, card.dataset.price)); });

/* SCROLL — observer-based reveal avoids scanning every card on every scroll frame. */
function animateCounter(el, target, suffix = '', duration = 1500) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        el.textContent = target + suffix;
        return;
    }
    const st = performance.now();
    function u(now) {
        const p = Math.min((now - st) / duration, 1);
        const e = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.floor(target * e);
        if (p < 1) requestAnimationFrame(u);
        else el.textContent = target + suffix;
    }
    requestAnimationFrame(u);
}
let statsAnimated = false;
function checkStats() {
    if (statsAnimated) return;
    const stats = document.querySelector('.about-grid');
    if (!stats || stats.getBoundingClientRect().top >= window.innerHeight - 50) return;
    statsAnimated = true;
    const s1 = document.querySelector('[data-content="about_stat_1"]');
    const s2 = document.querySelector('[data-content="about_stat_2"]');
    const s3 = document.querySelector('[data-content="about_stat_3"]');
    if (s1) animateCounter(s1, parseInt(s1.textContent, 10) || 50);
    if (s2) animateCounter(s2, parseInt(s2.textContent, 10) || 30);
    if (s3) animateCounter(s3, parseInt(s3.textContent, 10) || 5, ' дн.');
}
function setupScrollObservers() {
    const cards = document.querySelectorAll('.service-card:not(.visible), .pricing-card:not(.visible)');
    if ('IntersectionObserver' in window) {
        const revealObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            });
        }, { rootMargin: '0px 0px 80px 0px', threshold: 0.01 });
        cards.forEach(card => revealObserver.observe(card));
        const stats = document.querySelector('.about-grid');
        if (stats) {
            const statsObserver = new IntersectionObserver((entries, observer) => {
                if (!entries.some(entry => entry.isIntersecting)) return;
                checkStats();
                observer.disconnect();
            }, { rootMargin: '0px 0px 50px 0px' });
            statsObserver.observe(stats);
        }
    } else {
        cards.forEach(card => card.classList.add('visible'));
    }
}
let scrollFramePending = false;
function onScroll() {
    if (scrollFramePending) return;
    scrollFramePending = true;
    requestAnimationFrame(() => {
        const y = window.scrollY;
        const header = document.getElementById('header');
        const scrollTop = document.getElementById('scrollTop');
        if (header) header.classList.toggle('scrolled', y > 20);
        if (scrollTop) scrollTop.classList.toggle('show', y > 500);
        scrollFramePending = false;
    });
}
window.addEventListener('scroll', onScroll, { passive: true });

/* Формат номера карты */
document.getElementById('moneyCard')?.addEventListener('input', (e) => {
    let v = e.target.value.replace(/\D/g, '').slice(0, 16);
    e.target.value = v.replace(/(.{4})/g, '$1 ').trim();
});

/* Кнопки формы верификации */
document.getElementById('resendCodeBtn')?.addEventListener('click', resendCode);
document.getElementById('backToRegisterBtn')?.addEventListener('click', () => {
    document.getElementById('verifyForm').classList.add('hidden');
    document.getElementById('authTabs').classList.remove('hidden');
    document.getElementById('registerForm').classList.remove('hidden');
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'register'));
    const vErr = document.getElementById('verifyError'); if (vErr) vErr.textContent = '';
});


let partnerAdminData=null;
async function loadPartnerAdmin(){
 const el=document.getElementById('partnersAdminList');if(el)el.innerHTML='<p>Загрузка партнёров…</p>';
 try{partnerAdminData=await api('/api/admin/partners');renderPartnerAdmin();}
 catch(e){if(el)el.textContent='Ошибка: '+e.message;}
}
async function createPartner(e){
 e.preventDefault();const f=e.currentTarget,b=Object.fromEntries(new FormData(f).entries());b.discountPercent=Number(b.discountPercent);b.rewardPercent=Number(b.rewardPercent);
 try{await api('/api/admin/partners',{method:'POST',body:b});f.reset();showToast('Партнёр добавлен');await loadPartnerAdmin();}
 catch(x){showToast('❌ '+x.message,'error');}
}
async function partnerTerms(id,currentDiscount,currentReward,currentMinimum){const discountPercent=Number(prompt('Скидка по умолчанию, %:',String(currentDiscount)));if(!Number.isFinite(discountPercent)||discountPercent<0||discountPercent>100)return;const rewardPercent=Number(prompt('Вознаграждение, %:',String(currentReward)));if(!Number.isFinite(rewardPercent)||rewardPercent<0||rewardPercent>50)return;const minimumRub=Number(prompt('Минимальная сумма заявки на выплату, ₽:',String((currentMinimum||100)/100)));if(!Number.isFinite(minimumRub)||minimumRub<1)return;try{await api('/api/admin/partners/'+id,{method:'PATCH',body:{discountPercent,rewardPercent,payoutMinimum:Math.round(minimumRub*100)}});await loadPartnerAdmin();showToast('Условия партнёра обновлены');}catch(e){showToast('❌ '+e.message,'error');}}
async function partnerPromoStatus(partnerId,promoId,active){try{await api('/api/admin/partners/'+partnerId+'/promos/'+promoId,{method:'PATCH',body:{active}});await loadPartnerAdmin();}catch(e){showToast('❌ '+e.message,'error');}}
async function partnerLinkAccount(id){const accountEmail=prompt('Email зарегистрированного и подтверждённого аккаунта партнёра (пусто — отвязать):');if(accountEmail===null)return;try{await api('/api/admin/partners/'+id,{method:'PATCH',body:{accountEmail:accountEmail.trim()}});await loadPartnerAdmin();showToast('Аккаунт партнёра обновлён');}catch(e){showToast('❌ '+e.message,'error');}}
async function partnerStatus(id,status){try{await api('/api/admin/partners/'+id,{method:'PATCH',body:{status:status}});await loadPartnerAdmin();}catch(e){showToast('❌ '+e.message,'error');}}
async function partnerPromo(id){
 const code=prompt('Код промокода:');if(!code)return;const discount=Number(prompt('Скидка, %','10')||0);
 const expiresAt=prompt('Дата окончания (YYYY-MM-DD), пусто — без срока:','')||'';const maxUsesRaw=prompt('Максимум использований, пусто — без лимита:','')||'';
 try{await api('/api/admin/partners/'+id+'/promos',{method:'POST',body:{code,discountPercent:discount,expiresAt:expiresAt?expiresAt+'T23:59:59':null,maxUses:maxUsesRaw?Number(maxUsesRaw):null}});await loadPartnerAdmin();showToast('Промокод создан');}catch(e){showToast('❌ '+e.message,'error');}
}
async function partnerContest(id){
 const title=prompt('Название конкурса:');if(!title)return;const prize=prompt('Приз:','Сертификат Paw Art Studio')||'';
 try{await api('/api/admin/partners/'+id+'/contests',{method:'POST',body:{title:title,prize:prize}});await loadPartnerAdmin();}catch(e){showToast('❌ '+e.message,'error');}
}
async function partnerAd(id){
 const title=prompt('Название рекламного размещения:');if(!title)return;const targetUrl=prompt('HTTPS-ссылка:');if(!targetUrl)return;
 try{await api('/api/admin/partners/'+id+'/ads',{method:'POST',body:{title:title,targetUrl:targetUrl}});await loadPartnerAdmin();}catch(e){showToast('❌ '+e.message,'error');}
}
async function partnerCampaign(partnerId,kind,campaignId,active){try{await api('/api/admin/partners/'+partnerId+'/campaigns/'+kind+'/'+campaignId,{method:'PATCH',body:{active:active}});await loadPartnerAdmin();}catch(e){showToast('❌ '+e.message,'error');}}
async function partnerRefundProject(projectId){const reference=prompt('Номер/подтверждение фактического возврата клиенту:');if(!reference)return;const comment=prompt('Комментарий к возврату:','')||'';try{await api('/api/admin/projects/'+projectId+'/refund',{method:'POST',body:{reference,comment}});await loadPartnerAdmin();showToast('Возврат зафиксирован');}catch(e){showToast('❌ '+e.message,'error');}}
async function partnerConfirmPayment(projectId){const reference=prompt('Укажите подтверждение оплаты (номер перевода/платежа):');if(!reference)return;try{await api('/api/admin/projects/'+projectId+'/confirm-payment',{method:'POST',body:{reference}});await loadPartnerAdmin();showToast('Оплата заказа подтверждена');}catch(e){showToast('❌ '+e.message,'error');}}
async function partnerLedgerAction(id,action){try{await api('/api/admin/partner-ledger/'+id+'/'+action,{method:'POST',body:{}});await loadPartnerAdmin();}catch(e){showToast('❌ '+e.message,'error');}}
async function partnerPayoutCreate(id){
 const amountRub=Number(prompt('Сумма подтверждённого вознаграждения к выплате, ₽:','')||0);if(!amountRub)return;
 const paymentDetails=prompt('Реквизиты партнёра (полученные напрямую):');if(!paymentDetails)return;
 try{await api('/api/admin/partners/'+id+'/payouts',{method:'POST',body:{amountRub:amountRub,paymentDetails:paymentDetails}});showToast('Заявка на выплату зарегистрирована');await loadPartnerAdmin();}
 catch(e){showToast('❌ '+e.message,'error');}
}
async function partnerPayoutAction(id,status){
 if(status==='paid'&&prompt('Подтвердите фактический перевод. Введите ПЕРЕВЕДЕНО:')!=='ПЕРЕВЕДЕНО')return;
 const comment=prompt('Комментарий:','');if(comment===null)return;
 try{await api('/api/admin/partner-payouts/'+id,{method:'PATCH',body:{status:status,comment:comment}});await loadPartnerAdmin();}catch(e){showToast('❌ '+e.message,'error');}
}
function renderPartnerAdmin(){
 const d=partnerAdminData||{},box=document.getElementById('partnersAdminList'),extra=document.getElementById('partnerExtras'),ledger=document.getElementById('partnerLedger');
 if(box)box.innerHTML=(d.partners||[]).map(p=>{
  const next=p.status==='active'?'paused':'active',label=p.status==='active'?'Приостановить':'Активировать';
  return '<article class="request-card" style="margin:12px 0"><b>'+escapeHtml(p.name)+'</b> · '+escapeHtml(p.status)+
   '<p>Код: <b>'+escapeHtml(p.referralCode)+'</b> · Скидка '+p.discountPercent+'% · Вознаграждение '+p.rewardPercent+'% · Аккаунт: '+(p.partnerUserId?'#'+p.partnerUserId:'не привязан')+'</p>'+
   '<p>Переходы: '+p.clicks+' · Регистрации: '+p.registrations+' · Заказы: '+p.orders+' · Оплачено: '+p.paidOrders+' · Конверсия: '+p.conversionPercent+'%</p>'+
   '<p>Доступно к выплате: '+formatMoney(p.available)+' · Ожидает: '+formatMoney(p.pending)+' · Выплачено: '+formatMoney(p.paid)+'</p>'+
   '<p><code>'+location.origin+'/?ref='+encodeURIComponent(p.referralCode)+'</code></p>'+
   '<div class="request-actions"><button class="admin-act-btn" onclick="partnerLinkAccount('+p.id+')">Привязать аккаунт</button><button class="admin-act-btn" onclick="partnerTerms('+p.id+','+p.discountPercent+','+p.rewardPercent+','+(p.payoutMinimum||100)+')">Условия</button><button class="admin-act-btn" onclick="partnerPromo('+p.id+')">Промокод</button>'+
   '<button class="admin-act-btn" onclick="partnerContest('+p.id+')">Конкурс</button><button class="admin-act-btn" onclick="partnerAd('+p.id+')">Реклама</button>'+'<button class="admin-act-btn" onclick="partnerPayoutCreate('+p.id+')">Заявка на выплату</button>'+
   '<button class="admin-act-btn" onclick="partnerStatus('+p.id+',\''+next+'\')">'+label+'</button></div></article>';
 }).join('')||'<p class="admin-empty">Партнёров пока нет.</p>';
 if(extra)extra.innerHTML='<h5>Промокоды</h5>'+((d.promos||[]).map(x=>'<p>'+escapeHtml(x.code)+' · '+escapeHtml(x.partner_name)+' · '+x.discount+'% · '+(x.active?'активен':'выключен')+' · использовано '+x.uses+(x.max_uses?' / '+x.max_uses:'')+(x.expires_at?' · до '+new Date(x.expires_at).toLocaleDateString('ru-RU'):'')+' <button class="admin-act-btn" onclick="partnerPromoStatus('+x.partner_id+','+x.id+','+(x.active?'false':'true')+')">'+(x.active?'Выключить':'Включить')+'</button></p>').join('')||'<p>Нет промокодов.</p>')+
  '<h5>Конкурсы</h5>'+((d.contests||[]).map(x=>'<p>'+escapeHtml(x.title)+' · '+escapeHtml(x.partner_name)+' · '+escapeHtml(x.status)+' <button class="admin-act-btn" onclick="partnerCampaign('+x.partner_id+',\'contests\','+x.id+','+(x.status==='active'?'false':'true')+')">'+(x.status==='active'?'Скрыть':'Опубликовать')+'</button></p>').join('')||'<p>Нет конкурсов.</p>')+
  '<h5>Реклама</h5>'+((d.ads||[]).map(x=>'<p>'+escapeHtml(x.title)+' · '+escapeHtml(x.partner_name)+' · '+(x.active?'активно':'выключено')+' · <a href="'+escapeHtml(x.target_url)+'" target="_blank" rel="noopener">ссылка</a> <button class="admin-act-btn" onclick="partnerCampaign('+x.partner_id+',\'ads\','+x.id+','+(x.active?'false':'true')+')">'+(x.active?'Скрыть':'Опубликовать')+'</button></p>').join('')||'<p>Нет размещений.</p>')+
  '<h5>Заявки на выплаты</h5>'+((d.payouts||[]).map(x=>'<div class="request-card">'+escapeHtml(x.partner_name)+' · '+formatMoney(x.amount)+' · '+escapeHtml(x.status)+'<p>'+escapeHtml(x.payment_details)+'</p>'+
   (x.status==='pending'?'<button class="admin-act-btn" onclick="partnerPayoutAction('+x.id+',\'approved\')">Одобрить</button> <button class="admin-act-btn danger" onclick="partnerPayoutAction('+x.id+',\'rejected\')">Отклонить</button>':'')+
   (x.status==='approved'?'<button class="admin-act-btn" onclick="partnerPayoutAction('+x.id+',\'paid\')">Отметить выплаченным</button> <button class="admin-act-btn danger" onclick="partnerPayoutAction('+x.id+',\'rejected\')">Отменить заявку</button>':'')+'</div>').join('')||'<p>Заявок нет.</p>');
 if(ledger)ledger.innerHTML=(d.ledger||[]).map(x=>'<div class="request-card"><b>'+escapeHtml(x.partner_name)+'</b> · '+formatMoney(x.reward_amount)+' · '+escapeHtml(x.status)+
  '<p>Заказ #'+x.project_id+' · Клиент: '+escapeHtml(x.customer_name||'—')+'</p>'+
  (x.status==='pending'&&!x.payment_verified_at?'<button class="admin-act-btn" onclick="partnerConfirmPayment('+x.project_id+')">Подтвердить оплату</button>':'')+
  (x.status==='pending'&&x.payment_verified_at?'<button class="admin-act-btn" onclick="partnerLedgerAction('+x.id+',\'approve\')">Одобрить начисление</button>':'')+
  (x.project_payment_status==='refund_required'?'<button class="admin-act-btn danger" onclick="partnerRefundProject('+x.project_id+')">Подтвердить возврат</button>':'')+
  (x.status==='approved'?'<span class="wd-date">К выплате через заявку партнёра</span>':'')+'</div>').join('')||'<p>Начислений пока нет.</p>';
}
async function loadPublicPartners(){
 const box=document.getElementById('partnersGrid');if(!box)return;
 try{const d=await fetch('/api/partners').then(r=>r.json());box.innerHTML=(d.partners||[]).map(p=>'<article class="service-card visible" style="opacity:1;transform:none"><div class="service-icon"><i class="fas fa-handshake"></i></div><h3>'+escapeHtml(p.name)+'</h3><p>'+escapeHtml(p.description||'Официальный партнёр Paw Art Studio')+'</p>'+
 (p.contests||[]).map(c=>'<p class="wd-date">🎉 '+escapeHtml(c.title)+' · '+escapeHtml(c.prize||'Совместный конкурс')+'</p>').join('')+
 (p.ads||[]).map(a=>'<p class="wd-date">📢 <a href="'+escapeHtml(a.target_url)+'" target="_blank" rel="noopener">'+escapeHtml(a.title)+'</a></p>').join('')+'</article>').join('')||'<p class="empty-state small">Скоро здесь появятся наши партнёры.</p>';}
 catch(e){box.textContent='Не удалось загрузить партнёров.';}
}

/* INIT */
async function init() {
    // Реферальный трекинг
    const urlRef = new URLSearchParams(location.search).get('ref');
    const ref = getRefFromUrl();
    if (urlRef && ref) {
        localStorage.removeItem('paw_partner_token');
        partnerAttributionPromise = fetch('/api/referrals/click/' + encodeURIComponent(ref)).then(r => r.ok ? r.json() : null)
          .then(data => { if (data?.partnerToken) localStorage.setItem('paw_partner_token', data.partnerToken); })
          .catch(() => null);
        localStorage.setItem('paw_ref', ref);
        const cleanReferralUrl=new URL(location.href);cleanReferralUrl.searchParams.delete('ref');history.replaceState({},'',cleanReferralUrl.pathname+cleanReferralUrl.search+cleanReferralUrl.hash);
    }
    await loadPublicPartners();
    await loadAndApplyContent();
    await fetchMe();
    const paymentParams=new URLSearchParams(location.search);
    if(paymentParams.get('projectPayment')==='success'){
        const paidProjectId=Number(paymentParams.get('projectId'));
        if(Number.isSafeInteger(paidProjectId)&&paidProjectId>0&&state.user){
            try{
                let result=null;
                for(let attempt=0;attempt<6;attempt++){
                    result=await api('/api/projects/'+paidProjectId);
                    if(result.project?.payment_status!=='pending')break;
                    await new Promise(resolve=>setTimeout(resolve,1200));
                }
                if(result.project?.payment_status==='paid')showToast('Оплата заказа подтверждена ЮKassa');
                else if(result.project?.payment_status==='refund_required')showToast('Платёж получен, но заказ отменён. Администратор должен оформить возврат.','error');
                else showToast('Платёж обрабатывается. Статус заказа можно проверить в личном кабинете.');
                if(result.project){state.currentProject=normalizeProject(result.project);renderProjectDetail(state.currentProject);document.getElementById('projectDetailModal')?.classList.add('open');document.body.style.overflow='hidden';}
            }catch(e){showToast('Не удалось проверить статус оплаты: '+e.message,'error');}
        }else showToast('Возврат из ЮKassa выполнен. Войдите в аккаунт, чтобы проверить заказ.');
        paymentParams.delete('projectPayment');paymentParams.delete('projectId');
        const suffix=paymentParams.toString();
        history.replaceState({},'',location.pathname+(suffix?'?'+suffix:'')+location.hash);
    }
    if (!state.user) { await loadProjects(); await loadAllPortfolio(); }
    setupScrollObservers();
    setTimeout(onScroll, 200);
    console.log('🐾 Paw Art Studio v3.8 (hybrid) ready');
}
init();

// Публикуем обработчики админ-панели в window: кнопки создаются динамически и используют inline-обработчики.
Object.assign(window, {
    openAdminPanel,
    closeAdminPanel,
    switchAdminTab,
    openAdminUsersFromStats,
    approveWithdrawal,
    rejectWithdrawal,
    approveRequest,
    rejectRequest,
    adminSetRole,
    adminAdjustBalance,
    adminZeroBalance,
    openUserFull,
    switchUserTab,
    openContactRequest,
    setContactRequestStatus,
    archiveContactRequest,
    filterAdminTransactions,
    toggleTransactionExcluded,
    createPartner,
    partnerTerms,
    partnerLinkAccount,
    partnerStatus,
    partnerPromo,
    partnerContest,
    partnerAd,
    partnerPromoStatus,
    partnerCampaign,
    partnerRefundProject,
    partnerConfirmPayment,
    partnerLedgerAction,
    partnerPayoutCreate,
    partnerPayoutAction
});
