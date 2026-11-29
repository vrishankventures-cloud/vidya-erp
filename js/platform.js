import { provision, tenantKey, todayISO, addDays } from './store.js';
import { SEED_PACKS, setCatalog, packKey } from './packs.js';
const PKEY = 'vidya-platform:v1';
export const VENDOR = { name: 'Vrishank Ventures', product: 'Vidya ERP' };
export const ALL_MODULES = ['admissions', 'attendance', 'academics', 'homework', 'exams', 'fees', 'hrms', 'transport', 'library', 'communication', 'ptm', 'certificates', 'hostel', 'inventory'];
export const MODULE_LABEL = {
    admissions: 'Admissions & CRM', attendance: 'Attendance', academics: 'Timetable & academics', homework: 'Homework', exams: 'Exams & report cards',
    fees: 'Fees & finance', hrms: 'HRMS & payroll', transport: 'Transport', library: 'Library', communication: 'Communication', ptm: 'PTM booking',
    certificates: 'Certificates & TC', hostel: 'Hostel', inventory: 'Inventory & assets',
};
export let P = null;
const listeners = new Set();
export const onPlatformChange = (fn) => listeners.add(fn);
let remote = false;
function save() { if (!remote) {
    try {
        localStorage.setItem(PKEY, JSON.stringify(P));
    }
    catch (e) {
        console.warn(e);
    }
} listeners.forEach(f => f()); }
/** Server mode: the registry comes from the server and is never written to this device. */
export function setPlatformState(p) { P = p; remote = true; listeners.forEach(f => f()); }
export const isRemote = () => remote;
export function loadPlatform() {
    ['vidya-erp:v1', 'vidya-erp:v2'].forEach(k => localStorage.removeItem(k)); // single-school stores from earlier versions
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem(PKEY) || 'null');
    }
    catch {
        saved = null;
    }
    P = saved && saved.v === 1 ? saved : seedPlatform();
    if (P.packs?.length) {
        const have = new Set(P.packs.map(packKey));
        setCatalog([...P.packs, ...SEED_PACKS.filter(p => !have.has(packKey(p)))]);
    }
    if (!saved)
        save();
    return P;
}
/** Demo: keeps the pack catalog (drafts and releases) in the platform registry. */
export function setPlatformPacks(list, what) { P.packs = list; setCatalog(list); audit('BoardPackChanged', what); save(); }
export const tenant = (id) => P.tenants.find(t => t.tenantId === id);
export const plan = (id) => P.plans.find(p => p.id === id) || P.plans[0];
/** The school this device is signed in to; falls back to the first school that is not suspended. */
export function activeTenant() {
    return tenant(P.active || '') || P.tenants.find(t => t.status !== 'suspended') || P.tenants[0];
}
export function setActive(id) { P.active = id; save(); }
export const monthlyRevenue = (t) => t.status === 'active' ? Math.round(Math.max(t.seats, plan(t.plan).minSeats ?? 0) * rateFor(t) / 12) : 0;
export const isProvisioned = (id) => localStorage.getItem(tenantKey(id)) != null;
function audit(action, detail) {
    P.audit.unshift({ id: 'pa' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), actor: 'Platform Admin', action, detail });
    if (P.audit.length > 300)
        P.audit.length = 300;
}
export function slugify(name) {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'school';
}
export function codeFrom(name) {
    const words = name.replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(w => w.length > 1 && !/^(of|the|and)$/i.test(w));
    return (words.map(w => w[0]).join('').slice(0, 4) || 'SCH').toUpperCase();
}
/** Registers a school, provisions its isolated data store and returns the new tenant. */
export function onboard(i) {
    let id = slugify(i.short || i.name);
    let n = 2;
    while (tenant(id))
        id = `${slugify(i.short || i.name)}-${n++}`;
    const t = {
        tenantId: id, name: i.name.trim(), short: (i.short || i.name).trim(), city: i.city.trim(), state: i.state.trim(), board: i.board, org: i.org.trim() || `${i.name.trim()} Trust`,
        affiliation: i.affiliation.trim(), udise: i.udise.trim(), logo: i.logo, code: codeFrom(i.name),
        plan: i.plan, status: i.trial ? 'trial' : 'active', seats: Math.max(1, i.seats), createdAt: Date.now(), trialEnds: i.trial ? addDays(todayISO(), 30) : undefined,
        schoolType: SCHOOL_TYPES.some(x => x.id === i.schoolType) ? i.schoolType : undefined, priceOverride: i.priceOverride && i.priceOverride > 0 ? Math.round(i.priceOverride) : undefined,
        admin: { name: i.adminName.trim(), email: i.adminEmail.trim(), phone: i.adminPhone.trim() }, modules: i.modules.length ? i.modules : plan(i.plan).modules,
    };
    P.tenants.push(t);
    provision(t, i.sample === false);
    audit('SchoolOnboarded', `${t.name} (${t.city}) · ${plan(t.plan).name} · ${t.seats} seats${i.trial ? ' · 30-day trial' : ''}${i.sample === false ? ' · empty' : ''}`);
    save();
    return t;
}
export function setStatus(id, status) {
    const t = tenant(id);
    if (!t)
        return;
    t.status = status;
    if (status !== 'trial')
        t.trialEnds = undefined;
    audit('SchoolStatusChanged', `${t.name} → ${status}`);
    save();
}
export function updateTenant(id, patch) {
    const t = tenant(id);
    if (!t)
        return;
    Object.assign(t, patch);
    if (patch.name)
        t.code = codeFrom(patch.name);
    // keep the school's stored module switches in line with its subscription
    if (patch.modules) {
        try {
            const raw = localStorage.getItem(tenantKey(id));
            if (raw) {
                const st = JSON.parse(raw);
                Object.keys(st.modules || {}).forEach(k => { st.modules[k].on = patch.modules.includes(k); });
                localStorage.setItem(tenantKey(id), JSON.stringify(st));
            }
        }
        catch { /* ignore */ }
    }
    audit('SchoolUpdated', `${t.name}: ${Object.keys(patch).join(', ')}`);
    save();
}
export function resetPlatform() { localStorage.removeItem(PKEY); P = seedPlatform(); save(); }
/** School types offered at onboarding; each plan can price them differently. */
export const SCHOOL_TYPES = [
    { id: 'preschool', name: 'Pre-school', note: 'Pre-Nursery to UKG' },
    { id: 'primary', name: 'Primary', note: 'Up to Class 5' },
    { id: 'k8', name: 'Up to Class 8', note: 'Elementary' },
    { id: 'k10', name: 'Up to Class 10', note: 'Secondary' },
    { id: 'k12', name: 'Up to Class 12', note: 'Senior secondary' },
    { id: 'residential', name: 'Residential', note: 'Boarding school, any classes' },
];
export const schoolTypeName = (id) => SCHOOL_TYPES.find(t => t.id === id)?.name ?? 'Not set';
/** Price per seat per year for a school: negotiated price, else the plan's price for its type, else the plan default. */
export const rateFor = (t, pl) => { const p = pl ?? plan(t.plan); return t.priceOverride ?? (t.schoolType ? p.prices?.[t.schoolType] : undefined) ?? p.pricePerSeat; };
/** Checks a plan before it is saved. */
export function planProblems(p) {
    const out = [];
    if (!/^[a-z0-9-]{2,40}$/.test(p.id))
        out.push('Plan id: 2–40 lower-case letters, digits or dashes.');
    if (!p.name?.trim())
        out.push('Give the plan a name.');
    if (!(p.pricePerSeat >= 0 && p.pricePerSeat <= 100000))
        out.push('Default price must be ₹0–₹1,00,000 per seat.');
    for (const [k, v] of Object.entries(p.prices ?? {})) {
        if (!SCHOOL_TYPES.some(t => t.id === k))
            out.push(`Unknown school type “${k}”.`);
        if (!(v >= 0 && v <= 100000))
            out.push(`${schoolTypeName(k)}: price must be ₹0–₹1,00,000.`);
    }
    if ((p.setupFee ?? 0) < 0 || (p.minSeats ?? 0) < 0)
        out.push('Setup fee and minimum seats can’t be negative.');
    if (!p.modules?.length || p.modules.some(m => !ALL_MODULES.includes(m)))
        out.push('Choose the modules in the plan.');
    return out;
}
/** Demo: platform admin creates or edits a plan. */
export function savePlan(p) {
    const probs = planProblems(p);
    if (probs.length)
        return probs;
    const prev = P.plans.find(x => x.id === p.id);
    const clean = { ...p, name: p.name.trim(), desc: p.desc.trim(), prices: Object.fromEntries(Object.entries(p.prices ?? {}).filter(([, v]) => v > 0)), active: p.active !== false };
    if (prev)
        Object.assign(prev, clean);
    else
        P.plans.push(clean);
    audit(prev ? 'PlanUpdated' : 'PlanCreated', `${clean.name}: default ₹${clean.pricePerSeat}/seat${Object.keys(clean.prices).length ? ` · ${Object.entries(clean.prices).map(([k, v]) => `${schoolTypeName(k)} ₹${v}`).join(', ')}` : ''}${clean.setupFee ? ` · setup ₹${clean.setupFee}` : ''}`);
    save();
    return [];
}
export function seedPlatform() {
    const plans = [
        { id: 'starter', name: 'Starter', pricePerSeat: 600, desc: 'Attendance, academics, fees and communication for single-campus schools.', modules: ['attendance', 'academics', 'fees', 'communication'], prices: { preschool: 450, primary: 550, k12: 700 }, setupFee: 15000, minSeats: 100 },
        { id: 'growth', name: 'Growth', pricePerSeat: 1100, desc: 'Adds exams, homework, admissions, HRMS & payroll, transport, library and PTM.', modules: ALL_MODULES, prices: { preschool: 800, primary: 950, k12: 1250, residential: 1450 }, setupFee: 35000, minSeats: 200 },
        { id: 'enterprise', name: 'Enterprise', pricePerSeat: 1600, desc: 'Everything in Growth plus multi-campus groups, SSO and priority support.', modules: ALL_MODULES, prices: { k12: 1750, residential: 1950 }, setupFee: 75000, minSeats: 500 },
    ];
    const day = 86400000;
    const base = (o) => ({
        org: `${o.short} Education Trust`, affiliation: '', udise: '', logo: '', code: codeFrom(o.name), createdAt: Date.now() - 200 * day,
        admin: { name: 'Anita Rao', email: `admin@${o.tenantId}.example`, phone: '98450 00000' }, modules: plans.find(p => p.id === o.plan).modules, ...o,
    });
    const tenants = [
        base({ tenantId: 'greenwood', name: 'Greenwood Public School', short: 'Greenwood', city: 'Bengaluru', state: 'Karnataka', board: 'CBSE', plan: 'growth', status: 'active', seats: 1240, schoolType: 'k10', affiliation: '830XXX', udise: '29200XXXXXX', code: 'GPS', createdAt: Date.now() - 410 * day }),
        base({ tenantId: 'lakeview', name: 'Lakeview International School', short: 'Lakeview', city: 'Mysuru', state: 'Karnataka', board: 'CISCE', plan: 'enterprise', status: 'active', seats: 2100, schoolType: 'k12', createdAt: Date.now() - 300 * day, admin: { name: 'Rohit Menon', email: 'admin@lakeview.example', phone: '98860 00000' } }),
        base({ tenantId: 'sunrise', name: 'Sunrise Vidyalaya', short: 'Sunrise', city: 'Hubballi', state: 'Karnataka', board: 'KSEAB', plan: 'starter', status: 'active', seats: 860, schoolType: 'k10', createdAt: Date.now() - 150 * day, admin: { name: 'Shalini Patil', email: 'office@sunrise.example', phone: '94480 00000' } }),
        base({ tenantId: 'ashoka', name: 'Ashoka Valley School', short: 'Ashoka Valley', city: 'Pune', state: 'Maharashtra', board: 'CBSE', plan: 'growth', status: 'trial', seats: 450, schoolType: 'k12', createdAt: Date.now() - 12 * day, trialEnds: addDays(todayISO(), 18), admin: { name: 'Vikram Deshpande', email: 'it@ashoka.example', phone: '98220 00000' } }),
        base({ tenantId: 'riverside', name: 'Riverside Academy', short: 'Riverside', city: 'Mangaluru', state: 'Karnataka', board: 'CBSE', plan: 'starter', status: 'suspended', seats: 380, schoolType: 'k10', createdAt: Date.now() - 260 * day, admin: { name: 'Joseph Pinto', email: 'principal@riverside.example', phone: '99000 00000' } }),
    ];
    return {
        v: 1, tenants, plans, active: 'greenwood',
        audit: [
            { id: 'pa1', at: Date.now() - 12 * day, actor: 'Platform Admin', action: 'SchoolOnboarded', detail: 'Ashoka Valley School (Pune) · Growth · 450 seats · 30-day trial' },
            { id: 'pa2', at: Date.now() - 20 * day, actor: 'Platform Admin', action: 'SchoolStatusChanged', detail: 'Riverside Academy → suspended (invoice 60 days overdue)' },
        ],
    };
}
