// Vidya ERP — shell, router, global actions and PWA wiring.
//   #/                 sign-in for the active school (school-branded)
//   #/schools          choose a school on this device
//   #/<portal>/<view>  a school portal (admin, school, teacher, student, parent)
//   #/vidya/<view>     Vrishank Ventures platform console (separate from any school)
import { verifyCard } from './exams.js';
import './ops.js'; // registers the phase-2 modules before any school loads
import { CERT_LABEL } from './ops.js';
import { T } from './attn.js';
import './finance.js'; // ledger postings, receipt numbers, fee reminders
import './workflow.js'; // approval chains
import './comms.js'; // channels, PTMs, grievances, broadcasts, surveys, chat
import './academic.js'; // years, calendar, subjects, bells, timetable publishing
import './admissions.js'; // pipeline, offers, seats, documents, gate
import { renderApply, renderTrack } from './portals/publicadm.js';
import { emergencyBanner, comActions } from './portals/comui.js';
import { load, S, commit, subscribe, USERS, SCHOOL, AY, A, resetDemo, me, currentUser, can, holdersOfRole, STAFF_PORTALS, useState, classOfSection } from './store.js';
import { loadPlatform, onPlatformChange, activeTenant, setActive, P, VENDOR, setPlatformState, onboard } from './platform.js';
import { server, detectServer, fetchMe, fetchPlatform, loadSchool, routeActionsToServer, openStream, portalOf, login as apiLogin, signupSchool, signupUser, requestOtp, verifyOtp, logout as apiLogout, changePassword, errMsg, verifyCode, verifyIdCard, mfaVerify, mfaSetup, mfaEnable, mfaDisable, flushPunches } from './api.js';
import { ask, ui, hooks, icon, esc, avatar, ago, toast, openModal, closeModal, modalHead, chip, pwField } from './ui.js';
import { schoolLockup, schoolMark, vendorLockup } from './brand.js';
import { consoleNav, consoleActions } from './vendor/console.js';
import admin from './portals/admin.js';
import school from './portals/school.js';
import teacher from './portals/teacher.js';
import student from './portals/student.js';
import parent from './portals/parent.js';
import { boardById, BOARDS } from './boards.js';
import { openIdCard, idCardPng } from './portals/shared.js';
const PORTALS = { admin, school, teacher, student, parent };
const DESC = {
    admin: 'School governance: modules, roles, geo-fences, board packs, workflows and audit.',
    school: 'Daily operations: admissions, attendance, HRMS and payroll, fees.',
    teacher: 'Geo-fenced punch, class attendance, homework, marks and leave.',
    student: 'Timetable, homework, results, attendance and library.',
    parent: 'Alerts, fee payment, report cards, leave, bus tracking and PTM.',
};
const THEME_KEY = 'vidya-theme';
// Start: talk to the Vidya ERP server when it served this page, otherwise run the on-device demo.
let bootError = '';
let liveOk = false;
if (await detectServer()) {
    const u = await fetchMe();
    if (u?.kind === 'platform')
        setPlatformState(await fetchPlatform());
    else if (u) {
        try {
            const d = await loadSchool();
            setPlatformState({ v: 1, tenants: [d.tenant], plans: [], active: d.tenant.tenantId, audit: [] });
            useState(d.state, d.tenant, d.state.session);
            routeActionsToServer();
            openStream(ok => { liveOk = ok; });
        }
        catch (e) {
            bootError = errMsg(e);
        }
    }
}
else {
    loadPlatform();
    load(activeTenant());
    // on-device demo: run due jobs (cut-off absences, forgotten punch-outs, retention) now and every minute
    const runJobs = () => { if (S.session)
        T.runDueJobs(); };
    setTimeout(runJobs, 1500);
    setInterval(runJobs, 60_000);
}
// server mode: punches taken offline are sent when the phone is back online
if (server.on) {
    const flush = () => { if (server.user?.kind === 'staff')
        flushPunches(A.punch); };
    window.addEventListener('online', flush);
    setTimeout(flush, 2500);
}
let theme = localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
applyTheme();
let route = parseHash();
let deferredPrompt = null;
function applyTheme() {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'light' ? '#f3f2ed' : '#0d0d0d');
}
function parseHash() {
    const [portal = '', view = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    return { portal, view, rest };
}
const isPortal = (p) => p in PORTALS;
export function navFor(Pt) {
    if (Pt.id === 'admin')
        return Pt.nav.filter(n => !n.serverOnly || server.on);
    return Pt.nav.filter(n => (!n.module || (S.modules[n.module]?.on && S.modules[n.module].portals[Pt.id] !== false)) && allowed(Pt.id, n));
}
/** School menus need view rights on their module; any item can name a stricter "module:action". */
function allowed(portal, n) {
    const need = n.perm ?? (portal === 'school' ? n.module : undefined);
    if (!need)
        return true;
    const [mod, act = 'view'] = need.split(':');
    return can(mod, act);
}
function setBranding(vendor) {
    document.title = vendor ? `${VENDOR.name} · ${VENDOR.product}` : `${SCHOOL.name} · Vidya ERP`;
    document.querySelector('meta[name=apple-mobile-web-app-title]')?.setAttribute('content', vendor ? VENDOR.product : SCHOOL.short);
}
// ---------- render ----------
const root = document.getElementById('app');
let lastKey = '';
const themeBtn = () => `<button class="icon-btn" data-act="theme" aria-label="Toggle theme">${icon(theme === 'light' ? 'moon' : 'sun', 18)}</button>`;
/** Public check for a printed certificate's code — works without signing in. */
function renderVerify(code) {
    closeModal();
    document.documentElement.dataset.portal = 'login';
    setBranding(false);
    const shell = (body) => `<div class="login"><div class="login-card stack" style="max-width:440px">${body}<a class="btn ghost sm" href="#/" style="width:max-content">${icon('chevL', 14)} Back</a></div></div>`;
    const show = (r) => {
        root.innerHTML = shell(r.error ? `<span class="chip warn" style="width:max-content">${icon('clock', 14)} Try again</span><h1 style="margin:0">Couldn’t check right now</h1><p class="small muted" style="margin:0">${esc(r.error)}</p>`
            : r.valid
                ? `<span class="chip ok" style="width:max-content">${icon('checkCircle', 14)} Genuine document</span><h1 style="margin:0">${esc(r.kind ?? '')}</h1>
        <dl class="kv"><dt>Number</dt><dd>${esc(r.no ?? '')}</dd><dt>Student</dt><dd>${esc(r.student ?? '')}</dd><dt>Class</dt><dd>${esc(r.className ?? '')}</dd><dt>School</dt><dd>${esc(r.school ?? '')}</dd><dt>Issued</dt><dd>${r.issuedAt ? new Date(r.issuedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</dd>${r.result ? `<dt>Result</dt><dd>${esc(r.result)}</dd>` : ''}${r.fingerprint ? `<dt>Fingerprint</dt><dd class="mono">${esc(r.fingerprint)}</dd>` : ''}</dl>${r.fingerprint ? '<p class="tiny faint" style="margin:0">The fingerprint printed on the card must match this one.</p>' : ''}`
                : `<span class="chip bad" style="width:max-content">${icon('x', 14)} Not found</span><h1 style="margin:0">No document matches this code</h1><p class="small muted" style="margin:0">Check the code printed at the foot of the certificate, or contact the school office. Code: <b>${esc(code)}</b></p>`);
    };
    root.innerHTML = shell('<p class="muted">Checking…</p>');
    if (server.on) {
        verifyCode(code).then(show, e => show({ valid: false, error: errMsg(e) }));
        return;
    }
    const c = (S.certificates || []).find(x => x.code === code && x.status === 'issued');
    const st = c && S.students.find(x => x.id === c.sid);
    const card = verifyCard(code);
    show(c && st ? { valid: true, school: SCHOOL.name, kind: CERT_LABEL[c.kind], no: c.no, student: st.name, className: classOfSection(st.sec)?.name ?? st.sec, issuedAt: c.issuedAt } : card.valid ? { ...card, school: SCHOOL.name } : { valid: false });
}
const VIDYA_PASSCODE = 'vrishank2026';
const platformUnlocked = () => { try {
    return sessionStorage.getItem('vidyaUnlocked') === '1';
}
catch {
    return false;
} };
function renderIdCardVerify(token) {
    closeModal();
    document.documentElement.dataset.portal = 'login';
    setBranding(false);
    const shell = (body) => `<div class="login"><div class="login-card stack" style="max-width:440px">${body}<a class="btn ghost sm" href="#/" style="width:max-content">${icon('chevL', 14)} Back</a></div></div>`;
    const show = (r) => {
        root.innerHTML = shell(r.error ? `<span class="chip warn" style="width:max-content">${icon('clock', 14)} Try again</span><h1 style="margin:0">Couldn\u2019t check right now</h1><p class="small muted" style="margin:0">${esc(r.error)}</p>`
            : r.valid
                ? `<span class="chip ok" style="width:max-content">${icon('checkCircle', 14)} Genuine ID card</span><h1 style="margin:0">${esc(r.name ?? '')}</h1>
        <dl class="kv"><dt>Card</dt><dd>${esc(r.kind ?? '')}</dd><dt>${r.kind && r.kind.startsWith('Student') ? 'Class' : 'Role'}</dt><dd>${esc(r.role ?? '\u2014')}</dd><dt>ID number</dt><dd class="mono">${esc(r.idNo ?? '')}</dd><dt>School</dt><dd>${esc(r.school ?? '')}${r.city ? ', ' + esc(r.city) : ''}</dd><dt>Valid for</dt><dd>${esc(r.validTill ?? '')}</dd></dl><p class="tiny faint" style="margin:0">This confirms the person holds a current card issued by the school. No contact details are shown here.</p>`
                : `<span class="chip bad" style="width:max-content">${icon('x', 14)} Not found</span><h1 style="margin:0">No ID card matches this code</h1><p class="small muted" style="margin:0">The card may have been reissued or is from a different school\u2019s system. Contact the school office.</p>`);
    };
    root.innerHTML = shell('<p class="muted">Checking\u2026</p>');
    if (server.on) {
        verifyIdCard(token).then(show, e => show({ valid: false, error: errMsg(e) }));
        return;
    }
    // on-device demo: decode and read local records when this school is the one loaded
    try {
        const [tenant, kind, id] = atob(token.replace(/-/g, '+').replace(/_/g, '/')).split('|');
        if (SCHOOL.tenantId !== tenant)
            return show({ valid: false });
        if (kind === 'staff') {
            const st = S.staff.find(x => x.id === id && !x.left);
            return show(st ? { valid: true, school: SCHOOL.name, city: SCHOOL.city, kind: 'Staff identity card', name: st.name, role: st.desig, idNo: id.replace(/^stf_/, '').slice(0, 8).toUpperCase(), validTill: `AY ${AY}` } : { valid: false });
        }
        const s = S.students.find(x => x.id === id && !x.left);
        return show(s ? { valid: true, school: SCHOOL.name, city: SCHOOL.city, kind: 'Student identity card', name: s.name, role: `Class ${s.sec}`, idNo: s.adm, validTill: `AY ${AY}` } : { valid: false });
    }
    catch {
        show({ valid: false });
    }
}
function render() {
    const r = route.portal;
    if (r === 'verify')
        return renderVerify(route.view);
    if (r === 'idcard')
        return renderIdCardVerify(route.view);
    if (r === 'signin' && !server.on) {
        closeModal();
        document.documentElement.dataset.portal = 'login';
        setBranding(false);
        root.innerHTML = signinRoleView(route.view, route.rest[0]);
        return;
    }
    if (r === 'apply' || r === 'track') {
        closeModal();
        document.documentElement.dataset.portal = 'login';
        setBranding(false);
        if (r === 'apply')
            renderApply(root, route.view);
        else
            renderTrack(root, route.view, route.rest[0] ?? '');
        return;
    }
    if (r === 'signup') {
        closeModal();
        document.documentElement.dataset.portal = 'login';
        setBranding(true);
        root.innerHTML = signupView();
        return;
    }
    if (r === 's') {
        if (route.rest[0] === 'join') {
            renderJoin(route.view);
            return;
        }
        renderSchoolEntry(route.view);
        return;
    }
    // The Vrishank Ventures platform lives on its own URL, kept apart from every school's super-admin.
    if (r === 'platform') {
        location.hash = `#/vidya${route.view ? '/' + route.view : ''}`;
        return;
    }
    const isVidya = r === 'vidya';
    if (server.on) {
        const u = server.user;
        document.documentElement.dataset.portal = 'login';
        if (!u) {
            setBranding(true);
            root.innerHTML = serverSignInView(isVidya ? 'platform' : undefined);
            return;
        }
        if (u.mustChangePassword) {
            root.innerHTML = changePasswordView(true);
            return;
        }
        if (u.mfaRequired && !u.mfaOn) {
            root.innerHTML = mfaSetupView(true);
            return;
        }
        if (bootError) {
            root.innerHTML = errorPage(bootError);
            return;
        }
        const home = portalOf(u, u.kind === 'platform' ? null : S);
        const homeUrl = home === 'platform' ? 'vidya' : home;
        if (r !== home && r !== homeUrl) {
            location.hash = `#/${homeUrl}`;
            return;
        }
        if (home === 'platform')
            return renderConsole();
    }
    if (isVidya) {
        closeModal();
        document.documentElement.dataset.portal = 'login';
        setBranding(true);
        if (!platformUnlocked()) {
            root.innerHTML = platformGateView();
            return;
        }
        return renderConsole();
    }
    if (r === 'schools') {
        setBranding(false);
        document.documentElement.dataset.portal = 'login';
        root.innerHTML = schoolsView();
        return;
    }
    setBranding(false);
    if (!isPortal(r)) {
        document.documentElement.dataset.portal = 'login';
        root.innerHTML = signInView();
        return;
    }
    if (activeTenant().status === 'suspended') {
        root.innerHTML = suspendedView();
        return;
    }
    const Pt = PORTALS[r];
    if (S.session?.portal !== Pt.id)
        S.session = { portal: Pt.id, at: Date.now() };
    document.documentElement.dataset.portal = Pt.id;
    const nav = navFor(Pt);
    const cur = nav.find(n => n.id === route.view) || nav[0];
    const u = currentUser();
    const unread = S.notifications.filter(n => n.to === u.id && !n.read).length;
    const ctx = { rest: route.rest, portal: Pt.id };
    let body;
    try {
        body = cur.view(ctx);
    }
    catch (err) {
        console.error(err);
        body = errorCard(err);
    }
    root.innerHTML = shell({
        base: Pt.id, nav, cur: cur.id, counts: Pt.counts ? Pt.counts() : {}, body, title: cur.label,
        subtitle: `${Pt.label} portal`, brand: schoolLockup(SCHOOL), mobileBrand: schoolLockup(SCHOOL, { size: 28 }),
        section: `${Pt.label} portal`,
        user: `<div class="user-card">${avatar(u.name, 32)}<div class="grow"><b>${esc(u.name)}</b><span>${esc(u.role)}</span></div><button class="icon-btn" data-act="switch" title="Switch portal" aria-label="Switch portal">${icon('refresh', 16)}</button></div>`,
        actions: `${themeBtn()}<button class="icon-btn" data-act="notifs" aria-label="Notifications">${icon('bell', 18)}${unread ? `<span class="badge">${unread > 99 ? '99+' : unread}</span>` : ''}</button><button class="icon-btn only-sm" data-act="switch" aria-label="Switch portal">${avatar(u.name, 28)}</button>`,
    });
    Pt.after?.(ctx);
}
function renderConsole() {
    setBranding(true);
    document.documentElement.dataset.portal = 'platform';
    const cur = consoleNav.find(n => n.id === route.view) || consoleNav[0];
    let body;
    try {
        body = cur.view();
    }
    catch (err) {
        console.error(err);
        body = errorCard(err);
    }
    root.innerHTML = shell({
        base: 'vidya', nav: consoleNav, cur: cur.id, counts: {}, body, title: cur.label, subtitle: VENDOR.name,
        brand: vendorLockup(), mobileBrand: vendorLockup(28), section: 'Platform console',
        user: `<div class="user-card">${avatar('Platform Admin', 32)}<div class="grow"><b>Platform Admin</b><span>${esc(VENDOR.name)}</span></div><a class="icon-btn" href="#/schools" title="Exit console" aria-label="Exit console">${icon('logout', 16)}</a></div>`,
        actions: `${themeBtn()}<a class="icon-btn only-sm" href="#/schools" aria-label="Exit console">${icon('logout', 18)}</a>`,
    });
}
function shell(o) {
    const key = o.base + '/' + o.cur;
    const enter = key !== lastKey;
    lastKey = key;
    const link = (n) => `<a href="#/${o.base}/${n.id}" class="${n.id === o.cur ? 'active' : ''}" ${n.id === o.cur ? 'aria-current="page"' : ''}>${icon(n.icon, 18)}<span>${esc(n.label)}</span>${o.counts[n.id] ? `<span class="count">${o.counts[n.id]}</span>` : ''}</a>`;
    const groups = [];
    o.nav.forEach(n => { const g = n.group || ''; let grp = groups.find(x => x.g === g); if (!grp)
        groups.push(grp = { g, items: [] }); grp.items.push(n); });
    const bottom = o.nav.slice(0, 4);
    const curInBottom = bottom.some(n => n.id === o.cur);
    return `
  <div class="shell">
    <aside class="sidebar" aria-label="Main navigation">
      ${o.brand}
      <div class="portal-pill">${esc(o.section)}</div>
      <nav class="nav">${groups.map(g => `${g.g ? `<div class="nav-label">${esc(g.g)}</div>` : ''}${g.items.map(link).join('')}`).join('')}</nav>
      <div class="side-foot">${o.user}</div>
    </aside>
    <main class="main">
      <header class="topbar">
        <div class="only-sm grow" style="min-width:0">${o.mobileBrand}</div>
        <div class="title grow hide-sm"><b>${esc(o.title)}</b><span>${esc(o.subtitle)}</span></div>
        ${deferredPrompt ? `<button class="btn sm hide-sm" data-act="install">${icon('install', 16)} Install</button><button class="icon-btn only-sm" data-act="install" aria-label="Install app">${icon('install', 18)}</button>` : ''}
        ${o.actions}
      </header>
      ${navigator.onLine ? '' : `<div class="notice warn">${icon('wifi', 16)}<div>You are offline. Changes are saved on this device.</div></div>`}
      ${o.base !== 'platform' && o.base !== 'vidya' ? emergencyBanner() : ''}
      <section class="view ${enter ? 'enter' : ''}" id="view">${o.body}</section>
    </main>
    <nav class="bottomnav" aria-label="Quick navigation">
      ${bottom.map(n => `<a href="#/${o.base}/${n.id}" class="${n.id === o.cur ? 'active' : ''}">${icon(n.icon, 20)}<span>${esc(n.short || n.label)}</span></a>`).join('')}
      ${o.nav.length > 4 ? `<button data-act="more" class="${curInBottom ? '' : 'active'}">${icon('grid', 20)}<span>More</span></button>` : ''}
    </nav>
  </div>`;
}
const errorCard = (err) => `<div class="card"><h3>Something went wrong</h3><p class="muted">${esc(err instanceof Error ? err.message : String(err))}</p></div>`;
function roleModuleLabels(perms) {
    return Object.entries(perms).filter(([, a]) => a.length).map(([m]) => S.modules[m]?.label ?? m);
}
function chooserGroups() {
    const roleRows = (portal) => S.roles.filter(r => STAFF_PORTALS[r.portal] === portal).map(r => {
        const h = holdersOfRole(r.id)[0];
        const mods = roleModuleLabels(r.perms);
        return { key: `role/${r.id}`, icon: PORTALS[portal].icon, title: r.name, desc: mods.length ? mods.slice(0, 4).join(', ') + (mods.length > 4 ? ` +${mods.length - 4} more` : '') : 'No module access yet', name: h ? h.name : 'Not assigned', disabled: !h };
    });
    return [
        { label: 'Administration', rows: [{ key: 'admin', icon: PORTALS.admin.icon, title: 'Administrator', desc: DESC.admin, name: USERS.admin.name }] },
        { label: 'School office', rows: roleRows('school') },
        { label: 'Teachers', rows: roleRows('teacher') },
        { label: 'Students & parents', rows: [
                { key: 'student', icon: PORTALS.student.icon, title: 'Student', desc: DESC.student, name: USERS.student.name },
                { key: 'parent', icon: PORTALS.parent.icon, title: 'Parent / guardian', desc: DESC.parent, name: USERS.parent.name },
            ] },
    ].filter(g => g.rows.length);
}
function signInView() {
    const t = activeTenant();
    return `<div class="login"><div class="login-wrap">
    <header class="login-head"><a class="btn ghost sm" href="#/schools">${icon('chevL', 14)} All schools</a>
      <div class="row">${deferredPrompt ? `<button class="btn sm" data-act="install">${icon('install', 16)} Install</button>` : ''}${themeBtn()}</div></header>
    <section class="login-intro">
      ${schoolLockup(SCHOOL, { size: 56, cls: 'lg' })}
      <div class="school-meta">${esc(SCHOOL.city)}${SCHOOL.state ? ', ' + esc(SCHOOL.state) : ''} · ${esc(boardById(SCHOOL.board).short)} · AY ${AY}${t.status === 'trial' ? ` · ${chip('Trial', 'info')}` : ''}</div>
    </section>
    <section><div class="row between" style="margin-bottom:4px;align-items:baseline"><h1 style="font-size:16px;line-height:24px;margin:0">Choose your role to sign in</h1><a class="small" href="#/s/${t.tenantId}/join">New parent or student?</a></div>
    <p class="small muted" style="margin:0 0 8px">Each role has its own sign-in page.</p>
    ${chooserGroups().map(g => `<div class="nav-label" style="margin:16px 0 8px">${esc(g.label)}</div>
      <div class="portal-list">${g.rows.map(r => `<a class="portal-row" href="#/signin/${r.key}" ${r.disabled ? 'aria-disabled="true" style="opacity:.55;pointer-events:none"' : ''}>
        <span class="portal-ic">${icon(r.icon, 18)}</span>
        <span class="grow"><b>${esc(r.title)}</b><span>${esc(r.desc)}</span></span>
        <span class="who hide-sm">${esc(r.name)}</span>${icon('chev', 16)}</a>`).join('')}</div>`).join('')}
    </section>
    <footer class="login-foot"><span class="powered"><b>Vidya ERP</b> by ${esc(VENDOR.name)} · demo sign-in, no password</span><button class="btn ghost sm" data-act="reset">${icon('refresh', 14)} Reset demo data</button></footer>
  </div></div>`;
}
/** A dedicated sign-in page for one role (#/signin/<key>). */
function signinRoleView(view, roleId) {
    const t = activeTenant();
    const frame = (title, sub, body, join = false) => `<div class="login"><div class="login-wrap" style="width:min(460px,100%)">
    <header class="login-head"><a class="btn ghost sm" href="#/">${icon('chevL', 14)} All roles</a><div class="row">${themeBtn()}</div></header>
    <section class="login-intro">${schoolLockup(SCHOOL, { size: 52, cls: 'lg' })}<h1 style="margin-top:14px">${esc(title)}</h1><p class="muted">${esc(sub)}</p></section>
    ${body}
    <footer class="login-foot"><span class="powered"><b>Vidya ERP</b> by ${esc(VENDOR.name)} · demo sign-in, no password</span>${join ? `<a class="btn sm" href="#/s/${t.tenantId}/join">${icon('plus', 14)} New? Create a login</a>` : ''}</footer>
  </div></div>`;
    const btn = (portal, userId, label) => `<button class="btn primary block" data-act="login" data-p="${portal}" ${userId ? `data-u="${userId}"` : ''}>${esc(label)}</button>`;
    if (view === 'admin')
        return frame('Administrator', DESC.admin, `<div class="card stack">${btn('admin', undefined, `Sign in as ${USERS.admin.name}`)}</div>`);
    if (view === 'student')
        return frame('Student', DESC.student, `<div class="card stack">${btn('student', undefined, `Sign in as ${USERS.student.name}`)}</div>`, true);
    if (view === 'parent')
        return frame('Parent / guardian', DESC.parent, `<div class="card stack">${btn('parent', undefined, `Sign in as ${USERS.parent.name}`)}</div>`, true);
    const role = roleId ? S.roles.find(r => r.id === roleId) : undefined;
    if (!role || !STAFF_PORTALS[role.portal])
        return frame('Sign in', 'This role could not be found.', `<div class="card">${chip('Unknown role', 'warn')}<p class="small muted" style="margin:10px 0 0">Go back and pick a role from the list.</p></div>`);
    const portal = STAFF_PORTALS[role.portal];
    const holders = holdersOfRole(role.id);
    const mods = roleModuleLabels(role.perms);
    const body = `<div class="card stack">
    <div class="small muted">${mods.length ? `Modules: ${esc(mods.join(', '))}` : 'No module access configured yet.'}</div>
    ${holders.length ? holders.map(h => `<button class="btn primary block row between" data-act="login" data-p="${portal}" data-u="${h.id}"><span>${esc(h.name)}</span>${icon('chev', 16)}</button>`).join('')
        : `<div class="notice warn">${icon('alert', 16)}<div>No one holds this role yet. Assign a staff member in Admin → Roles &amp; access, or onboard them under Admin → Faculty.</div></div>`}
  </div>`;
    return frame(`${PORTALS[portal].label} · ${role.name}`, `Sign in to the ${PORTALS[portal].label.toLowerCase()} portal.`, body);
}
/** One row per role in Admin → Roles & access for the staff portals (held by a named person), plus Admin, Student and Parent. */
function signInRows() {
    const staffRows = (portal) => S.roles.filter(r => STAFF_PORTALS[r.portal] === portal).map((r) => {
        const h = holdersOfRole(r.id)[0];
        const mods = Object.entries(r.perms).filter(([, a]) => a.length).map(([m]) => S.modules[m]?.label ?? m);
        return h
            ? { portal, userId: h.id, title: `${PORTALS[portal].label} · ${r.name}`, desc: mods.length ? mods.slice(0, 5).join(', ') + (mods.length > 5 ? ` +${mods.length - 5} more` : '') : 'No permissions yet', name: h.name }
            : { portal, title: `${PORTALS[portal].label} · ${r.name}`, desc: 'No one holds this role yet — assign a staff member in Admin → Roles & access.', name: '', disabled: true };
    });
    return [
        { portal: 'admin', title: 'Admin', desc: DESC.admin, name: USERS.admin.name },
        ...staffRows('school'), ...staffRows('teacher'),
        { portal: 'student', title: 'Student', desc: DESC.student, name: USERS.student.name },
        { portal: 'parent', title: 'Parent', desc: DESC.parent, name: USERS.parent.name },
    ];
}
function schoolsView() {
    return `<div class="login"><div class="login-wrap">
    <header class="login-head"><div class="lockup"><span class="mark" style="width:32px;height:32px">${icon('cap', 18)}</span><div class="lockup-text"><b>Vidya ERP</b><span>by ${esc(VENDOR.name)}</span></div></div>${themeBtn()}</header>
    <section class="login-intro"><h1>Choose your school</h1><p class="muted">Each school has its own portals and its own data.</p></section>
    <section class="portal-list">
      ${P.tenants.map(t => `<button class="school-card" data-act="pickSchool" data-id="${t.tenantId}" ${t.status === 'suspended' ? 'disabled' : ''}>
        ${schoolMark(t, 40)}<span class="grow"><b style="display:block;font-size:15px;line-height:20px;font-weight:650">${esc(t.name)}</b><span class="small muted">${esc(t.city)}, ${esc(t.state)} · ${esc(t.board)}</span></span>
        ${t.status === 'active' ? '' : chip(t.status === 'trial' ? 'Trial' : 'Suspended', t.status === 'trial' ? 'info' : 'bad')}${icon('chev', 16)}</button>`).join('')}
    </section>
    <footer class="login-foot"><a class="btn sm primary" href="#/signup">${icon('plus', 14)} Sign up your school</a></footer>
  </div></div>`;
}
function suspendedView() {
    return `<div class="login"><div class="login-wrap"><section class="login-intro">${schoolLockup(SCHOOL, { size: 56, cls: 'lg' })}</section>
    <div class="notice bad">${icon('alert', 16)}<div><b>This school's subscription is suspended.</b> Please contact ${esc(VENDOR.name)} to restore access. Your data is kept safe.</div></div>
    <a class="btn" href="#/schools" style="width:max-content">${icon('chevL', 14)} All schools</a></div></div>`;
}
// ---------- server mode: sign-in, account, errors ----------
function serverSignInView(ctx) {
    const otp = ui.otpStep;
    const platform = ctx === 'platform';
    return `<div class="login"><div class="login-wrap" style="width:min(420px,100%)">
    <header class="login-head"><div class="lockup"><span class="mark" style="width:32px;height:32px">${icon(platform ? 'layers' : 'cap', 18)}</span><div class="lockup-text"><b>Vidya ERP</b><span>by ${esc(VENDOR.name)}</span></div></div>${themeBtn()}</header>
    <section class="login-intro"><h1>${platform ? 'Vrishank Ventures platform' : 'Sign in'}</h1><p class="muted">${platform ? 'Sign in to manage the schools on Vidya ERP.' : ctx ? `Signing in to ${esc(ctx)}.` : 'Use the login your school gave you.'}</p></section>
    ${ui.mfaStep ? `<form class="card stack" data-form="srvMfa"><p class="small muted" style="margin:0">Two-step sign-in is on for this account. Open your authenticator app and enter the 6-digit code for <b>Vidya ERP</b>.</p>
        <label class="field">Authenticator code<input class="input mono" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required autofocus></label>
        <button class="btn primary block">Verify and sign in</button><button type="button" class="btn ghost sm" data-act="ui" data-k="mfaStep" data-v="">Start again</button></form>` : `
    ${tabsHtml(ui.signInMode === 'otp' ? 'otp' : 'pw')}
    ${ui.signInMode === 'otp'
        ? (otp
            ? `<form class="card stack" data-form="srvOtpVerify"><input type="hidden" name="login" value="${esc(otp)}"><p class="small muted" style="margin:0">We sent a 6-digit code to the phone or email on <b>${esc(otp)}</b>.${ui.otpHint ? `<br><span class="tiny">${esc(ui.otpHint)}</span>` : ''}</p>
            <label class="field">Code<input class="input mono" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required autofocus></label>
            <button class="btn primary block">Verify and sign in</button><button type="button" class="btn ghost sm" data-act="ui" data-k="otpStep" data-v="">Use a different login</button></form>`
            : `<form class="card stack" data-form="srvOtpSend"><label class="field">Login, mobile or email<input class="input" name="login" autocomplete="username" required autofocus></label><button class="btn primary block">Send code</button></form>`)
        : `<form class="card stack" data-form="srvLogin"><label class="field">Login<input class="input" name="login" autocomplete="username" required autofocus></label>
          ${pwField('Password', 'password', 'current-password')}
          <button class="btn primary block">Sign in</button></form>`}`}
    <footer class="login-foot"><span class="powered"><b>Vidya ERP</b> by ${esc(VENDOR.name)}</span>${platform ? `<a class="btn sm" href="#/signup">${icon('plus', 14)} Sign up your school</a>` : ctx ? `<a class="btn sm" href="#/s/${esc(ctx)}/join">${icon('plus', 14)} New parent or student?</a>` : ''}</footer>
  </div></div>`;
}
// School entry URL (#/s/<slug>): select that school, then show its sign-in.
function renderSchoolEntry(slug) {
    closeModal();
    document.documentElement.dataset.portal = 'login';
    if (server.on) {
        if (server.user) {
            location.hash = `#/${portalOf(server.user, server.user.kind === 'platform' ? null : S)}`;
            return;
        }
        setBranding(true);
        root.innerHTML = serverSignInView(slug);
        return;
    }
    const t = P.tenants.find(x => x.tenantId === slug);
    if (!t) {
        toast('That school link is not valid.', 'bad');
        location.hash = '#/schools';
        return;
    }
    if (activeTenant().tenantId !== t.tenantId) {
        setActive(t.tenantId);
        load(t);
    }
    setBranding(false);
    root.innerHTML = signInView();
}
// Public school self-signup (#/signup): create a school and start a free trial.
function signupView() {
    const boards = BOARDS.map(b => `<option value="${esc(b.id)}" ${b.id === 'CBSE' ? 'selected' : ''}>${esc(b.short)} — ${esc(b.name)}</option>`).join('');
    return `<div class="login"><div class="login-wrap" style="width:min(520px,100%)">
    <header class="login-head"><a class="btn ghost sm" href="#/schools">${icon('chevL', 14)} Back</a>${themeBtn()}</header>
    <section class="login-intro"><h1>Sign up your school</h1><p class="muted">Create your school on Vidya ERP and start a free 30-day trial. You become its administrator.</p></section>
    <form class="card stack" data-form="signup" autocomplete="off">
      <div class="form-grid">
        <label class="field full">School name<input class="input" name="name" required autofocus></label>
        <label class="field">Short name<input class="input" name="short" placeholder="e.g. GPS"></label>
        <label class="field">Board<select class="input" name="board">${boards}</select></label>
        <label class="field">City<input class="input" name="city" required></label>
        <label class="field">State / UT<input class="input" name="state" required></label>
      </div>
      <div style="height:1px;background:var(--line);margin:4px 0"></div>
      <div class="form-grid">
        <label class="field full">Your name (administrator)<input class="input" name="adminName" autocomplete="name" required></label>
        <label class="field">Email<input class="input" type="email" name="adminEmail" autocomplete="email" required></label>
        <label class="field">Mobile<input class="input" name="adminPhone" inputmode="tel" autocomplete="tel"></label>
      </div>
      ${pwField('Choose a password', 'password', 'new-password', 'required minlength="8"')}
      <p class="tiny faint" style="margin:0">At least 8 characters, with letters and a number.</p>
      <button class="btn primary block">Create school &amp; start trial</button>
    </form>
    <footer class="login-foot"><span class="powered">Already have an account? <a href="#/">Sign in</a></span></footer>
  </div></div>`;
}
// Parent/student self-registration (#/s/<slug>/join): verified by admission number + registered mobile.
function renderJoin(slug) {
    closeModal();
    document.documentElement.dataset.portal = 'login';
    if (server.on) {
        if (server.user) {
            location.hash = `#/${portalOf(server.user, server.user.kind === 'platform' ? null : S)}`;
            return;
        }
        setBranding(true);
        root.innerHTML = joinView(slug);
        return;
    }
    const t = P.tenants.find(x => x.tenantId === slug);
    if (!t) {
        toast('That school link is not valid.', 'bad');
        location.hash = '#/schools';
        return;
    }
    if (activeTenant().tenantId !== t.tenantId) {
        setActive(t.tenantId);
        load(t);
    }
    setBranding(false);
    root.innerHTML = joinView(slug);
}
function joinView(slug) {
    const name = server.on ? slug : (P.tenants.find(x => x.tenantId === slug)?.name ?? SCHOOL.name);
    return `<div class="login"><div class="login-wrap" style="width:min(440px,100%)">
    <header class="login-head"><a class="btn ghost sm" href="#/s/${esc(slug)}">${icon('chevL', 14)} Back</a>${themeBtn()}</header>
    <section class="login-intro"><h1>Create your login</h1><p class="muted">For parents and students of ${esc(name)}. We match your child’s admission number against the school’s records.</p></section>
    <form class="card stack" data-form="join" autocomplete="off"><input type="hidden" name="school" value="${esc(slug)}">
      <label class="field">I am a<select class="input" name="role"><option value="parent">Parent / guardian</option><option value="student">Student</option></select></label>
      <label class="field">Admission number<input class="input" name="adm" required autofocus placeholder="e.g. GPS/2024/0101"></label>
      <label class="field">Registered mobile<input class="input" name="mobile" inputmode="tel" autocomplete="tel" required placeholder="The number the school has on record"></label>
      ${pwField('Choose a password', 'password', 'new-password', 'required minlength="8"')}
      <p class="tiny faint" style="margin:0">We verify the mobile number against the school’s records. If it doesn’t match, contact the school office.</p>
      <button class="btn primary block">Verify &amp; create login</button>
    </form>
    <footer class="login-foot"><span class="powered">Already have a login? <a href="#/s/${esc(slug)}">Sign in</a></span></footer>
  </div></div>`;
}
function platformGateView() {
    return `<div class="login"><div class="login-wrap" style="width:min(400px,100%)">
    <header class="login-head"><a class="btn ghost sm" href="#/schools">${icon('chevL', 14)} Back to schools</a>${themeBtn()}</header>
    <section class="login-intro"><span class="mark" style="width:44px;height:44px;display:grid;place-items:center">${icon('layers', 22)}</span><h1 style="margin-top:12px">Vrishank Ventures platform</h1><p class="muted">The console that manages every school on Vidya ERP \u2014 kept separate from the schools\u2019 own sign-in.</p></section>
    <form class="card stack" data-form="vidyaGate">${pwField('Platform passcode', 'passcode', 'off')}
      <button class="btn primary block">Enter console</button>
      <p class="tiny faint" style="margin:0">Demo gate. In server mode this is a real platform sign-in.</p></form>
  </div></div>`;
}
const tabsHtml = (cur) => `<div class="tabs"><button class="tab ${cur === 'pw' ? 'active' : ''}" data-act="ui" data-k="signInMode" data-v="pw">Password</button><button class="tab ${cur === 'otp' ? 'active' : ''}" data-act="ui" data-k="signInMode" data-v="otp">One-time code</button></div>`;
function pwForm(forced) {
    return `<form class="card stack" data-form="srvChangePw">${pwField('Current password', 'current', 'current-password')}
      ${pwField('New password', 'next', 'new-password', 'required minlength="8"')}
      ${pwField('Repeat new password', 'again', 'new-password', 'required minlength="8"')}
      <p class="tiny faint" style="margin:0">At least 8 characters, with letters and a number.</p>
      <button class="btn primary block">Save password</button>${forced ? '<button type="button" class="btn ghost sm" data-act="logout">Sign out</button>' : ''}</form>`;
}
/** Set up an authenticator app: shows the key (and a link that opens the app on a phone), then checks one code. */
function mfaSetupBody() {
    const s = ui.mfaSecret;
    if (!s)
        return `<button class="btn primary block" data-act="mfaStart">${icon('lock', 16)} Start set-up</button>`;
    return `<ol class="small" style="margin:0;padding-left:20px;display:grid;gap:8px">
      <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator, Authy or similar).</li>
      <li>On this phone, <a href="${esc(s.uri)}"><b>open the app with this link</b></a>. On a computer, add an account in the app and type this key:<div class="mono" style="font-size:16px;letter-spacing:.08em;margin-top:6px;word-break:break-all">${s.secret.match(/.{1,4}/g).join(' ')}</div></li>
      <li>Enter the 6-digit code the app shows.</li></ol>
    <form class="stack" data-form="mfaEnable" style="margin-top:12px"><label class="field">Code from the app<input class="input mono" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code"></label><button class="btn primary block">Turn on two-step sign-in</button></form>`;
}
function mfaSetupView(forced) {
    return `<div class="login"><div class="login-wrap" style="width:min(460px,100%)">
    <section class="login-intro"><h1>Set up two-step sign-in</h1><p class="muted">${forced ? `${esc(SCHOOL.name || 'Your school')} requires it for accounts with admin, finance or HR rights. After this, signing in asks for a code from your phone as well as your password.` : ''}</p></section>
    <div class="card stack">${mfaSetupBody()}</div>
    ${forced ? '<button type="button" class="btn ghost sm" data-act="logout" style="width:max-content">Sign out</button>' : ''}
  </div></div>`;
}
function changePasswordView(forced) {
    return `<div class="login"><div class="login-wrap" style="width:min(420px,100%)">
    <section class="login-intro"><h1>Choose a new password</h1><p class="muted">${forced ? 'You signed in with a temporary password. Choose your own to continue.' : ''}</p></section>
    ${pwForm(forced)}
  </div></div>`;
}
const errorPage = (msg) => `<div class="login"><div class="login-wrap" style="width:min(480px,100%)"><div class="notice bad">${icon('alert', 16)}<div>${esc(msg)}</div></div><button class="btn" data-act="logout" style="width:max-content">${icon('logout', 14)} Sign out</button></div></div>`;
function accountModal() {
    const u = server.user;
    openModal(`${modalHead(u.name, `${u.login} · ${u.kind === 'platform' ? VENDOR.name : SCHOOL.name}`)}
    <div class="list">
      <div class="item"><span class="item-ic">${icon('wifi', 16)}</span><div class="grow"><div class="t small">Live updates</div><div class="s">${liveOk ? 'Connected — changes from other devices appear automatically' : 'Reconnecting…'}</div></div></div>
      <a class="notif" href="#" data-act="pushOn"><span class="item-ic">${icon('bell', 16)}</span><div class="grow"><div class="t">Phone notifications</div><div class="s">Get alerts on this phone even when the app is closed</div></div></a>
      <a class="notif" href="#" data-act="mfaModal"><span class="item-ic">${icon('shield', 16)}</span><div class="grow"><div class="t">Two-step sign-in</div><div class="s">${u.mfaOn ? 'On — a code from your authenticator app is needed at sign-in' : u.mfaRequired ? 'Required for your role — set it up' : 'Off — turn on for extra protection'}</div></div></a>
      <a class="notif" href="#" data-act="pwModal"><span class="item-ic">${icon('lock', 16)}</span><div class="grow"><div class="t">Change password</div></div></a>
      <a class="notif" href="#/" data-act="logout"><span class="item-ic">${icon('logout', 16)}</span><div class="grow"><div class="t">Sign out</div></div></a>
    </div>`);
}
function mfaModal() {
    const u = server.user;
    openModal(`${modalHead('Two-step sign-in', u.mfaOn ? 'On for this account' : 'Adds a code from your phone to every sign-in')}${u.mfaOn
        ? (u.mfaRequired ? '<p class="small muted">Your school requires it for your role, so it stays on.</p>' : `<form class="stack" data-form="mfaDisable"><p class="small muted" style="margin:0">Enter a current code to turn it off.</p><label class="field">Code from the app<input class="input mono" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label><button class="btn danger block">Turn off</button></form>`)
        : mfaSetupBody()}`);
}
const SERVER_ACTIONS = {
    srvLogin: async (fd) => { try {
        if (await apiLogin(fd.login, fd.password) === 'mfa') {
            ui.mfaStep = '1';
            render();
        }
        else
            location.reload();
    }
    catch (e) {
        toast(esc(errMsg(e)), 'bad');
    } },
    srvMfa: async (fd) => { try {
        await mfaVerify(fd.code);
        location.reload();
    }
    catch (e) {
        toast(esc(errMsg(e)), 'bad');
    } },
    mfaStart: async () => { try {
        ui.mfaSecret = await mfaSetup();
        if (document.querySelector('.modal'))
            mfaModal();
        else
            render();
    }
    catch (e) {
        toast(esc(errMsg(e)), 'bad');
    } },
    mfaEnable: async (fd) => { try {
        await mfaEnable(fd.code);
        toast('Two-step sign-in is on');
        closeModal();
        delete ui.mfaSecret;
        await fetchMe();
        render();
    }
    catch (e) {
        toast(esc(errMsg(e)), 'bad');
    } },
    mfaDisable: async (fd) => { try {
        await mfaDisable(fd.code);
        toast('Two-step sign-in is off');
        closeModal();
        await fetchMe();
        render();
    }
    catch (e) {
        toast(esc(errMsg(e)), 'bad');
    } },
    mfaModal: () => mfaModal(),
    srvOtpSend: async (fd) => { try {
        const r = await requestOtp(fd.login);
        ui.otpStep = fd.login;
        ui.otpHint = r.hint;
        render();
    }
    catch (e) {
        toast(esc(errMsg(e)), 'bad');
    } },
    srvOtpVerify: async (fd) => { try {
        if (await verifyOtp(fd.login, fd.code) === 'mfa') {
            ui.mfaStep = '1';
            render();
        }
        else
            location.reload();
    }
    catch (e) {
        toast(esc(errMsg(e)), 'bad');
    } },
    srvChangePw: async (fd) => {
        if (fd.next !== fd.again)
            return toast('The new passwords don’t match.', 'bad');
        try {
            await changePassword(fd.current, fd.next);
            toast('Password changed');
            closeModal();
            if (server.user?.mustChangePassword)
                location.reload();
        }
        catch (e) {
            toast(esc(errMsg(e)), 'bad');
        }
    },
    pwModal: () => openModal(`${modalHead('Change password')}${pwForm(false)}`),
};
function notifPanel() {
    const id = me();
    const list = S.notifications.filter(n => n.to === id).slice(0, 40);
    openModal(`${modalHead('Notifications', `${list.filter(n => !n.read).length} unread`)}
    <div class="list">${list.length ? list.map(n => `<a class="notif ${n.read ? '' : 'unread'}" ${n.link ? `href="#/${n.link}" data-act="close"` : ''}><span class="item-ic ${n.icon === 'alert' ? 'bad' : n.icon === 'check' ? 'ok' : ''}">${icon(n.icon || 'bell', 16)}</span><div class="grow"><div class="t">${esc(n.title)}</div><div class="s">${esc(n.body)}</div><div class="tiny faint">${ago(n.at)}</div></div></a>`).join('') : '<div class="empty">No notifications yet</div>'}</div>`);
    A.markRead();
}
// ---------- global actions ----------
const GLOBAL = {
    login: (d) => { if (!d.p || !isPortal(d.p))
        return; closeModal(); Object.keys(ui).forEach(k => delete ui[k]); S.session = { portal: d.p, at: Date.now(), userId: d.u || undefined }; commit(); if (location.hash === `#/${d.p}`)
        render();
    else
        location.hash = `#/${d.p}`; },
    logout: () => { closeModal(); if (server.on) {
        apiLogout();
        return;
    } S.session = null; commit(); location.hash = '#/'; },
    pickSchool: (d) => { const t = P.tenants.find(x => x.tenantId === d.id); if (!t || t.status === 'suspended')
        return; setActive(t.tenantId); load(t); Object.keys(ui).forEach(k => delete ui[k]); location.hash = '#/'; render(); },
    switch: () => {
        if (server.on) {
            accountModal();
            return;
        }
        openModal(`${modalHead('Switch portal', `${esc(SCHOOL.name)} · every portal reads and writes the same records`)}
      <div class="list">${signInRows().filter(r => !r.disabled).map(r => { const cur = route.portal === r.portal && (!r.userId || r.userId === me()); return `<a class="notif" href="#/${r.portal}" data-act="login" data-p="${r.portal}" ${r.userId ? `data-u="${r.userId}"` : ''}><span class="item-ic">${icon(PORTALS[r.portal].icon, 16)}</span><div class="grow"><div class="t">${esc(r.title)}</div><div class="s">${esc(r.name)}</div></div>${cur ? '<span class="chip">Current</span>' : icon('chev', 16)}</a>`; }).join('')}
      <a class="notif" href="#/schools" data-act="close"><span class="item-ic">${icon('cap', 16)}</span><div class="grow"><div class="t">Switch school</div><div class="s">${P.tenants.length} schools on this device</div></div></a>
      <a class="notif" href="#/" data-act="logout"><span class="item-ic">${icon('logout', 16)}</span><div class="grow"><div class="t">Sign out</div></div></a></div>`);
    },
    theme: () => { theme = theme === 'light' ? 'dark' : 'light'; localStorage.setItem(THEME_KEY, theme); applyTheme(); render(); },
    print: () => window.print(),
    idCard: (d) => openIdCard(d.kind || '', d.id || ''),
    flipCard: (_d, el) => { el.closest('.idc-wrap')?.querySelector('.idflip')?.classList.toggle('flipped'); },
    idDownload: (d) => idCardPng(d.kind || '', d.id || '', d.face === 'back' ? 'back' : 'front'),
    pwPeek: (_d, el) => {
        const input = el.parentElement?.querySelector('input');
        if (!input)
            return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        el.setAttribute('aria-pressed', String(show));
        el.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        el.innerHTML = icon(show ? 'eyeOff' : 'eye', 18);
    },
    vidyaGate: (fd) => {
        if (String(fd.passcode ?? '').trim() !== VIDYA_PASSCODE)
            return toast('Incorrect passcode.', 'bad');
        try {
            sessionStorage.setItem('vidyaUnlocked', '1');
        }
        catch { /* ignore */ }
        location.hash = '#/vidya';
        render();
    },
    signup: async (fd) => {
        const s = (k) => String(fd[k] ?? '').trim();
        if (!s('name') || !s('city') || !s('state') || !s('adminName') || !s('adminEmail'))
            return toast('Fill in the school and administrator details.', 'bad');
        const pw = s('password');
        if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw))
            return toast('Password: at least 8 characters, with letters and a number.', 'bad');
        if (server.on) {
            try {
                await signupSchool({ name: s('name'), short: s('short'), city: s('city'), state: s('state'), board: s('board'), adminName: s('adminName'), adminEmail: s('adminEmail'), adminPhone: s('adminPhone'), password: pw });
                toast('School created — signing you in…', 'ok');
                location.hash = '#/';
                location.reload();
            }
            catch (e) {
                return toast(esc(errMsg(e)), 'bad');
            }
            return;
        }
        if (P.tenants.some(t => t.name.toLowerCase() === s('name').toLowerCase()))
            return toast('A school with this name already exists.', 'bad');
        const t = onboard({ name: s('name'), short: s('short'), city: s('city'), state: s('state'), board: s('board') || 'CBSE', org: '', affiliation: '', udise: '', logo: '', plan: 'growth', seats: 300, trial: true, adminName: s('adminName'), adminEmail: s('adminEmail'), adminPhone: s('adminPhone'), modules: [], sample: false });
        setActive(t.tenantId);
        load(t);
        toast(`${t.name} created — explore your new school`, 'ok');
        location.hash = `#/s/${t.tenantId}`;
    },
    join: async (fd) => {
        const s = (k) => String(fd[k] ?? '').trim();
        const role = s('role') === 'student' ? 'student' : 'parent';
        const adm = s('adm');
        const mobile = s('mobile').replace(/\D/g, '').slice(-10);
        const pw = s('password');
        if (!adm || mobile.length < 10)
            return toast('Enter the admission number and the registered mobile.', 'bad');
        if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw))
            return toast('Password: at least 8 characters, with letters and a number.', 'bad');
        if (server.on) {
            try {
                const r = await signupUser({ school: s('school'), role, adm, mobile, password: pw });
                toast(`Welcome, ${r.user.name}`, 'ok');
                location.hash = '#/';
                location.reload();
            }
            catch (e) {
                return toast(esc(errMsg(e)), 'bad');
            }
            return;
        }
        const stu = S.students.find(x => !x.left && x.adm.trim().toLowerCase() === adm.toLowerCase());
        if (!stu || String(stu.guardian?.phone ?? '').replace(/\D/g, '').slice(-10) !== mobile)
            return toast('We couldn’t match those details. Check the admission number and registered mobile.', 'bad');
        Object.keys(ui).forEach(k => delete ui[k]);
        S.session = { portal: role, at: Date.now(), userId: role === 'parent' ? stu.parentId : stu.id };
        commit();
        toast(`Verified — welcome, ${esc(role === 'parent' ? (stu.guardian?.name || 'parent') : stu.name)}`, 'ok');
        location.hash = `#/${role}`;
    },
    notifs: () => notifPanel(),
    close: (_d, el) => { closeModal(); const href = el.getAttribute('href'); if (el.tagName === 'A' && href)
        location.hash = href; },
    more: () => {
        const items = (route.portal === 'platform' || route.portal === 'vidya') ? consoleNav : isPortal(route.portal) ? navFor(PORTALS[route.portal]) : [];
        const base = route.portal;
        openModal(`${modalHead((route.portal === 'platform' || route.portal === 'vidya') ? 'Platform console' : `${PORTALS[route.portal]?.label ?? ''} portal`, 'All sections')}<div class="sheet-nav">${items.map(n => `<a href="#/${base}/${n.id}" data-act="close" class="${route.view === n.id ? 'active' : ''}">${icon(n.icon, 20)}<span>${esc(n.label)}</span></a>`).join('')}</div>
      ${(route.portal === 'platform' || route.portal === 'vidya') ? '' : `<div class="row" style="margin-top:16px"><button class="btn block" data-act="switch">${icon('refresh', 16)} Switch portal</button></div>`}`);
    },
    ui: (d) => { if (d.k)
        ui[d.k] = d.v; render(); },
    install: async () => {
        if (!deferredPrompt) {
            toast('Use your browser menu → “Install app” or “Add to Home Screen”.', 'info');
            return;
        }
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        deferredPrompt = null;
        render();
        if (outcome === 'accepted')
            toast('Vidya ERP installed');
    },
    reset: async () => { if (await ask('Reset demo data?', `All changes to ${esc(SCHOOL.name)} on this device are lost.`, { ok: 'Reset', danger: true })) {
        resetDemo(activeTenant());
        Object.keys(ui).forEach(k => delete ui[k]);
        toast('Demo data reset');
        render();
    } },
};
const actions = () => ({ ...GLOBAL, ...SERVER_ACTIONS, emAck: comActions.emAck, pushOn: comActions.pushOn, ...((route.portal === 'platform' || route.portal === 'vidya') ? consoleActions : isPortal(route.portal) ? PORTALS[route.portal].actions : {}) });
const targetEl = (e) => e.target instanceof Element ? e.target : null;
document.addEventListener('click', e => {
    const el = targetEl(e)?.closest('[data-act]');
    if (!el)
        return;
    const fn = actions()[el.dataset.act || ''];
    if (!fn)
        return;
    if (el.tagName !== 'INPUT')
        e.preventDefault();
    fn(el.dataset, el, e);
});
document.addEventListener('submit', e => {
    const f = targetEl(e)?.closest('form[data-form]');
    if (!f)
        return;
    e.preventDefault();
    const fd = {};
    new FormData(f).forEach((v, k) => { if (typeof v !== 'string')
        return; const prev = fd[k]; fd[k] = prev !== undefined ? [].concat(prev, v) : v; });
    actions()[f.dataset.form || '']?.(fd, f, e);
});
document.addEventListener('change', e => { const el = targetEl(e)?.closest('[data-change]'); if (el)
    actions()[el.dataset.change || '']?.(el.dataset, el, e); });
document.addEventListener('input', e => { const el = targetEl(e)?.closest('[data-input]'); if (el)
    actions()[el.dataset.input || '']?.(el.dataset, el, e); });
window.addEventListener('hashchange', () => { const prev = route.portal + route.view; route = parseHash(); render(); if (prev !== route.portal + route.view)
    window.scrollTo({ top: 0 }); });
window.addEventListener('online', render);
window.addEventListener('offline', render);
subscribe(render);
onPlatformChange(() => { if (!server.on)
    load(activeTenant()); render(); });
hooks.render = render;
// ---------- PWA ----------
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; render(); });
window.addEventListener('appinstalled', () => { deferredPrompt = null; render(); });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').then(reg => {
        reg.addEventListener('updatefound', () => {
            const w = reg.installing;
            w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller)
                toast('A new version is ready — reload to update.', 'info', 6000); });
        });
    }).catch(err => console.warn('SW registration failed', err));
}
// Keep "now" indicators fresh (current period, bus position) without interrupting input.
setInterval(() => { if (!document.querySelector('.modal-backdrop') && !document.activeElement?.matches('input,textarea,select'))
    render(); }, 60000);
render();
