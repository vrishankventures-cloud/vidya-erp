import { P, VENDOR, ALL_MODULES, MODULE_LABEL, SCHOOL_TYPES, schoolTypeName, rateFor, savePlan, planProblems, plan, onboard, setStatus, updateTenant, monthlyRevenue, isProvisioned, setActive, resetPlatform } from '../platform.js';
import { load, AY } from '../store.js';
import { ui, icon, esc, inr, inrK, fdateY, chip, kpi, card, pageHead, empty, toast, rerender, openModal, closeModal, modalHead, bars, fdt } from '../ui.js';
import { schoolMark, schoolLockup } from '../brand.js';
import { server, fetchPlatform, onboardRemote, updateTenantRemote, savePlanRemote, errMsg } from '../api.js';
import { setPlatformState } from '../platform.js';
/** Server mode: reload the registry after a change. */
async function refreshRegistry() { setPlatformState(await fetchPlatform()); }
async function remoteUpdate(id, patch) { try {
    await updateTenantRemote(id, patch);
    await refreshRegistry();
    return true;
}
catch (e) {
    toast(esc(errMsg(e)), 'bad');
    return false;
} }
const STATUS_TONE = { active: 'ok', trial: 'info', suspended: 'bad' };
const statusChip = (s) => chip(s[0].toUpperCase() + s.slice(1), STATUS_TONE[s]);
import { boardOptions, boardById, STATES_UTS } from '../boards.js';
import { packsConsole, packConsoleActions } from './packs.js';
// ---------- overview ----------
function overview() {
    const ts = P.tenants;
    const live = ts.filter(t => t.status === 'active'), trial = ts.filter(t => t.status === 'trial');
    const mrr = ts.reduce((a, t) => a + monthlyRevenue(t), 0);
    const seats = ts.filter(t => t.status !== 'suspended').reduce((a, t) => a + t.seats, 0);
    return `${pageHead('Overview', `${esc(VENDOR.product)} by ${esc(VENDOR.name)} · AY ${AY}`, `<a class="btn primary" href="#/vidya/onboard">${icon('plus', 16)} Onboard a school</a>`)}
  <div class="grid g4">
    ${kpi('Schools live', live.length, `${ts.length} on the platform`, 'checkCircle')}
    ${kpi('In trial', trial.length, trial[0] ? `${esc(trial[0].short)} ends ${fdateY(trial[0].trialEnds || '')}` : 'None', 'clock')}
    ${kpi('Licensed seats', seats.toLocaleString('en-IN'), 'Active and trial schools', 'users')}
    ${kpi('Monthly revenue', inrK(mrr), `${inrK(mrr * 12)} annualised`, 'rupee')}
  </div>
  <div class="grid g-main">
    ${card(`${icon('grid', 16)} Schools`, schoolTable(ts.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 6), true), `<a class="btn sm ghost" href="#/vidya/schools">All schools ${icon('chev', 14)}</a>`)}
    ${card(`${icon('chart', 16)} Seats by school`, bars(ts.filter(t => t.status !== 'suspended').map(t => ({ label: t.short, value: t.seats })), { fmt: v => v.toLocaleString('en-IN') }))}
  </div>`;
}
function schoolTable(list, compact = false) {
    if (!list.length)
        return empty('No schools yet', 'grid');
    return `<div class="table-wrap"><table class="table"><thead><tr><th>School</th>${compact ? '' : '<th class="hide-sm">Board</th>'}<th>Plan</th><th>Status</th><th class="num">Seats</th>${compact ? '' : '<th class="num hide-sm">MRR</th><th></th>'}</tr></thead><tbody>
  ${list.map(t => `<tr><td><div class="row">${schoolMark(t, 28)}<div><b>${esc(t.name)}</b><div class="tiny faint">${esc(t.city)}, ${esc(t.state)}</div></div></div></td>
    ${compact ? '' : `<td class="hide-sm">${esc(boardById(t.board).short)}</td>`}<td>${esc(plan(t.plan).name)}</td><td>${statusChip(t.status)}</td><td class="num">${t.seats.toLocaleString('en-IN')}</td>
    ${compact ? '' : `<td class="num hide-sm">${monthlyRevenue(t) ? inr(monthlyRevenue(t)) : '—'}</td><td class="right"><div class="row" style="justify-content:flex-end">
      ${server.on ? '' : `<button class="btn sm" data-act="vOpen" data-id="${t.tenantId}" ${t.status === 'suspended' ? 'disabled' : ''}>Open</button>`}
      <button class="btn sm ghost" data-act="vEdit" data-id="${t.tenantId}" aria-label="Edit ${esc(t.name)}">${icon('pen', 14)}</button></div></td>`}</tr>`).join('')}
  </tbody></table></div>`;
}
// ---------- schools ----------
function schools() {
    return `${pageHead('Schools', `${P.tenants.length} schools subscribed to ${esc(VENDOR.product)}. Each school's data is stored separately.`, `<a class="btn primary" href="#/vidya/onboard">${icon('plus', 16)} Onboard a school</a>`)}
  ${card('', schoolTable(P.tenants))}`;
}
// ---------- onboarding ----------
function onboardView() {
    const logo = ui.obLogo || '';
    const pv = { name: ui.obName || 'School name', short: ui.obShort || ui.obName || 'School', logo };
    return `${pageHead('Onboard a school', 'Register the school, set its branding and subscription. Its portals are ready as soon as you finish.')}
  <form class="card" data-form="onboard" autocomplete="off">
    <div class="steps">
      <section class="step"><div><h3>1. School details</h3><p>As registered with the board.</p></div>
        <div class="form-grid">
          ${P.tenants.length ? `<label class="field full">Branch of an existing school<select class="input" name="branchOf" data-change="obBranch"><option value="">New independent school</option>${P.tenants.map(t => `<option value="${esc(t.tenantId)}">${esc(t.name)}</option>`).join('')}</select><span class="tiny faint">Opening another branch? Pick the school to copy its trust, board, location and administrator — then just add the branch name and campus.</span></label>` : ''}
          <label class="field full">School name<input class="input" name="name" required maxlength="80" placeholder="e.g. Riverside Public School" data-input="obPrev" data-k="obName" value="${esc(ui.obName || '')}"></label>
          <label class="field">Short name<input class="input" name="short" maxlength="28" placeholder="e.g. Riverside" data-input="obPrev" data-k="obShort" value="${esc(ui.obShort || '')}"></label>
          <label class="field">State / UT<select class="input" name="state" required data-change="obState"><option value="">Choose…</option>${STATES_UTS.map(x => `<option ${x === '' ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label class="field">City<input class="input" name="city" required placeholder="e.g. Mysuru"></label>
          <label class="field full">Board<select class="input" name="board">${boardOptions('cbse')}</select><span class="tiny faint">The state’s own boards are listed first once you pick a state.</span></label>
          <label class="field">Affiliation no.<input class="input" name="affiliation" placeholder="Optional"></label>
          <label class="field">UDISE+ code<input class="input" name="udise" inputmode="numeric" placeholder="Optional"></label>
          <label class="field full">Trust or society<input class="input" name="org" placeholder="Optional — defaults to “<School> Trust”"></label>
        </div></section>
      <section class="step"><div><h3>2. Branding</h3><p>The school's name and logo lead every screen; “Vidya ERP” appears beneath it.</p></div>
        <div class="stack">
          <div class="logo-drop"><span id="obMark">${schoolMark(pv, 48)}</span>
            <div class="stack" style="gap:6px"><label class="btn sm" style="width:max-content">${icon('install', 14)} Upload logo<input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" data-change="obLogo" hidden></label>
            <span class="tiny faint">PNG, JPG, SVG or WebP, up to 2 MB. Square works best. Without a logo, a monogram is used.</span>${logo ? `<button type="button" class="btn sm ghost" style="width:max-content" data-act="obClearLogo">Remove logo</button>` : ''}</div></div>
          <div class="preview-box"><div class="cap">Preview · app header</div><div id="obLockup">${schoolLockup(pv)}</div></div>
        </div></section>
      <section class="step"><div><h3>3. School administrator</h3><p>Receives the welcome email and manages users inside the school.</p></div>
        <div class="form-grid">
          <label class="field full">Full name<input class="input" name="adminName" required></label>
          <label class="field">Email<input class="input" type="email" name="adminEmail" required></label>
          <label class="field">Mobile<input class="input" name="adminPhone" inputmode="tel" pattern="[0-9 +]{10,15}" required></label>
        </div></section>
      <section class="step"><div><h3>4. Subscription</h3><p>Billed per licensed student seat per year.</p></div>
        <div class="stack">
          <div class="plan-opts">${P.plans.filter(p => p.active !== false).map((p, i) => `<label class="plan-opt"><input type="radio" name="plan" value="${p.id}" ${i === 1 ? 'checked' : ''} data-change="obPlan"><b>${esc(p.name)}</b><span>${priceRange(p)} / seat / year</span><span>${esc(p.desc)}</span></label>`).join('')}</div>
          <div class="form-grid"><label class="field">School type<select class="input" name="schoolType" data-change="obPrice" required>${SCHOOL_TYPES.map(x => `<option value="${x.id}" ${x.id === 'k10' ? 'selected' : ''}>${esc(x.name)} · ${esc(x.note)}</option>`).join('')}</select></label>
            <label class="field">Negotiated price (optional)<input class="input" type="number" name="priceOverride" min="0" placeholder="₹ per seat per year" data-input="obPrice"></label></div>
          <p class="small" id="obPricePreview" style="margin:0">${pricePreview(P.plans[1]?.id ?? P.plans[0].id, 'k10', 500)}</p>
          <div class="form-grid"><label class="field">Licensed seats<input class="input" type="number" name="seats" min="1" max="50000" value="500" required data-input="obPrice"></label>
            <label class="field">Start<select class="input" name="start"><option value="trial">30-day free trial</option><option value="active">Active subscription</option></select></label></div>
          <div class="field">Modules<div class="check-grid" id="obModules">${moduleChecks(plan('growth').modules)}</div></div>
          <label class="field">Starting data<select class="input" name="sample"><option value="no">Empty school — the admin imports students and staff (recommended)</option><option value="yes">Sample data — classes, staff and students to explore</option></select></label>
        </div></section>
    </div>
    <div class="modal-foot" style="border-top:1px solid var(--line);padding-top:20px"><a class="btn ghost" href="#/vidya/schools">Cancel</a><button class="btn primary" type="submit">${icon('check', 16)} Onboard school</button></div>
  </form>`;
}
const moduleChecks = (on) => ALL_MODULES.map(m => `<label class="check-row"><input type="checkbox" class="check" name="modules" value="${m}" ${on.includes(m) ? 'checked' : ''}> ${esc(MODULE_LABEL[m])}</label>`).join('');
// ---------- plans & audit ----------
function plans() {
    return `${pageHead('Plans & billing', 'Per-seat annual pricing by school type. Monthly revenue counts active schools only, at the minimum seats where higher.', `<button class="btn primary" data-act="vPlanEdit">${icon('plus', 16)} New plan</button>`)}
  <div class="grid g3">${P.plans.map(p => {
        const ts = P.tenants.filter(t => t.plan === p.id);
        return `<section class="card stack"><div class="row between"><b>${esc(p.name)}</b><div class="row">${p.active === false ? chip('Hidden', 'warn') : ''}${chip(`${ts.length} school(s)`)}</div></div>
    <div><span style="font-size:24px;line-height:32px;font-weight:600">${priceRange(p)}</span> <span class="muted small">/ seat / year</span></div><p class="muted small" style="margin:0">${esc(p.desc)}</p>
    <div class="table-wrap"><table class="table"><tbody>${SCHOOL_TYPES.map(x => `<tr><td class="small">${esc(x.name)}</td><td class="num small">${inr(rateFor({ plan: p.id, schoolType: x.id }, p))}${p.prices?.[x.id] == null ? ' <span class="tiny faint">default</span>' : ''}</td></tr>`).join('')}</tbody></table></div>
    <div class="tiny faint">${p.setupFee ? `Setup ${inr(p.setupFee)}` : 'No setup fee'}${p.minSeats ? ` · billed for at least ${p.minSeats} seats` : ''}</div>
    <div class="row wrap">${p.modules.map(m => chip(MODULE_LABEL[m])).join('')}</div>
    <button class="btn sm" data-act="vPlanEdit" data-id="${p.id}">${icon('pen', 14)} Edit plan and prices</button></section>`;
    }).join('')}</div>
  ${card(`${icon('file', 16)} Monthly invoices`, `<div class="table-wrap"><table class="table"><thead><tr><th>School</th><th>Plan</th><th class="num">Seats</th><th class="num">Rate</th><th class="num">This month</th><th>Status</th></tr></thead><tbody>${P.tenants.map(t => `<tr><td>${esc(t.name)}</td><td>${esc(plan(t.plan).name)}</td><td class="num">${t.seats.toLocaleString('en-IN')}</td><td class="num">${inr(rateFor(t))}<div class="tiny faint">${esc(schoolTypeName(t.schoolType))}${t.priceOverride ? ' · negotiated' : ''}</div></td><td class="num"><b>${monthlyRevenue(t) ? inr(monthlyRevenue(t)) : '—'}</b></td><td>${t.status === 'trial' ? chip('Trial — no charge', 'info') : t.status === 'suspended' ? chip('Overdue', 'bad') : chip('Invoiced', 'ok')}</td></tr>`).join('')}</tbody></table></div>`)}`;
}
function audit() {
    return `${pageHead('Platform audit', 'Every onboarding, status and subscription change made from this console.', `${server.on ? '' : `<button class="btn ghost sm" data-act="vResetPlatform">${icon('refresh', 14)} Reset platform demo</button>`}`)}
  ${card('', P.audit.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead><tbody>${P.audit.map(a => `<tr><td class="tiny mono">${fdt(a.at)}</td><td>${esc(a.actor)}</td><td><code>${esc(a.action)}</code></td><td class="small">${esc(a.detail)}</td></tr>`).join('')}</tbody></table></div>` : empty('No changes yet'))}`;
}
// ---------- plan editing ----------
const priceRange = (p) => { const v = SCHOOL_TYPES.map(x => rateFor({ plan: p.id, schoolType: x.id }, p)); const lo = Math.min(...v), hi = Math.max(...v); return lo === hi ? inr(lo) : `${inr(lo)}–${inr(hi)}`; };
function pricePreview(planId, type, seats, override) {
    const p = plan(planId);
    const rate = override && override > 0 ? override : rateFor({ plan: planId, schoolType: type }, p);
    const billed = Math.max(seats, p.minSeats ?? 0);
    return `<b>${inr(rate)}</b> per seat per year (${esc(schoolTypeName(type))} on ${esc(p.name)}${override ? ', negotiated' : ''}) · about <b>${inr(Math.round(billed * rate / 12))}</b> a month for ${billed.toLocaleString('en-IN')} seats${billed > seats ? ' (plan minimum)' : ''}${p.setupFee ? ` · setup ${inr(p.setupFee)}` : ''}`;
}
function refreshPrice(f) {
    if (!f)
        return;
    const fd = new FormData(f);
    const el = document.getElementById('obPricePreview');
    if (el)
        el.innerHTML = pricePreview(String(fd.get('plan') || P.plans[0].id), String(fd.get('schoolType') || 'k10'), Number(fd.get('seats')) || 0, Number(fd.get('priceOverride')) || undefined);
}
function planModal(p) {
    openModal(`${modalHead(p ? `Edit ${esc(p.name)}` : 'New plan', 'Prices are rupees per seat per year. Leave a school type blank to use the default price.')}
  <form class="stack" data-form="vPlanSave"><input type="hidden" name="was" value="${p?.id ?? ''}">
    <div class="form-grid"><label class="field">Plan id<input class="input" name="id" value="${esc(p?.id ?? '')}" ${p ? 'readonly' : ''} required pattern="[a-z0-9-]{2,40}" placeholder="e.g. growth-plus"></label>
      <label class="field">Name<input class="input" name="name" value="${esc(p?.name ?? '')}" required></label>
      <label class="field full">Description<input class="input" name="desc" value="${esc(p?.desc ?? '')}"></label>
      <label class="field">Default price<input class="input" type="number" min="0" name="pricePerSeat" value="${p?.pricePerSeat ?? 1000}" required></label>
      <label class="field">One-time setup fee<input class="input" type="number" min="0" name="setupFee" value="${p?.setupFee ?? 0}"></label>
      <label class="field">Minimum billed seats<input class="input" type="number" min="0" name="minSeats" value="${p?.minSeats ?? 0}"></label>
      <label class="field">Shown at onboarding<select class="input" name="active"><option value="1" ${p?.active !== false ? 'selected' : ''}>Yes</option><option value="0" ${p?.active === false ? 'selected' : ''}>No, hide it</option></select></label></div>
    <h3 class="section-title">Price by school type</h3>
    <div class="form-grid">${SCHOOL_TYPES.map(x => `<label class="field">${esc(x.name)} <span class="tiny faint">${esc(x.note)}</span><input class="input" type="number" min="0" name="price:${x.id}" value="${p?.prices?.[x.id] ?? ''}" placeholder="Default"></label>`).join('')}</div>
    <h3 class="section-title">Modules</h3>
    <div class="row wrap">${ALL_MODULES.map(m => `<label class="check-row small"><input type="checkbox" class="check" name="modules" value="${m}" ${!p || p.modules.includes(m) ? 'checked' : ''}> ${esc(MODULE_LABEL[m])}</label>`).join('')}</div>
    ${p ? `<p class="tiny faint" style="margin:0">${P.tenants.filter(t => t.plan === p.id).length} school(s) on this plan. New prices apply from the next invoice; negotiated prices stay as agreed.</p>` : ''}
    <div class="modal-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Save plan</button></div></form>`, 'wide');
}
const planActions = {
    vPlanEdit: (d) => planModal(d.id ? P.plans.find(p => p.id === d.id) : undefined),
    vPlanSave: async (fd) => {
        const s = (k) => String(fd[k] ?? '').trim();
        const mods = Array.isArray(fd.modules) ? fd.modules : fd.modules ? [String(fd.modules)] : [];
        const prices = {};
        SCHOOL_TYPES.forEach(x => { const v = s(`price:${x.id}`); if (v)
            prices[x.id] = Number(v); });
        const p = { id: s('id').toLowerCase(), name: s('name'), desc: s('desc'), pricePerSeat: Number(s('pricePerSeat')), setupFee: Number(s('setupFee')) || 0, minSeats: Number(s('minSeats')) || 0, active: s('active') !== '0', prices, modules: mods };
        if (!s('was') && P.plans.some(x => x.id === p.id))
            return toast('A plan with this id already exists.', 'bad');
        const probs = planProblems(p);
        if (probs.length)
            return toast(esc(probs.slice(0, 2).join(' ')), 'bad');
        if (server.on) {
            try {
                await savePlanRemote(p);
                await refreshRegistry();
            }
            catch (e) {
                return toast(esc(errMsg(e)), 'bad');
            }
        }
        else {
            const r = savePlan(p);
            if (r.length)
                return toast(esc(r[0]), 'bad');
        }
        closeModal();
        toast(`${esc(p.name)} saved`);
        rerender();
    },
};
// ---------- helpers ----------
function readLogo(file) {
    return new Promise((resolve, reject) => {
        if (!/^image\//.test(file.type))
            return reject(new Error('Choose an image file.'));
        if (file.size > 2 * 1024 * 1024)
            return reject(new Error('The logo must be 2 MB or smaller.'));
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const S = 256, c = document.createElement('canvas');
            c.width = S;
            c.height = S;
            const ctx = c.getContext('2d');
            if (!ctx)
                return reject(new Error('Canvas unavailable'));
            const k = Math.min(S / img.width, S / img.height);
            const w = Math.round(img.width * k), h = Math.round(img.height * k);
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, Math.round((S - w) / 2), Math.round((S - h) / 2), w, h);
            URL.revokeObjectURL(url);
            resolve(c.toDataURL('image/png'));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That image could not be read.')); };
        img.src = url;
    });
}
function refreshPreview() {
    const pv = { name: ui.obName || 'School name', short: ui.obShort || ui.obName || 'School', logo: ui.obLogo || '' };
    const m = document.getElementById('obMark');
    if (m)
        m.innerHTML = schoolMark(pv, 48);
    const l = document.getElementById('obLockup');
    if (l)
        l.innerHTML = schoolLockup(pv);
}
const asList = (v) => v == null ? [] : [].concat(v);
function editModal(t) {
    ui.edLogo = t.logo;
    openModal(`${modalHead(`Edit ${t.name}`, 'Branding and subscription')}
  <form class="stack" data-form="vSaveEdit"><input type="hidden" name="id" value="${t.tenantId}">
    <div class="logo-drop"><span id="edMark">${schoolMark(t, 48)}</span><div class="row wrap"><label class="btn sm">${icon('install', 14)} Change logo<input type="file" accept="image/*" data-change="edLogo" hidden></label><button type="button" class="btn sm ghost" data-act="edClearLogo">Use monogram</button></div></div>
    <div class="form-grid">
      <label class="field full">School name<input class="input" name="name" value="${esc(t.name)}" required></label>
      <label class="field">Short name<input class="input" name="short" value="${esc(t.short)}" required></label>
      <label class="field">State / UT<select class="input" name="state" required data-change="obState"><option value="">Choose…</option>${STATES_UTS.map(x => `<option ${x === t.state ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label class="field">City<input class="input" name="city" value="${esc(t.city)}" required></label>
      <label class="field full">Board<select class="input" name="board">${boardOptions(t.board, t.state)}</select></label>
      <label class="field">School type<select class="input" name="schoolType">${SCHOOL_TYPES.map(x => `<option value="${x.id}" ${x.id === t.schoolType ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label class="field">Negotiated price<input class="input" type="number" min="0" name="priceOverride" value="${t.priceOverride ?? ''}" placeholder="Plan price"></label>
      <label class="field">Plan<select class="input" name="plan">${P.plans.map(p => `<option value="${p.id}" ${p.id === t.plan ? 'selected' : ''}>${esc(p.name)} · ${inr(rateFor({ plan: p.id, schoolType: t.schoolType }, p))}/seat</option>`).join('')}</select></label>
      <label class="field">Licensed seats<input class="input" type="number" name="seats" min="1" value="${t.seats}"></label>
    </div>
    <div class="field">Status<div class="row wrap">${['active', 'trial', 'suspended'].map(s => `<button type="button" class="btn sm ${s === t.status ? 'primary' : ''}" data-act="vStatus" data-id="${t.tenantId}" data-s="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div></div>
    <p class="tiny faint" style="margin:0">Created ${fdateY(new Date(t.createdAt).toISOString().slice(0, 10))} · admin ${esc(t.admin.name)} (${esc(t.admin.email)}) · ${server.on ? 'data stored on the server' : isProvisioned(t.tenantId) ? 'data store provisioned' : 'data store created on first open'}</p>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Save changes</button></div>
  </form>`, 'wide');
}
export const consoleNav = [
    { id: 'overview', label: 'Overview', icon: 'grid', view: overview },
    { id: 'schools', label: 'Schools', icon: 'cap', view: schools },
    { id: 'onboard', label: 'Onboard a school', short: 'Onboard', icon: 'plus', view: onboardView },
    { id: 'packs', label: 'Board packs', short: 'Packs', icon: 'award', view: packsConsole },
    { id: 'plans', label: 'Plans & billing', short: 'Billing', icon: 'rupee', view: plans },
    { id: 'audit', label: 'Platform audit', short: 'Audit', icon: 'lock', view: audit },
];
export const consoleActions = {
    ...packConsoleActions,
    obState: (_d, el) => { const b = el.form?.querySelector('select[name=board]'); if (b)
        b.innerHTML = boardOptions(b.value, el.value); },
    vOpen: (d) => { const t = P.tenants.find(x => x.tenantId === d.id); if (!t || t.status === 'suspended')
        return; closeModal(); setActive(t.tenantId); load(t); location.hash = '#/'; },
    vEdit: (d) => { const t = P.tenants.find(x => x.tenantId === d.id); if (t)
        editModal(t); },
    vStatus: async (d) => { if (server.on) {
        if (await remoteUpdate(d.id || '', { status: d.s })) {
            closeModal();
            toast(`Status set to ${esc(d.s)}`);
        }
        return;
    } setStatus(d.id || '', d.s); closeModal(); toast(`Status set to ${esc(d.s)}`); },
    edLogo: async (_d, el) => {
        const f = el.files?.[0];
        if (!f)
            return;
        try {
            ui.edLogo = await readLogo(f);
            const m = document.getElementById('edMark');
            if (m)
                m.innerHTML = schoolMark({ name: '', short: '', logo: ui.edLogo }, 48);
        }
        catch (e) {
            toast(esc(e.message), 'bad');
        }
    },
    edClearLogo: () => { ui.edLogo = ''; const name = document.querySelector('form[data-form=vSaveEdit] input[name=short]')?.value || 'S'; const m = document.getElementById('edMark'); if (m)
        m.innerHTML = schoolMark({ name, short: name, logo: '' }, 48); },
    vSaveEdit: async (fd) => {
        const t = P.tenants.find(x => x.tenantId === fd.id);
        if (!t)
            return;
        const planChanged = fd.plan !== t.plan;
        if (server.on) {
            if (await remoteUpdate(t.tenantId, { name: fd.name.trim(), short: fd.short.trim(), board: fd.board, city: fd.city.trim(), state: fd.state.trim(), plan: fd.plan, seats: Math.max(1, Number(fd.seats) || t.seats), logo: ui.edLogo ?? t.logo, schoolType: fd.schoolType, priceOverride: Number(fd.priceOverride) > 0 ? Number(fd.priceOverride) : 0 })) {
                closeModal();
                toast(`${esc(fd.name)} updated`);
            }
            return;
        }
        updateTenant(t.tenantId, { name: fd.name.trim(), short: fd.short.trim(), board: fd.board, city: fd.city.trim(), state: fd.state.trim(), plan: fd.plan, seats: Math.max(1, Number(fd.seats) || t.seats), logo: ui.edLogo ?? t.logo, schoolType: fd.schoolType, priceOverride: Number(fd.priceOverride) > 0 ? Number(fd.priceOverride) : undefined, ...(planChanged ? { modules: plan(fd.plan).modules } : {}) });
        closeModal();
        toast(`${esc(fd.name)} updated`);
    },
    obPrev: (d, el) => { if (d.k)
        ui[d.k] = el.value; refreshPreview(); },
    obLogo: async (_d, el) => {
        const f = el.files?.[0];
        if (!f)
            return;
        try {
            ui.obLogo = await readLogo(f);
            refreshPreview();
            rerenderKeepForm();
        }
        catch (e) {
            toast(esc(e.message), 'bad');
        }
    },
    obClearLogo: () => { ui.obLogo = ''; refreshPreview(); rerenderKeepForm(); },
    obPlan: (_d, el) => { const box = document.getElementById('obModules'); if (box)
        box.innerHTML = moduleChecks(plan(el.value).modules); refreshPrice(el.form); },
    // Branch of an existing school: copy the parent's shared details into the onboarding form.
    obBranch: (_d, el) => {
        const f = el.form;
        const t = P.tenants.find(x => x.tenantId === el.value);
        if (!f || !t)
            return;
        const set = (n, v) => { const e = f.querySelector(`[name="${n}"]`); if (e)
            e.value = v; };
        set('org', t.org);
        set('state', t.state);
        set('city', t.city);
        set('affiliation', t.affiliation || '');
        set('adminName', t.admin.name);
        set('adminEmail', t.admin.email);
        set('adminPhone', t.admin.phone);
        const b = f.querySelector('select[name=board]');
        if (b) {
            b.innerHTML = boardOptions(t.board, t.state);
            b.value = boardById(t.board).id;
        }
        const pr = f.querySelector(`input[name=plan][value="${t.plan}"]`);
        if (pr)
            pr.checked = true;
        if (t.schoolType)
            set('schoolType', t.schoolType);
        const box = document.getElementById('obModules');
        if (box)
            box.innerHTML = moduleChecks(plan(t.plan).modules);
        const nameEl = f.querySelector('[name="name"]');
        if (nameEl && !nameEl.value) {
            nameEl.value = `${t.name} — `;
            ui.obName = `${t.name} — `;
            ui.obShort = t.short;
            refreshPreview();
        }
        refreshPrice(f);
        toast(`Copied details from ${t.name}. Add the branch name and campus.`, 'info');
    },
    obPrice: (_d, el) => refreshPrice(el.form),
    ...planActions,
    onboard: async (fd) => {
        const s = (k) => String(fd[k] ?? '');
        if (P.tenants.some(t => t.name.toLowerCase() === s('name').trim().toLowerCase()))
            return toast('A school with this name is already on the platform.', 'bad');
        const input = {
            name: s('name'), short: s('short'), city: s('city'), state: s('state'), board: s('board'), org: s('org'), affiliation: s('affiliation'), udise: s('udise'),
            logo: ui.obLogo || '', plan: s('plan') || 'growth', seats: Number(s('seats')) || 1, trial: s('start') === 'trial',
            adminName: s('adminName'), adminEmail: s('adminEmail'), adminPhone: s('adminPhone'), modules: asList(fd.modules), sample: s('sample') !== 'no', schoolType: s('schoolType'), priceOverride: Number(s('priceOverride')) || undefined,
        };
        let t;
        let creds = null;
        if (server.on) {
            try {
                const r = await onboardRemote({ ...input });
                t = r.tenant;
                creds = { login: r.adminLogin, pw: r.tempPassword };
                await refreshRegistry();
            }
            catch (e) {
                return toast(esc(errMsg(e)), 'bad');
            }
        }
        else
            t = onboard(input);
        ['obName', 'obShort', 'obLogo'].forEach(k => delete ui[k]);
        location.hash = '#/vidya/schools';
        openModal(`${modalHead('School onboarded', `${esc(t.name)} is ready`)}
      <div class="preview-box" style="margin-bottom:16px">${schoolLockup(t, { size: 40, cls: 'lg' })}<div class="school-meta">${esc(t.city)}, ${esc(t.state)} · ${esc(boardById(t.board).short)} · ${esc(plan(t.plan).name)} · ${t.seats.toLocaleString('en-IN')} seats</div></div>
      <div class="list">
        <div class="item"><span class="item-ic ok">${icon('check', 16)}</span><div class="grow small">${input.sample ? 'Isolated data store created with sample records so staff can explore' : 'Empty data store created — the admin imports students and staff under Data import'}</div></div>
        <div class="item"><span class="item-ic ok">${icon('check', 16)}</span><div class="grow small">${t.modules.length} modules switched on for the ${esc(plan(t.plan).name)} plan</div></div>
        <div class="item"><span class="item-ic ok">${icon('check', 16)}</span><div class="grow small">Welcome email queued for ${esc(t.admin.name)} &lt;${esc(t.admin.email)}&gt;</div></div>
        ${creds ? `<div class="item"><span class="item-ic warn">${icon('lock', 16)}</span><div class="grow small">School admin login <code>${esc(creds.login)}</code> · temporary password <code>${esc(creds.pw)}</code><div class="tiny faint">Shown once. They must choose a new password at first sign-in.</div></div></div>` : ''}
        ${t.trialEnds ? `<div class="item"><span class="item-ic info">${icon('clock', 16)}</span><div class="grow small">Trial ends ${fdateY(t.trialEnds)}</div></div>` : ''}
      </div>
      <div class="modal-foot"><button class="btn ${server.on ? 'primary' : ''}" data-act="close">Done</button>${server.on ? '' : `<button class="btn primary" data-act="vOpen" data-id="${t.tenantId}">Open ${esc(t.short)}</button>`}</div>`);
    },
    vResetPlatform: () => { if (confirm('Reset the platform demo? Onboarded schools are removed from the registry.')) {
        resetPlatform();
        toast('Platform demo reset');
        rerender();
    } },
};
// Re-render the onboarding page without losing what was typed.
function rerenderKeepForm() {
    const f = document.querySelector('form[data-form=onboard]');
    if (!f)
        return;
    const vals = {};
    const checks = new Set();
    const radios = {};
    f.querySelectorAll('input, select').forEach(el => {
        if (el instanceof HTMLInputElement && el.type === 'checkbox') {
            if (el.checked)
                checks.add(el.value);
        }
        else if (el instanceof HTMLInputElement && el.type === 'radio') {
            if (el.checked)
                radios[el.name] = el.value;
        }
        else if (el instanceof HTMLInputElement && el.type === 'file') { /* skip */ }
        else
            vals[el.name] = el.value;
    });
    rerender();
    const g = document.querySelector('form[data-form=onboard]');
    if (!g)
        return;
    g.querySelectorAll('input, select').forEach(el => {
        if (el instanceof HTMLInputElement && el.type === 'checkbox')
            el.checked = checks.has(el.value);
        else if (el instanceof HTMLInputElement && el.type === 'radio')
            el.checked = radios[el.name] === el.value;
        else if (!(el instanceof HTMLInputElement && el.type === 'file') && vals[el.name] !== undefined)
            el.value = vals[el.name];
    });
}
