// Vidya ERP — data store, seed data, event bus and domain actions.
// One shared record set: every portal reads and writes the same state, and every
// domain action publishes an event whose effects reach the other modules.
import { boardById, schemeById, gradeIn, SCHEMES } from './boards.js';
/** Current academic year (from the school's years; updated when a school loads or the year changes). */
export let AY = '2026-27';
/** Year-end promotion moves the school to the next academic year. */
export function setYear(id) { AY = id; }
/** Identity of the school whose data is loaded. Mutated in place by load() so every view reads the current tenant. */
export const SCHOOL = { tenantId: '', name: '', short: '', city: '', state: '', board: 'CBSE', org: '', affiliation: '', udise: '', logo: '', code: 'SCH' };
export const SUBJECTS = ['English', 'Hindi', 'Kannada', 'Mathematics', 'Science', 'Social Science', 'Computer'];
/** Every section of the loaded school, in class order. Rebuilt in place whenever classes change. */
export const SECTIONS = [];
export const PRE_SUBJECTS = ['English', 'Numbers', 'EVS', 'Rhymes', 'Art & craft', 'Play', 'Hindi'];
/** Standard classes a school can run, Pre-Nursery to Class 10. */
export const STANDARD_CLASSES = [
    { id: 'pn', name: 'Pre-Nursery', level: -3, wing: 'Pre-primary', tuition: 15000, code: 'PN' },
    { id: 'nur', name: 'Nursery', level: -2, wing: 'Pre-primary', tuition: 15000, code: 'NUR' },
    { id: 'lkg', name: 'LKG', level: -1, wing: 'Pre-primary', tuition: 16500, code: 'LKG' },
    { id: 'ukg', name: 'UKG', level: 0, wing: 'Pre-primary', tuition: 16500, code: 'UKG' },
    // Preschool programme presets (e.g. EuroKids-style). Offered when adding a class, but not
    // seeded into the K-12 demo school and not part of the bulk "add standard classes".
    { id: 'pg', name: 'Play Group', level: -4, wing: 'Pre-primary', tuition: 15000, code: 'PG', program: true },
    { id: 'eknur', name: 'Nursery (programme)', level: -3, wing: 'Pre-primary', tuition: 15000, code: 'EKN', program: true },
    { id: 'ejr', name: 'Euro Junior', level: -2, wing: 'Pre-primary', tuition: 16500, code: 'EJR', program: true },
    { id: 'esr', name: 'Euro Senior', level: -1, wing: 'Pre-primary', tuition: 16500, code: 'ESR', program: true },
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({
        id: `c${n}`, name: `Class ${n}`, level: n, wing: (n <= 5 ? 'Primary' : n <= 8 ? 'Middle' : 'Secondary'),
        tuition: n <= 5 ? 18000 : n <= 7 ? 21000 : n === 8 ? 24000 : 27000, code: String(n),
    })),
];
export const WINGS = ['Pre-primary', 'Primary', 'Middle', 'Secondary'];
const SEEDED_SECTIONS = { c6: ['A'], c7: ['A'], c8: ['A', 'B'], c9: ['A'], c10: ['A'] };
const SEEDED_IDS = ['6A', '7A', '8A', '8B', '9A', '10A'];
/** Section id from a class and letter: "8B" for classes 1–10, "LKG-A" for pre-primary and custom classes. */
export function sectionId(c, letter) {
    const std = c.custom ? undefined : STANDARD_CLASSES.find(x => x.id === c.id);
    if (std && std.level > 0)
        return `${std.code}${letter}`;
    return `${std ? std.code : (c.code || c.id.toUpperCase())}-${letter}`;
}
export function defaultClasses() {
    return STANDARD_CLASSES.filter(c => !c.program).map(c => ({
        id: c.id, name: c.name, level: c.level, wing: c.wing, tuition: c.tuition,
        sections: (SEEDED_SECTIONS[c.id] || []).map(l => { const id = sectionId(c, l); return { id, name: l, capacity: 40, slot: SEEDED_IDS.indexOf(id) }; }),
    }));
}
export function syncSections(classes = S.classes) {
    SECTIONS.length = 0;
    classes.slice().sort((a, b) => a.level - b.level).forEach(c => c.sections.forEach(x => SECTIONS.push(x.id)));
}
export function classOfSection(sec) { return S.classes.find(c => c.sections.some(x => x.id === sec)); }
export const sectionDef = (sec) => classOfSection(sec)?.sections.find(x => x.id === sec);
/** Sections that have students enrolled — the ones attendance, marks and dashboards track. */
export const enrolledSections = () => SECTIONS.filter(sec => S.students.some(s => s.sec === sec));
/** Subjects taught in a section: the class's own list from the subject master, else the wing's defaults. */
export const subjectsFor = (sec) => { const c = classOfSection(sec); return c?.subjects?.length ? c.subjects : c?.wing === 'Pre-primary' ? PRE_SUBJECTS : SUBJECTS; };
/** Subjects one student takes: the class's subjects without the elective options they didn't choose. */
export function subjectsOfStudent(sid) {
    const s = S.students.find(x => x.id === sid);
    if (!s)
        return [];
    const c = classOfSection(s.sec);
    const all = subjectsFor(s.sec);
    if (!c?.electives?.length)
        return all;
    const unchosen = new Set(c.electives.flatMap(g => g.options.filter(o => !(s.electives?.[g.name] ?? []).includes(o))));
    return all.filter(x => !unchosen.has(x));
}
/** Does this student take the subject (electives respected)? */
export const takes = (sid, sub) => subjectsOfStudent(sid).includes(sub);
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const PERIODS = [
    { s: '08:30', e: '09:10' }, { s: '09:10', e: '09:50' }, { s: '09:50', e: '10:30' },
    { s: '10:45', e: '11:25' }, { s: '11:25', e: '12:05' }, { s: '12:40', e: '13:20' }, { s: '13:20', e: '14:00' },
];
export const STAGES = ['Enquiry', 'Applied', 'Test', 'Offer', 'Accepted', 'Admitted'];
/** Admissions hooks (filled in by admissions.ts): checks before admitting, and what follows it. */
export const admissionHooks = { canConfirm: (_e) => null, afterConfirm: (_e, _s) => [] };
export const ATT_LABEL = { P: 'Present', A: 'Absent', T: 'Late', L: 'Leave', H: 'Half day', OD: 'On duty', M: 'Medical', Late: 'Late', Half: 'Half day' };
/** Where the code runs: the server sets this so test-mode shortcuts (demo locations) can be refused on real schools. */
/** Who may correct a submitted register: attendance approvers in the School portal (coordinator, principal) or the admin — not Teacher-portal roles, whose approval right covers student leave. */
export function canApproveRegister() {
    if (S.session?.portal === 'admin')
        return true;
    const role = S.roles.find(r => r.id === S.staff.find(x => x.id === S.session?.userId)?.role);
    return !!role && role.portal !== 'Teacher' && !!role.perms.attendance?.includes('approve');
}
export const RUNTIME = { server: false };
/** Staff holding a role, by role id (used to route alerts to the coordinator, HR, ...). */
/** People acting today for these staff members under an active delegation. */
export const delegatesOf = (ids) => { const d = todayISO(); return (S.delegations ?? []).filter(x => ids.includes(x.from) && x.fromDate <= d && x.toDate >= d).map(x => x.to); };
/** Staff holding a role (current staff only), plus anyone they have delegated to today. */
export const roleHolders = (...roleIds) => {
    const base = S.staff.filter(x => !x.left && x.role && roleIds.includes(x.role)).map(x => x.id);
    return [...new Set([...base, ...delegatesOf(base)])];
};
/** Who a request for these roles goes to: their holders and delegates, else the principal, else the school admin. */
export const routeTo = (...roleIds) => { const r = roleHolders(...roleIds); if (r.length)
    return r; const p = roleHolders('principal'); return p.length ? p : ['usr_admin']; };
/** Whoever holds the principal role today (with delegates), never a fixed person. */
export const principals = () => routeTo('principal');
/** The signed-in person and everyone who has delegated their approvals to them today. */
export function actingFor() { const id = me(); const d = todayISO(); return [id, ...(S.delegations ?? []).filter(x => x.to === id && x.fromDate <= d && x.toDate >= d).map(x => x.from)]; }
/** Modules register what is waiting for the signed-in person (see the Approvals inbox). */
export const inboxSources = [];
export const otherRequests = () => inboxSources.flatMap(f => { try {
    return f();
}
catch {
    return [];
} }).sort((a, b) => b.at - a.at);
export const USERS = {
    admin: { id: 'usr_admin', name: 'Anita Rao', role: 'School Super Admin' },
    school: { id: 'stf_principal', name: 'Dr. Meera Iyer', role: 'Principal' },
    teacher: { id: 'stf_priya', name: 'Priya Nair', role: 'Class Teacher · 8A · Mathematics' },
    student: { id: 'stu_aarav', name: 'Aarav Sharma', role: 'Class 8A · Roll 1' },
    parent: { id: 'par_rajesh', name: 'Rajesh Sharma', role: 'Parent · Aarav & Diya' },
};
/** Each school's records live under their own storage key: data is never shared between tenants. */
export const tenantKey = (tenantId) => `vidya-erp:v3:${tenantId}`;
let KEY = '';
export let S = null; // assigned by load() before any use
const listeners = new Set();
export const subscribe = (fn) => listeners.add(fn);
let saveTimer;
const hasStorage = typeof localStorage !== 'undefined';
/** Where the on-device copy is kept (browser only; the server persists to PostgreSQL itself). */
function persist() { if (!hasStorage || !KEY)
    return; try {
    localStorage.setItem(KEY, JSON.stringify(S));
}
catch (e) {
    console.warn(e);
} }
export function commit() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 60);
    listeners.forEach(f => f());
}
function schoolOf(t) {
    const { tenantId, name, short, city, state, board, org, affiliation, udise, logo, code } = t;
    return { tenantId, name, short, city, state, board, org, affiliation, udise, logo, code };
}
/** Loads (or provisions) the records of one school and makes it the active tenant. */
export function load(t) {
    if (saveTimer) {
        clearTimeout(saveTimer);
        if (S)
            persist();
    }
    KEY = tenantKey(t.tenantId);
    let saved = null;
    try {
        saved = hasStorage ? JSON.parse(localStorage.getItem(KEY) || 'null') : null;
    }
    catch {
        saved = null;
    }
    S = saved && saved.v === 1 && saved.school ? saved : seed(t);
    if (!S.classes)
        S.classes = defaultClasses(); // data saved before classes were configurable
    migrateRoles();
    runLoadHooks(S);
    syncSections();
    S.school = schoolOf(t); // the platform registry is the source of truth for branding
    Object.assign(SCHOOL, S.school);
    USERS.admin.name = t.admin.name;
    persist();
    return S;
}
/** Builds a fresh school data set (sample records) for a tenant. Used by onboarding on the server. */
/** Modules added later register here to fill in their data whenever a school is loaded or created. */
const loadHooks = [];
export const onSchoolLoad = (fn) => { loadHooks.push(fn); };
function runLoadHooks(st) { const cur = st.years?.find(y => y.status === 'current'); if (cur)
    AY = cur.id; const sample = st.staff.some(x => x.id === 'stf_principal'); loadHooks.forEach(f => f(st, { sample })); }
/** Builds a school data set: sample records for exploring, or `empty` for a real school that will import its own. */
export function createSchoolState(t, opts = {}) {
    const prev = S;
    const st = seed(t);
    S = st;
    if (opts.empty)
        emptyOut(st);
    migrateRoles();
    runLoadHooks(st);
    S = prev;
    if (S)
        syncSections();
    return st;
}
/** Strips the sample people and records, keeping configuration (classes, roles, policies, exams, modules). */
function emptyOut(st) {
    st.staff = [];
    st.students = [];
    st.att = {};
    st.staffAtt = {};
    st.demands = [];
    st.receipts = [];
    st.homework = [];
    st.circulars = [];
    st.notifications = [];
    st.leaves = [];
    st.studentLeaves = [];
    st.regs = [];
    st.enquiries = [];
    st.loans = [];
    st.subs = [];
    st.payroll = {};
    st.events = [];
    st.audit = [];
    st.books = [];
    st.routes = [];
    st.ptm = { ...st.ptm, bookings: {} };
    st.classes.forEach(c => { c.sections = []; });
    st.marks = Object.fromEntries(st.exams.map(e => [e.id, {}]));
    st.seq = { receipt: 0, adm: 0 };
    st.allocations = {};
    st.timetable = {};
    st.emptySchool = true;
}
/** Makes `state` the working data (server: once per request, before running an action). */
export function useState(state, t, session = null) {
    S = state;
    KEY = '';
    if (!S.classes)
        S.classes = defaultClasses();
    migrateRoles();
    runLoadHooks(S);
    syncSections();
    if (t) {
        S.school = schoolOf(t);
        USERS.admin.name = t.admin.name;
    }
    Object.assign(SCHOOL, S.school);
    S.session = session;
    return S;
}
/** Replaces the working data with a newer copy without resetting the session (browser, after a server update). */
export function replaceState(state) {
    const sess = S?.session ?? null;
    S = state;
    S.session = sess;
    syncSections();
    Object.assign(SCHOOL, S.school);
    listeners.forEach(f => f());
}
/** Creates a new school's records without switching the active tenant. */
export function provision(t, empty = false) {
    const prev = S, prevKey = KEY;
    S = createSchoolState(t, { empty });
    KEY = tenantKey(t.tenantId);
    persist();
    S = prev;
    KEY = prevKey;
    if (S)
        syncSections();
}
export function resetDemo(t) { S = seed(t); KEY = tenantKey(t.tenantId); load(t); }
/** Next free admission number: skips numbers already used (e.g. entered by hand or imported). */
export function nextAdmissionNo(taken = new Set(S.students.map(x => x.adm.toLowerCase()))) {
    let no;
    do
        no = `${SCHOOL.code}/${todayISO().slice(0, 4)}/${String(++S.seq.adm).padStart(4, '0')}`;
    while (taken.has(no.toLowerCase()));
    return no;
}
// ---------- utilities ----------
let uidN = 0;
export const uid = (p) => `${p}_${Date.now().toString(36)}${(uidN++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
export const localISO = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const todayISO = () => localISO();
export const addDays = (iso, n) => { const d = new Date(iso + 'T00:00'); d.setDate(d.getDate() + n); return localISO(d); };
export const dayIdx = (iso) => new Date(iso + 'T00:00').getDay() - 1; // Mon=0 … Sat=5, Sun=-1
export const nowHM = () => new Date().toTimeString().slice(0, 5);
export const monthKey = (iso = todayISO()) => iso.slice(0, 7);
export const dfmt = (iso) => new Date(iso + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
export const rupee = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
export function dateRange(a, b) { const out = []; let d = a; while (d <= b && out.length < 60) {
    out.push(d);
    d = addDays(d, 1);
} return out; }
export function nextWorkingDay(iso, n = 1) { let d = iso; let k = 0; while (k < n) {
    d = addDays(d, 1);
    if (dayIdx(d) >= 0 && (!S?.calendar || isWorkingDay(d)))
        k++;
} return d; }
function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
// ---------- lookups ----------
export function must(v, what = 'record') { if (v == null)
    throw new Error(`Missing ${what}`); return v; }
export const student = (id) => S.students.find(s => s.id === id);
export const staff = (id) => S.staff.find(s => s.id === id);
/** Students currently on a section's register (those who left with a TC are excluded). */
export const studentsOf = (sec) => S.students.filter(s => s.sec === sec && !s.left).sort((a, b) => a.roll - b.roll);
export const teachingStaff = () => S.staff.filter(s => s.subjects.length);
export const classTeacherOf = (sec) => S.staff.find(s => s.classTeacher === sec);
/** Portals whose users are individual staff members, each holding one role from Admin → Roles & access. */
export const STAFF_PORTALS = { School: 'school', Teacher: 'teacher' };
/** Default sign-in for a staff portal when no specific person was chosen. */
const DEFAULT_STAFF_USER = { school: 'stf_principal', teacher: 'stf_priya' };
/** The signed-in person: a specific staff member in the School or Teacher portal, otherwise the portal's demo user. */
export function currentUser() {
    const sess = S.session;
    if (!sess)
        return { id: '', name: 'System', role: '' };
    if (sess.portal === 'school' || sess.portal === 'teacher') {
        const st = S.staff.find(x => x.id === (sess.userId || DEFAULT_STAFF_USER[sess.portal]));
        if (st)
            return { id: st.id, name: st.name, role: roleName(st.role) || st.desig };
    }
    if (sess.portal === 'student' && sess.userId) {
        const st = S.students.find(x => x.id === sess.userId);
        if (st)
            return { id: st.id, name: st.name, role: `Class ${st.sec} · Roll ${st.roll}` };
    }
    if (sess.portal === 'parent' && sess.userId) {
        const kids = S.students.filter(x => x.parentId === sess.userId);
        if (kids.length)
            return { id: sess.userId, name: kids[0].guardian.name, role: `Parent · ${kids.map(k => k.name.split(' ')[0]).join(' & ')}` };
    }
    if (sess.portal === 'admin' && sess.userId === 'usr_public')
        return { id: 'usr_public', name: 'Online form', role: 'Public' };
    if (sess.portal === 'admin' && sess.userId === 'usr_system')
        return { id: 'usr_system', name: 'Platform team', role: 'Platform' };
    if (sess.portal === 'admin' && sess.userId)
        return { ...USERS.admin, id: sess.userId };
    return USERS[sess.portal];
}
export const roleName = (id) => S.roles.find(r => r.id === id)?.name ?? '';
export const me = () => currentUser().id;
export const actorName = () => currentUser().name;
/** Role id of the signed-in person, matched against Admin → Roles & access. */
export function currentRole() {
    const p = S.session?.portal;
    if (p === 'school')
        return S.staff.find(x => x.id === me())?.role ?? 'principal';
    if (p === 'teacher')
        return S.staff.find(x => x.id === me())?.role ?? 'classteacher';
    return { admin: 'admin', student: 'student', parent: 'parent' }[p ?? ''] ?? '';
}
/** Permission check against the role catalogue; the school super admin can do everything. */
export function can(module, action) {
    const role = currentRole();
    if (role === 'admin')
        return true;
    return !!S.roles.find(r => r.id === role)?.perms[module]?.includes(action);
}
export const holdersOfRole = (roleId) => S.staff.filter(st => st.role === roleId);
export const holdersOf = (module, action) => S.staff.filter(st => st.role && S.roles.find(r => r.id === st.role)?.perms[module]?.includes(action)).map(st => st.name);
export const childrenOf = (pid) => S.students.filter(s => s.parentId === pid);
/** Template allocation used until the school edits it: the seeded sections' subject teachers. */
function defaultTeacher(sec, sub) {
    if (!SEEDED_IDS.includes(sec))
        return ''; // new sections start unassigned
    return {
        English: 'stf_lata', Hindi: 'stf_sunita', Kannada: 'stf_manju',
        Mathematics: ['6A', '7A'].includes(sec) ? 'stf_deepak' : 'stf_priya',
        Science: ['8A', '8B'].includes(sec) ? 'stf_arun' : 'stf_kavitha',
        'Social Science': 'stf_ravi', Computer: 'stf_farah',
    }[sub] ?? '';
}
/** The teacher allocated to a subject in a section ('' when unassigned). */
// The timetable editor works on a draft; everyone else sees the published timetable.
let TT_DRAFT = false;
/** Runs fn reading (and validating against) the unpublished timetable draft, if there is one. */
function ensureDraft() { S.ttDraft ||= { timetable: {}, allocations: {}, by: actorName(), at: Date.now(), changes: [] }; }
/** Publishes the timetable draft: live periods and teachers change, and everyone affected is told. */
export function publishTimetableDraft() {
    const d = S.ttDraft;
    if (!d)
        return null;
    const before = new Map();
    const after = new Map();
    const snap = (m) => SECTIONS.forEach(sec => { for (let di = 0; di < DAY_COUNT; di++)
        for (let pi = 0; pi < periodsInDay(di); pi++) {
            const sub = subjectAt(sec, di, pi);
            m.set(`${sec}|${di}|${pi}`, sub ? `${sub}|${teacherFor(sec, sub)}` : '');
        } });
    snap(before);
    for (const [sec, t] of Object.entries(d.timetable))
        for (const [k, sub] of Object.entries(t)) {
            const [di, pi] = k.split('-').map(Number);
            (S.timetable ||= {})[sec] ||= {};
            if (sub === templateSubject(sec, di, pi))
                delete S.timetable[sec][k];
            else
                S.timetable[sec][k] = sub;
        }
    for (const [sec, a] of Object.entries(d.allocations))
        Object.assign(((S.allocations ||= {})[sec] ||= {}), a);
    S.ttDraft = undefined;
    snap(after);
    const secs = new Set();
    const teachers = new Set();
    after.forEach((v, k) => { const b = before.get(k) ?? ''; if (b === v)
        return; secs.add(k.split('|')[0]); [b, v].forEach(x => { const t = x.split('|')[1]; if (t)
        teachers.add(t); }); });
    return { secs: [...secs], teachers: [...teachers], changes: d.changes };
}
export function withDraft(fn) { const was = TT_DRAFT; TT_DRAFT = !!S.ttDraft; try {
    return fn();
}
finally {
    TT_DRAFT = was;
} }
export function teacherFor(sec, sub) {
    const d = TT_DRAFT ? S.ttDraft?.allocations?.[sec] : undefined;
    if (d && sub in d)
        return d[sub];
    const a = S.allocations?.[sec];
    if (a && sub in a)
        return a[sub];
    return defaultTeacher(sec, sub);
}
/** Subject in a period, or null for a free period / no school. Edited periods override the generated template. */
export function subjectAt(sec, di, pi) {
    if (di < 0)
        return null;
    if (di === 5 && pi > 4)
        return null; // Saturday: 5 periods
    const dk = `${di}-${pi}`;
    const draft = TT_DRAFT ? S.ttDraft?.timetable?.[sec] : undefined;
    const o = draft && dk in draft ? draft[dk] : S.timetable?.[sec]?.[dk];
    if (o !== undefined)
        return o || null;
    return templateSubject(sec, di, pi);
}
export function templateSubject(sec, di, pi) {
    const si = sectionDef(sec)?.slot ?? SECTIONS.indexOf(sec);
    const subs = subjectsFor(sec);
    return subs[(pi + di * 2 + si) % subs.length];
}
export const teacherAt = (sec, di, pi) => { const sub = subjectAt(sec, di, pi); return sub ? teacherFor(sec, sub) : ''; };
/** The other section a teacher is already teaching in that period, if any. */
export function busyIn(staffId, di, pi, exceptSec) {
    if (!staffId)
        return undefined;
    return SECTIONS.find(s => s !== exceptSec && teacherAt(s, di, pi) === staffId);
}
export const DAY_COUNT = 6;
export const periodsInDay = (di) => di === 5 ? 5 : PERIODS.length;
export function teacherLoad(staffId) {
    let n = 0;
    for (let di = 0; di < DAY_COUNT; di++)
        for (let pi = 0; pi < periodsInDay(di); pi++)
            if (SECTIONS.some(s => teacherAt(s, di, pi) === staffId))
                n++;
    return n;
}
/** Every period where a teacher is booked in two sections at once. */
export function clashes() {
    const out = [];
    for (let di = 0; di < DAY_COUNT; di++)
        for (let pi = 0; pi < periodsInDay(di); pi++) {
            const by = {};
            SECTIONS.forEach(s => { const t = teacherAt(s, di, pi); if (t)
                (by[t] ||= []).push(s); });
            Object.entries(by).forEach(([staffId, secs]) => { if (secs.length > 1)
                out.push({ staffId, di, pi, secs }); });
        }
    return out;
}
export function slotsFor(staffId, iso) {
    const di = dayIdx(iso);
    const out = [];
    if (S.calendar && !isWorkingDay(iso, 'students'))
        return out; // holiday or vacation: no periods
    PERIODS.forEach((_p, pi) => {
        SECTIONS.forEach(sec => {
            const sub = subjectAt(sec, di, pi);
            if (sub && teacherFor(sec, sub) === staffId) {
                const cover = S.subs.find(x => x.date === iso && x.period === pi && x.sec === sec && x.from === staffId && x.status !== 'proposed');
                out.push({ pi, sec, sub, ...periodsFor(sec)[pi], coveredBy: cover?.to });
            }
        });
        S.subs.filter(x => x.date === iso && x.period === pi && x.to === staffId && x.status !== 'proposed')
            .forEach(x => out.push({ pi, sec: x.sec, sub: x.subject, ...periodsFor(x.sec)[pi], substitute: true, for: x.from }));
    });
    return out.sort((a, b) => a.pi - b.pi);
}
// ---------- derived metrics ----------
export function studentAttPct(sid) {
    const s = student(sid);
    let p = 0, t = 0;
    const yr = S.years?.find(y => y.id === AY);
    // this academic year only; present, late and on duty count as present; half day as half; medical absence is condoned (not counted)
    Object.entries(S.att).filter(([d]) => !yr || (d >= yr.start && d <= yr.end)).map(([, day]) => day).forEach(day => { const v = day[s.sec]?.submitted && day[s.sec].marks[sid]; if (!v || v === 'M')
        return; t++; if (v === 'P' || v === 'T' || v === 'OD')
        p++;
    else if (v === 'H')
        p += 0.5; });
    return t ? Math.round((p / t) * 1000) / 10 : 100;
}
export function studentAttDays(sid) {
    const s = student(sid);
    return Object.entries(S.att).filter(([, d]) => d[s.sec]?.submitted).map(([date, d]) => ({ date, v: d[s.sec].marks[sid] })).sort((a, b) => a.date.localeCompare(b.date));
}
export function sectionAttToday(sec) {
    const d = S.att[todayISO()]?.[sec];
    if (!d?.submitted)
        return null;
    const vals = Object.values(d.marks);
    const p = vals.filter(v => v === 'P' || v === 'T').length;
    return { present: p, total: vals.length, pct: vals.length ? Math.round(p / vals.length * 100) : 0, at: d.at, by: d.by, late: d.late };
}
/** Filled in by the fee engine (fees.ts) so domain actions here can raise fees without importing it. */
export const feeHooks = {
    forNew: (_s) => 'No fee structure loaded',
    lateFeeApplies: (d) => d.head === 'Tuition fee',
    /** Refuses a collection (e.g. the counter day is closed). */
    canCollect: (_online) => null,
    /** Next receipt number for a date (financial-year series once finance is loaded). */
    receiptNo: (_date) => { S.seq.receipt++; return `RCT/${AY}/${String(S.seq.receipt).padStart(5, '0')}`; },
    /** Ledger postings. */
    onReceipt: (_r, _ds) => { },
    onPayroll: (_month) => { },
    /** Message when fees would exceed a class's approved cap. */
    capCheck: () => null,
};
/**
 * Approval chains (filled in by workflow.ts). Actions that start a request call `start`; a request's final
 * decision runs the original domain function registered in `finals` (captured before the app wraps actions).
 * `blocks` stops a direct decision on something that is in a chain.
 */
export const approvals = {
    start: (_kind, _ref, _title, _meta, _by) => { },
    blocks: (_ref) => false,
    finals: {},
    cancels: {},
};
const inChain = (ref, what) => { if (approvals.blocks(ref))
    throw new Error(`This ${what} goes through its approval chain. Decide it in Approvals.`); };
/** Financial year (April–March) of a date, e.g. 2026-27. */
export const fyOf = (iso) => { const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)); const a = m >= 4 ? y : y - 1; return `${a}-${String((a + 1) % 100).padStart(2, '0')}`; };
export function lateFee(d) {
    if (d.status === 'paid')
        return d.latePaid || 0;
    if (d.lateWaived)
        return 0;
    if (!feeHooks.lateFeeApplies(d))
        return 0; // charged on the heads the fee structure marks for late fees (tuition by default)
    const days = Math.floor((+new Date(todayISO()) - +new Date(d.due)) / 86400000);
    return days > 0 ? Math.min(days * S.policy.fee.lateFeePerDay, S.policy.fee.lateFeeCap) : 0;
}
export const demandsOf = (sid) => S.demands.filter(d => d.sid === sid).sort((a, b) => a.due.localeCompare(b.due));
export const duesOf = (sid) => demandsOf(sid).filter(d => d.status !== 'paid');
export function outstanding(sid) { return duesOf(sid).filter(d => d.due <= addDays(todayISO(), 45)).reduce((a, d) => a + d.amount + lateFee(d), 0); }
/** Set by exams.ts: who is told when a teacher submits marks. */
export const marksHooks = { submitted: (_exam, _sec, _sub) => { } };
/** Set by packs.ts: the board pack and stage in force for a section (or the school's top class). */
export const boardHooks = { resolve: (_sec) => null };
/** The rules in force for a section: its attached board pack, then any adjustments the school admin made. */
export function activeBoard(sec) {
    const p = boardHooks.resolve(sec);
    const board = p?.board ?? boardById(SCHOOL.board);
    const r = S?.boardRules;
    return { board, label: p?.label ?? board.short, scheme: schemeById(r?.scheme ?? p?.scheme ?? board.scheme), passPct: r?.passPct ?? p?.passPct ?? board.passPct, attendancePct: r?.attendancePct ?? p?.attendancePct ?? board.attendancePct, internal: r?.internal ?? p?.internal ?? board.internal };
}
/** Grade for a percentage under the grading scheme in force for the section. */
export function gradeOf(pct, sec) { return gradeIn(activeBoard(sec).scheme, pct).grade; }
/** Attendance a student needs to sit board exams (0 when the board sets none). */
export const attendanceMin = (sec) => activeBoard(sec).attendancePct;
/** Numeric score, or null when absent / not published. */
export function markNum(exam, sec, sub, sid) { const v = markOf(exam, sec, sub, sid); return typeof v === 'number' ? v : null; }
export const examMax = (id) => S.exams.find(e => e.id === id)?.max ?? 1;
export function markOf(exam, sec, sub, sid) {
    const m = S.marks[exam]?.[sec]?.[sub];
    if (!m || m.status !== 'locked')
        return null;
    // families see marks once the section's results are published (and not held)
    const portal = S.session?.portal;
    if (portal === 'parent' || portal === 'student') {
        const p = S.exams.find(e => e.id === exam)?.published?.[sec];
        if (!p || p.held.includes(sid))
            return null;
    }
    return m.entries[sid];
}
// ---------- payroll ----------
/**
 * Is there school (for students) or work (for staff) on this date? Follows the school calendar: weekly days off
 * (and second Saturdays if set), holidays, vacations (students only), and 'working' overrides for a usual day off.
 */
export function isWorkingDay(iso, who = 'students') {
    const hits = (S.calendar ?? []).filter(e => e.from <= iso && e.to >= iso && (e.who === 'all' || e.who === who));
    if (hits.some(e => e.kind === 'working'))
        return true;
    const d = new Date(iso + 'T00:00');
    const wd = d.getDay();
    const wk = S.week ?? { off: [0], secondSatOff: false };
    if (wk.off.includes(wd))
        return false;
    if (wk.secondSatOff && wd === 6 && d.getDate() >= 8 && d.getDate() <= 14)
        return false;
    return !hits.some(e => e.kind === 'holiday' || (e.kind === 'vacation' && who === 'students'));
}
/** Calendar entries on a date (for notices like “Holiday: Republic Day”). */
export const calendarOn = (iso) => (S.calendar ?? []).filter(e => e.from <= iso && e.to >= iso);
/** Bell times for a section's wing (the same number of teaching periods in every wing). */
export const periodsFor = (sec) => { const w = classOfSection(sec)?.wing; return (w && S.bells?.[w]) || PERIODS; };
/** Can this staff member mark this section's register? The class teacher, or the co-class teacher. */
export const canMarkRegister = (staffId, sec) => S.staff.find(x => x.id === staffId)?.classTeacher === sec || sectionDef(sec)?.coTeacher === staffId;
export function workingDays(month) {
    const [y, m] = month.split('-').map(Number);
    const days = new Date(y, m, 0).getDate();
    let n = 0;
    for (let d = 1; d <= days; d++)
        if (isWorkingDay(`${month}-${String(d).padStart(2, '0')}`, 'staff'))
            n++;
    return n;
}
function incomeTaxNew(annual) {
    const taxable = Math.max(0, annual - 75000);
    if (taxable <= 1200000)
        return 0; // section 87A rebate under the new regime
    const slabs = [[400000, 0], [800000, .05], [1200000, .10], [1600000, .15], [2000000, .20], [2400000, .25], [Infinity, .30]];
    let tax = 0, prev = 0;
    for (const [lim, rate] of slabs) {
        if (taxable > prev)
            tax += (Math.min(taxable, lim) - prev) * rate;
        prev = lim;
    }
    return tax * 1.04;
}
/** Set by payroll.ts: the statutory slip, and what happens around locking. */
export const slipHooks = { canLock: () => null, afterLock: () => [] };
/** Set by payroll.ts: leave day counting (half days, sandwich rule) and eligibility. */
export const leaveHooks = { noBalance: () => false, allowed: () => null };
export function computeSlip(st, month) {
    if (slipHooks.compute)
        return slipHooks.compute(st, month);
    const wd = workingDays(month);
    const days = Object.entries(S.staffAtt).filter(([d]) => d.startsWith(month)).map(([, v]) => v[st.id]?.status);
    const late = days.filter(x => x === 'Late').length;
    const perHalf = S.policy.attendance.latesPerHalfDay ?? 0;
    // absences, half days (½ day each), late marks beyond the allowance (½ day per N lates) and leave without balance
    const lop = days.filter(x => x === 'A').length + days.filter(x => x === 'Half').length * 0.5 + (perHalf ? Math.floor(late / perHalf) * 0.5 : 0)
        + S.leaves.filter(l => l.staffId === st.id && l.status === 'approved' && l.from.startsWith(month)).reduce((a, l) => a + (l.lop || 0), 0);
    const subs = S.subs.filter(x => x.to === st.id && x.date.startsWith(month) && x.status !== 'proposed').length;
    const f = (wd - lop) / wd;
    const e = { Basic: st.basic * f, DA: st.da * f, HRA: st.hra * f, 'Special allowance': st.special * f };
    if (subs)
        e['Substitution allowance'] = subs * 150;
    const gross = Object.values(e).reduce((a, b) => a + b, 0);
    const wages = (st.basic + st.da);
    const total = st.basic + st.da + st.hra + st.special;
    const pf = Math.round(Math.min(e.Basic + e.DA, 15000) * 0.12);
    const esi = gross <= 21000 ? Math.ceil(gross * 0.0075) : 0;
    const pt = gross >= 25000 ? 200 : 0;
    const tds = Math.round(incomeTaxNew(gross * 12) / 12);
    const d = { 'Provident fund (12%)': pf, 'ESI (0.75%)': esi, 'Professional tax (KA)': pt, 'TDS (new regime)': tds };
    const ded = Object.values(d).reduce((a, b) => a + b, 0);
    Object.keys(e).forEach(k => e[k] = Math.round(e[k]));
    return { staffId: st.id, month, wd, paid: wd - lop, lop, late, subs, earnings: e, deductions: d, gross: Math.round(gross), ded, net: Math.round(gross - ded), wageRatio: Math.round(wages / total * 100), employerPf: pf, };
}
// ---------- event bus ----------
/** Best-guess module an event type or audit action belongs to, for the module filter. '' = unclassified. */
export function moduleOf(typeOrAction) {
    const t = (typeOrAction || '').toLowerCase();
    if (/punch|attendance|regularis/.test(t))
        return 'attendance';
    if (/leave|payroll|reimburse|salary|loan|claim|exit|hire|payslip|hrms/.test(t))
        return 'hrms';
    if (/fee|payment|receipt|concession|refund|invoice|collection|voucher|ledger/.test(t))
        return 'fees';
    if (/mark|exam|result|remark|grade|admit ?card|reportcard|report card|promot/.test(t))
        return 'exams';
    if (/homework|lesson|syllab|coverage/.test(t))
        return 'homework';
    if (/timetable|substitut|\bperiod|bell|academic|calendar/.test(t))
        return 'academics';
    if (/admission|enquiry|enrol|offer|applicant|studentadmitted|student created|profilechange|record change/.test(t))
        return 'admissions';
    if (/certificate|transfer|bonafide|\btc\b/.test(t))
        return 'certificates';
    if (/circular|message|grievance|survey|broadcast|communicat/.test(t))
        return 'communication';
    if (/\bptm\b|parent.teacher meeting/.test(t))
        return 'ptm';
    if (/transport|\bbus|route|vehicle|boarded|\bgps|fuel/.test(t))
        return 'transport';
    if (/librar|\bbook|\bloan|catalogue|isbn/.test(t))
        return 'library';
    if (/inventory|purchase|asset|stock|store|reorder/.test(t))
        return 'inventory';
    if (/hostel|outpass|roll ?call|boarder|\broom/.test(t))
        return 'hostel';
    return '';
}
export function emit(type, summary, effects = []) {
    const ev = { id: uid('ev'), at: Date.now(), type, actor: actorName(), portal: S.session?.portal || 'system', summary, effects };
    S.events.unshift(ev);
    if (S.events.length > 250)
        S.events.length = 250;
    S.audit.unshift({ id: uid('au'), at: ev.at, actor: ev.actor, portal: ev.portal, action: type, detail: summary, device: typeof navigator === 'undefined' ? 'server' : (navigator.userAgentData?.platform || navigator.platform || 'web') + ' · PWA' });
    if (S.audit.length > 400)
        S.audit.length = 400;
    return ev;
}
export function notify(to, title, body, icon = 'bell', link = '', extra = {}) {
    S.notifications.unshift({ id: uid('nt'), to, title, body, icon, link, at: Date.now(), read: false, ...extra });
    if (S.notifications.length > 600)
        S.notifications.length = 600;
}
// ---------- geo-fence ----------
export function haversine(a, b) {
    const R = 6371000, t = (x) => x * Math.PI / 180;
    const dLat = t(b.lat - a.lat), dLng = t(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}
/** Fences a person may punch at today: active, within their dates, and assigned to them (or to everyone). */
export function fencesFor(staffId, date = todayISO()) {
    const st = staffId ? S.staff.find(x => x.id === staffId) : undefined;
    return S.fences.filter(f => f.active && (!f.from || f.from <= date) && (!f.to || f.to >= date)
        && ((!f.roles?.length && !f.staffIds?.length) || (!!st && (!!f.staffIds?.includes(st.id) || (!!st.role && !!f.roles?.includes(st.role))))));
}
/** Metres from a point to a polygon's boundary, negative when inside. */
function polygonEdge(loc, pts) {
    const k = 111320, ky = k, kx = k * Math.cos(loc.lat * Math.PI / 180);
    const P = pts.map(([la, ln]) => [(ln - loc.lng) * kx, (la - loc.lat) * ky]);
    let inside = false, best = Infinity;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [xi, yi] = P[i], [xj, yj] = P[j];
        if ((yi > 0) !== (yj > 0) && 0 < (xj - xi) * (0 - yi) / (yj - yi) + xi)
            inside = !inside;
        const dx = xj - xi, dy = yj - yi, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, -(xi * dx + yi * dy) / l2)) : 0;
        best = Math.min(best, Math.hypot(xi + t * dx, yi + t * dy));
    }
    return inside ? -best : best;
}
export function checkFence(loc, fences = fencesFor(S.session?.userId)) {
    let best = null;
    fences.forEach(f => {
        const poly = f.shape === 'polygon' && (f.points?.length ?? 0) >= 3;
        const edge = poly ? polygonEdge(loc, f.points) : haversine(loc, f) - f.radius;
        const dist = poly ? Math.max(0, edge) : haversine(loc, f);
        if (!best || edge < best.edge)
            best = { fence: f, dist, edge };
    });
    if (!best)
        return { ok: false, reason: 'No active geo-fence is assigned to you today.' };
    const b = best;
    const inside = b.edge <= 0;
    const accOk = loc.acc <= S.policy.attendance.accuracy;
    let reason = '';
    if (!inside)
        reason = `You are ${Math.round(b.edge)} m outside ${b.fence.name}.`;
    else if (!accOk)
        reason = `GPS accuracy is ±${Math.round(loc.acc)} m; the school requires ±${S.policy.attendance.accuracy} m or better.`;
    return { ...b, inside, accOk, ok: inside && accOk, reason };
}
const hm = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const addMin = (t, n) => { const x = hm(t) + n; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
// ---------- actions ----------
export const A = {
    punch(kind, loc) {
        const pol = S.policy.attendance;
        const id = me();
        const no = (reason, extra = {}) => ({ ok: false, reason, ...extra });
        // an offline punch keeps the time it was taken, within the allowed window, and each device counter is used once
        let at = Date.now();
        if (loc.offline) {
            const hrs = pol.offlineHours ?? 12;
            const age = at - loc.offline.takenAt;
            if (age < 0 || age > hrs * 3600_000)
                return no(`Offline punches are accepted within ${hrs} hours of being taken. Ask for a regularisation instead.`);
            if (S.devices?.[id] && loc.offline.counter <= S.devices[id].counter)
                return no('This offline punch was already sent.');
            at = loc.offline.takenAt;
        }
        const d = new Date(at);
        const day = localISO(d);
        const t = d.toTimeString().slice(0, 5);
        if (S.attLocks?.[day.slice(0, 7)])
            return no(`Attendance for ${day.slice(0, 7)} is locked for payroll.`);
        if (loc.sim && RUNTIME.server && !pol.allowDemoLocation)
            return no('Demo locations are switched off for this school. Allow location access and punch from your phone.');
        if (pol.deviceBinding) {
            const reg = S.devices?.[id];
            if (!loc.device)
                return no('This app has no device ID yet. Reload and try again.');
            if (!reg)
                return no('Register this phone for attendance first.', { needDevice: 'register' });
            if (reg.id !== loc.device)
                return no(`Punches must come from your registered phone (${reg.label}). Ask HR to approve a change of phone.`, { needDevice: 'change' });
            if (loc.offline)
                reg.counter = loc.offline.counter;
        }
        const chk = checkFence(loc, fencesFor(id, day));
        const fenceName = chk.fence?.name ?? '';
        const dist = Math.round(chk.dist ?? 0);
        S.staffAtt[day] ||= {};
        const rec = S.staffAtt[day][id];
        if (!chk.ok) {
            const ev = emit('PunchRejected', `${actorName()} punch ${kind} rejected — ${chk.reason}`, ['Punch not recorded', 'The person can ask for a regularisation with a reason']);
            commit();
            return { ...chk, ev };
        }
        const stamp = { method: loc.offline ? 'Geo-fence (offline, for review)' : loc.sim ? 'Geo-fence (demo location)' : 'Geo-fence', lat: loc.lat, lng: loc.lng, acc: Math.round(loc.acc), fence: fenceName, dist, selfie: !!(loc.selfie || loc.selfieId), selfieId: loc.selfieId, device: loc.device, offline: loc.offline ? true : undefined };
        if (kind === 'in') {
            if (t < pol.start)
                return no(`Punch-in opens at ${pol.start}.`);
            if (t > pol.end)
                return no(`The shift ended at ${pol.end}. Ask for a regularisation if you were on duty.`);
            if (rec?.in && !rec.out)
                return no(`Already punched in at ${rec.in}.`);
            if (rec?.in && rec.out) {
                // second campus (or back after stepping out): a new in/out pair; the day's status stays as first marked
                rec.sessions ||= [{ in: rec.in, out: rec.out, fence: rec.fence ?? '' }];
                rec.sessions.push({ in: t, fence: fenceName });
                rec.out = undefined;
                Object.assign(rec, { ...stamp, method: stamp.method });
                const ev = emit('StaffPunchIn', `${actorName()} punched in again at ${t} · ${fenceName}`, [`In/out pair ${rec.sessions.length} of the day`, 'Hours add up across pairs']);
                commit();
                return { ...chk, ok: true, status: rec.status, ev };
            }
            const grace = pol.grace ?? 0;
            const status = t <= addMin(pol.late, grace) ? 'P' : t <= pol.halfDay ? 'Late' : 'Half';
            S.staffAtt[day][id] = { status, in: t, ...stamp };
            const ev = emit('StaffPunchIn', `${actorName()} punched in at ${t} · ${fenceName} · ${dist} m from the fence${loc.offline ? ' · offline' : ''}`, [
                `Staff register: ${ATT_LABEL[status]}${status === 'P' && t > pol.late ? ` (within ${grace} min grace)` : ''}`, 'Principal dashboard: staff present count updated', 'Payroll: paid-day input recorded',
                ...(loc.offline ? ['Marked as an offline punch for HR to review'] : []),
            ]);
            if (loc.offline)
                roleHolders('hr').forEach(h => notify(h, 'Offline punch to review', `${actorName()} · ${dfmt(day)} ${t} · ${fenceName}`, 'clock', 'school/hrms'));
            commit();
            return { ...chk, ok: true, status, ev };
        }
        if (!rec?.in)
            return no('Punch in first.');
        if (rec.out)
            return no(`Already punched out at ${rec.out}.`);
        if (pol.earliestOut && t < pol.earliestOut)
            return no(`Punch-out opens at ${pol.earliestOut}. For an early exit, ask for a regularisation.`);
        rec.out = t;
        if (rec.sessions?.length)
            rec.sessions[rec.sessions.length - 1].out = t;
        const pairs = rec.sessions ?? [{ in: rec.in, out: t, fence: rec.fence ?? '' }];
        rec.hours = Math.round(pairs.reduce((a, p) => a + Math.max(0, hm(p.out ?? t) - hm(p.in)), 0) / 6) / 10;
        const early = t < pol.end;
        const ev = emit('StaffPunchOut', `${actorName()} punched out at ${t} · ${rec.hours} h worked${early ? ' · early exit' : ''}`, [`Working hours: ${rec.hours} h${pairs.length > 1 ? ` across ${pairs.length} in/out pairs` : ''}`, early ? 'Early exit flagged to HR' : 'Shift completed']);
        if (early)
            roleHolders('hr').forEach(h => notify(h, 'Early exit', `${actorName()} punched out at ${t} (shift ends ${pol.end})`, 'clock', 'school/hrms'));
        commit();
        return { ...chk, ok: true, ev };
    },
    requestRegularisation({ note, dist, kind = 'Punch outside fence', time }) {
        const st = staff(me());
        const r = { id: uid('rg'), staffId: st.id, date: todayISO(), kind, note, dist, time: time || nowHM(), status: 'pending', at: Date.now() };
        S.regs.unshift(r);
        approvals.start('regularisation', r.id, `${st.name}: ${kind} · ${dfmt(r.date)} — “${note}”`, { dept: st.dept });
        const ev = emit('RegularisationRequested', `${st.name}: ${kind}`, ['Sent to its approval chain (Admin → Workflow centre)', 'The approvers are notified']);
        commit();
        return ev;
    },
    decideReg(id, ok) {
        inChain(id, 'regularisation');
        const r = must(S.regs.find(x => x.id === id));
        r.status = ok ? 'approved' : 'rejected';
        r.decidedBy = actorName();
        const st = staff(r.staffId);
        if (ok) {
            S.staffAtt[r.date] ||= {};
            S.staffAtt[r.date][st.id] = { ...(S.staffAtt[r.date][st.id] || {}), status: 'P', in: S.staffAtt[r.date][st.id]?.in || r.time, method: 'Regularised' };
        }
        notify(st.id, `Regularisation ${r.status}`, `${dfmt(r.date)} · ${r.kind}`, ok ? 'check' : 'x', 'teacher/punch');
        const ev = emit(ok ? 'RegularisationApproved' : 'RegularisationRejected', `${st.name} · ${dfmt(r.date)}`, ok ? ['Attendance set to Present (regularised)', 'Original punch kept in audit trail', 'Payroll paid-day input corrected'] : ['Day stays as recorded', 'Staff notified']);
        commit();
        return ev;
    },
    /**
     * Submits (or corrects) today's register. Within 30 minutes of the first submission the class teacher can still
     * change marks; after that only someone with attendance approval can, and every change keeps the original value.
     */
    submitStudentAttendance(sec, marks, opts = {}) {
        const day = todayISO();
        if (!isWorkingDay(day, 'students')) {
            const why = calendarOn(day).find(e => e.kind === 'holiday' || e.kind === 'vacation');
            return { error: `No school today${why ? `: ${why.title}` : ''}.` };
        }
        S.att[day] ||= {};
        const pol = S.policy.attendance;
        const prev = S.att[day][sec];
        if (S.attLocks?.[day.slice(0, 7)])
            return { error: `Attendance for ${day.slice(0, 7)} is locked.` };
        if (pol.studentFence && !prev?.submitted) {
            if (!opts.loc)
                return { error: 'Your device must be inside the school fence to submit the register. Allow location and try again.' };
            if (opts.loc.sim && RUNTIME.server && !pol.allowDemoLocation)
                return { error: 'Demo locations are switched off for this school.' };
            const chk = checkFence(opts.loc);
            if (!chk.ok)
                return { error: `Register not submitted: ${chk.reason}` };
        }
        const approver = canApproveRegister();
        if (prev?.submitted && !approver && Date.now() - prev.at > 30 * 60_000)
            return { error: `Submitted at ${new Date(prev.at).toTimeString().slice(0, 5)}. Changes now go to the coordinator: use “Request a correction”.` };
        const late = nowHM() > pol.cutoff;
        const changes = {};
        if (prev?.submitted)
            Object.keys(marks).forEach(i => { if (prev.marks[i] !== marks[i])
                changes[i] = [prev.marks[i], marks[i]]; });
        const history = [...(prev?.history ?? []), ...(Object.keys(changes).length ? [{ at: Date.now(), by: actorName(), reason: opts.reason || (approver ? 'Corrected by approver' : 'Changed within 30 minutes'), changes }] : [])];
        S.att[day][sec] = { marks: { ...marks }, submitted: true, by: prev?.by ?? me(), at: prev?.at ?? Date.now(), late: prev?.late ?? late, history: history.length ? history : undefined };
        const ids = Object.keys(marks);
        const absent = ids.filter(i => marks[i] === 'A');
        const present = ids.filter(i => ['P', 'T', 'OD', 'H'].includes(marks[i])).length;
        const alertIds = prev?.submitted ? absent.filter(i => prev.marks[i] !== 'A') : absent;
        alertIds.forEach(i => { const s = student(i); notify(s.parentId, 'Absent alert', `${s.name} was marked absent in ${sec} today. Apply leave or report an error.`, 'alert', 'parent/requests'); notify(s.id, 'Marked absent today', `Class ${sec}`, 'alert'); });
        ids.filter(i => marks[i] === 'T').forEach(i => { const s = student(i); if (!prev?.submitted || prev.marks[i] !== 'T')
            notify(s.parentId, 'Late arrival', `${s.name} arrived late to ${sec} today.`, 'clock'); });
        const watchers = routeTo('coordinator');
        if (late && !prev?.submitted)
            watchers.forEach(w => notify(w, 'Late attendance submission', `${sec} submitted after the ${pol.cutoff} cut-off`, 'clock', 'school/attendance'));
        const n = pol.consecutiveAbsent ?? 3;
        const ct = classTeacherOf(sec);
        const consec = absent.filter(i => { const d = studentAttDays(i).slice(-n); return d.length === n && d.every(x => x.v === 'A'); });
        consec.forEach(i => new Set([ct?.id ?? me(), ...watchers]).forEach(w => notify(w, 'Consecutive absence', `${student(i).name} (${sec}) has been absent ${n} school days in a row — check in with the family.`, 'alert', 'teacher/class')));
        const ev = emit(prev?.submitted ? 'StudentAttendanceCorrected' : 'StudentAttendanceSubmitted', `${sec}: ${present}/${ids.length} present · ${absent.length} absent${late && !prev?.submitted ? ' · after cut-off' : ''}`, [
            `${alertIds.length} parent absent alert(s) sent (app, plus SMS and WhatsApp in server mode)`, 'Monthly % and board eligibility recalculated', `Mid-day meal headcount: ${present}`,
            ...(late && !prev?.submitted ? ['Late submission flagged to the coordinator'] : []),
            ...(consec.length ? [`${consec.length} consecutive-absence nudge(s) to the class teacher and coordinator`] : []),
            ...(Object.keys(changes).length ? [`${Object.keys(changes).length} change(s) logged with the original values`] : []),
        ]);
        commit();
        return ev;
    },
    applyStaffLeave({ type, from, to, reason }) {
        const st = staff(me());
        if (!from || !to || to < from)
            return { error: '“To” is before “From”.' };
        if (!reason?.trim())
            return { error: 'Give a reason.' };
        const half = !!arguments[0].half;
        const days = leaveHooks.days ? leaveHooks.days(type, from, to, half) : dateRange(from, to).filter(d => isWorkingDay(d, "staff")).length;
        if (Number.isNaN(days))
            return { error: 'A half day must be one date, and this leave type has no half days.' };
        if (!days)
            return { error: 'Those dates have no working days.' };
        const notAllowed = leaveHooks.allowed(st, type);
        if (notAllowed)
            return { error: notAllowed };
        const pol = S.policy.leave;
        const today = todayISO();
        if (type !== 'SL' && from < today)
            return { error: 'Only sick leave can start in the past.' };
        if (type === 'SL' && from < addDays(today, -3))
            return { error: 'Sick leave can be back-dated by up to 3 days.' };
        const notice = pol?.notice[type] ?? 0;
        const lead = dateRange(today, from).length - 1;
        if (notice && lead < notice)
            return { error: `${type} needs ${notice} day(s) notice (this starts in ${Math.max(0, lead)}).` };
        const max = pol?.maxDays[type];
        if (max && days > max)
            return { error: `${type} can be at most ${max} working day(s) at a time.` };
        const clash = S.leaves.find(l => l.staffId === st.id && (l.status === 'pending' || l.status === 'approved') && l.from <= to && l.to >= from);
        if (clash)
            return { error: `You already have ${clash.type} ${dfmt(clash.from)}–${dfmt(clash.to)} (${clash.status}).` };
        const black = type !== 'SL' && pol?.blackout.find(b => b.from <= to && b.to >= from);
        if (black)
            return { error: `No ${type} during ${black.reason} (${dfmt(black.from)}–${dfmt(black.to)}). Sick leave is still allowed.` };
        const lv = { id: uid('lv'), staffId: st.id, type, from, to, days, reason, status: 'pending', at: Date.now() };
        S.leaves.unshift(lv);
        const affected = dateRange(from, to).reduce((a, d) => a + slotsFor(st.id, d).filter(x => !x.substitute).length, 0);
        approvals.start('staffLeave', lv.id, `${st.name}: ${type} ${dfmt(from)}${to !== from ? '–' + dfmt(to) : ''} (${days} day(s)) — ${affected} period(s) need cover · “${reason.trim()}”`, { days, dept: st.dept });
        const ev = emit('StaffLeaveRequested', `${st.name}: ${type} ${dfmt(from)}–${dfmt(to)} (${days} day(s))`, [(st.leave[type]?.bal ?? 0) >= days ? `${type} balance ${st.leave[type]?.bal ?? 0} day(s) covers it` : `${type} balance ${st.leave[type]?.bal ?? 0} day(s): ${days - (st.leave[type]?.bal ?? 0)} day(s) will be loss of pay if approved`, `${affected} timetable period(s) need cover`, 'Sent to the principal for approval']);
        commit();
        return ev;
    },
    decideStaffLeave(id, ok) {
        inChain(id, 'leave');
        const lv = must(S.leaves.find(l => l.id === id));
        const st = staff(lv.staffId);
        lv.status = ok ? 'approved' : 'rejected';
        lv.decidedBy = actorName();
        if (!ok) {
            notify(st.id, 'Leave rejected', `${lv.type} ${dfmt(lv.from)}–${dfmt(lv.to)}`, 'x', 'teacher/hr');
            const ev = emit('StaffLeaveRejected', `${st.name}: ${lv.type}`, ['Staff notified', 'No attendance change']);
            commit();
            return ev;
        }
        const dates = dateRange(lv.from, lv.to).filter(d => isWorkingDay(d, "staff"));
        // on duty counts as present; everything else is marked as leave
        dates.forEach(d => { S.staffAtt[d] ||= {}; S.staffAtt[d][st.id] = lv.type === 'OD' ? { status: 'P', method: 'On duty' } : { status: 'L', type: lv.type }; });
        const count = lv.days || dates.length;
        const bal = st.leave[lv.type];
        let lop = 0;
        if (lv.type === 'LOP')
            lop = count;
        else if (leaveHooks.noBalance(lv.type))
            lop = 0;
        else if (bal) {
            const use = Math.min(bal.bal, count);
            bal.bal -= use;
            lop = count - use;
        }
        else
            lop = count;
        lv.lop = lop;
        const subs = proposeSubs(st.id, dates);
        S.subs.push(...subs);
        const byT = {};
        subs.forEach(x => (byT[x.to] ||= []).push(x));
        if (subs.some(x => x.status === 'proposed'))
            coverToConfirm(subs, st.name);
        else
            Object.entries(byT).forEach(([t, list]) => notify(t, 'Substitution assigned', list.map(x => `${x.sec} ${x.subject} P${x.period + 1} · ${dfmt(x.date)}`).join(', ') + ` (cover for ${st.name})`, 'calendar', 'teacher/day'));
        notify(st.id, 'Leave approved', `${lv.type} ${dfmt(lv.from)}–${dfmt(lv.to)} · ${subs.length} period(s) covered`, 'check', 'teacher/hr');
        new Set(subs.map(x => x.sec)).forEach(sec => studentsOf(sec).forEach(s => notify(s.id, 'Timetable change', `Substitute teacher for ${subs.filter(x => x.sec === sec).length} period(s)`, 'calendar')));
        const ev = emit('StaffLeaveApproved', `${st.name}: ${lv.type} · ${dates.length} day(s)`, [
            `Attendance pre-marked as leave for ${dates.length} day(s)`, `Substitution engine assigned ${subs.length} period(s) to ${Object.keys(byT).length} teacher(s)`,
            `${lv.type} balance debited → ${bal ? bal.bal : 0} left`, lop ? `${lop} day(s) loss of pay sent to payroll` : 'No loss of pay', 'Timetable change notice to affected sections',
        ]);
        commit();
        return ev;
    },
    applyStudentLeave({ sid, from, to, reason }) {
        const s = student(sid);
        const l = { id: uid('sl'), sid, from, to, reason, status: 'pending', by: me(), at: Date.now() };
        S.studentLeaves.unshift(l);
        const ct = classTeacherOf(s.sec);
        approvals.start('studentLeave', l.id, `${s.name} (${s.sec}) · ${dfmt(from)}${to !== from ? '–' + dfmt(to) : ''}: ${reason}`, { days: dateRange(from, to).filter(d => isWorkingDay(d, "students")).length, sec: s.sec }, s.parentId);
        const ev = emit('StudentLeaveRequested', `${s.name} · ${dfmt(from)}–${dfmt(to)}`, [`Sent to ${ct ? `class teacher ${ct.name}` : 'its approval chain'}`, 'Parent can track status in Requests']);
        commit();
        return ev;
    },
    decideStudentLeave(id, ok) {
        inChain(id, 'leave');
        const l = must(S.studentLeaves.find(x => x.id === id));
        const s = student(l.sid);
        l.status = ok ? 'approved' : 'rejected';
        if (ok)
            dateRange(l.from, l.to).forEach(d => { const rec = S.att[d]?.[s.sec]; if (rec?.submitted && rec.marks[s.id] === 'A')
                rec.marks[s.id] = 'L'; });
        notify(s.parentId, `Leave ${l.status}`, `${s.name} · ${dfmt(l.from)}${l.to !== l.from ? '–' + dfmt(l.to) : ''}`, ok ? 'check' : 'x', 'parent/requests');
        const ev = emit(ok ? 'StudentLeaveApproved' : 'StudentLeaveRejected', `${s.name} · ${dfmt(l.from)}–${dfmt(l.to)}`, ok ? ['Attendance pre-marked as leave', 'Parent notified', s.route ? `Transport attendant (${s.route}) informed` : 'No transport change'] : ['Parent notified']);
        commit();
        return ev;
    },
    /**
     * Collects the selected dues in one receipt. `ref` carries what the payer gave: a cheque/DD number and bank,
     * a UPI/UTR reference at the counter, or the gateway's payment ID (online). Nothing is invented.
     */
    payDemands(ids, mode, ref = {}) {
        const ds = S.demands.filter(d => ids.includes(d.id) && d.status !== 'paid');
        if (!ds.length)
            return null;
        const online = /razorpay|gateway|online|net banking|upi autopay/i.test(mode) || S.session?.portal === 'parent';
        const blocked = feeHooks.canCollect(online);
        if (blocked)
            return { error: blocked };
        if (/cheque|demand draft/i.test(mode) && !ref.ref?.trim())
            return { error: 'Enter the cheque or DD number.' };
        const late = ds.reduce((a, d) => a + lateFee(d), 0);
        const amount = ds.reduce((a, d) => a + d.amount, 0) + late;
        const date = todayISO();
        const rec = { id: uid('rc'), no: feeHooks.receiptNo(date), fy: fyOf(date), sid: ds[0].sid, amount, late, mode, date, at: Date.now(), demandIds: ds.map(d => d.id), by: actorName(),
            txn: ref.txn || (online && !RUNTIME.server ? `DEMO-${Date.now().toString(36).toUpperCase()}` : undefined), ref: ref.ref?.trim() || undefined, bank: ref.bank?.trim() || undefined, online, status: 'valid' };
        ds.forEach(d => { d.latePaid = lateFee(d); d.status = 'paid'; d.receiptId = rec.id; });
        S.receipts.push(rec);
        feeHooks.onReceipt(rec, ds);
        const s = student(rec.sid);
        notify(s.parentId, 'Payment received', `${rupee(amount)} for ${s.name} · Receipt ${rec.no}`, 'check', 'parent/fees');
        const heads = [...new Set(ds.map(d => d.head))].join(', ');
        const ev = emit('FeeReceiptIssued', `${rec.no} · ${s.name} · ${rupee(amount)} via ${mode}`, [
            `Dues updated for ${s.name} · ${heads}`, 'Receipt sent to the parent (app, plus WhatsApp and email in server mode)',
            late ? `Late fee ${rupee(late)} collected` : 'No late fee', ...(rec.voucherId ? [`Posted to the ledger (${S.fin?.vouchers.find(v => v.id === rec.voucherId)?.no ?? ''})`] : []),
        ]);
        commit();
        return { rec, ev };
    },
    assignHomework({ sec, subject, title, desc, due, max, to, minutes }) {
        const hw = { id: uid('hw'), sec, subject, title, desc, due, max: Number(max) || 10, by: me(), at: Date.now(), subs: {}, ...(to?.length ? { to } : {}), ...(minutes ? { minutes } : {}) };
        S.homework.unshift(hw);
        studentsOf(sec).filter(s => !s.left && (!to?.length || to.includes(s.id))).forEach(s => { notify(s.id, 'New homework', `${subject}: ${title} · due ${dfmt(due)}`, 'book', 'student/homework'); notify(s.parentId, 'Homework assigned', `${s.name.split(' ')[0]} · ${subject}: ${title} · due ${dfmt(due)}`, 'book', 'parent/academics'); });
        const load = S.homework.filter(h => h.sec === sec && h.due === due).reduce((a, h) => a + (h.minutes ?? 30), 0);
        const ev = emit('HomeworkAssigned', `${sec} · ${subject}: ${title}`, [`${studentsOf(sec).length} student task lists updated`, 'Parents notified', `Due reminder scheduled for ${dfmt(addDays(due, -1))}`, `Homework load on ${dfmt(due)}: ~${load} min${load > S.policy.homeworkCap ? ' ⚠ over cap' : ''}`]);
        commit();
        return ev;
    },
    submitHomework(hwId, sid, text, file) {
        const hw = must(S.homework.find(h => h.id === hwId));
        hw.subs[sid] = { at: Date.now(), text, file, grade: null, late: todayISO() > hw.due };
        notify(hw.by, 'Homework submitted', `${student(sid).name} · ${hw.title}`, 'inbox', 'teacher/homework');
        const ev = emit('HomeworkSubmitted', `${student(sid).name} · ${hw.subject}: ${hw.title}`, ['Teacher review queue updated', 'Parent view shows “Submitted”', hw.subs[sid].late ? 'Marked late submission' : 'On time']);
        commit();
        return ev;
    },
    gradeHomework(hwId, grades) {
        const hw = must(S.homework.find(h => h.id === hwId));
        let n = 0;
        Object.entries(grades).forEach(([sid, g]) => { if (hw.subs[sid] && g !== '' && hw.subs[sid].grade !== g) {
            hw.subs[sid].grade = g;
            n++;
            notify(sid, 'Homework graded', `${hw.title}: ${g}/${hw.max}`, 'award', 'student/homework');
        } });
        const ev = emit('HomeworkEvaluated', `${hw.sec} · ${hw.title} · ${n} graded`, [`${n} student(s) notified`, 'Marks available to internal-assessment component']);
        commit();
        return ev;
    },
    /** Teacher saves a draft or submits marks for verification (head of department, then the exam controller). */
    saveMarks(exam, sec, sub, entries, lock) {
        const m = S.marks[exam][sec][sub];
        const ex = must(S.exams.find(e => e.id === exam));
        if (['submitted', 'verified', 'locked'].includes(m.status))
            throw new Error(m.status === 'locked' ? 'Marks are locked. Ask for an unlock first.' : 'These marks are with the reviewers. Ask them to send the sheet back.');
        for (const [sid, v] of Object.entries(entries))
            if (v !== 'AB' && v !== '' && !(typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= ex.max))
                throw new Error(`${student(sid)?.name ?? sid}: marks must be 0–${ex.max} or AB.`);
        if (lock) {
            const missing = studentsOf(sec).filter(s => !s.left && takes(s.id, sub) && (entries[s.id] === '' || entries[s.id] == null));
            if (missing.length)
                throw new Error(`${missing.length} student(s) have no marks. Enter a score or AB.`);
        }
        m.entries = { ...entries };
        m.status = lock ? 'submitted' : 'draft';
        m.by = me();
        m.at = Date.now();
        m.returned = undefined;
        (m.versions ||= []).push({ at: Date.now(), by: actorName(), status: m.status, entries: { ...entries } });
        if (!lock) {
            const ev = emit('MarksDraftSaved', `${ex.name} · ${sec} · ${sub}`, ['Draft saved; not visible to parents']);
            commit();
            return ev;
        }
        marksHooks.submitted(exam, sec, sub);
        const ev = emit('MarksSubmitted', `${ex.name} · ${sec} · ${sub}`, ['Sent to the head of department to verify', 'Then the exam controller moderates and locks', 'Families see marks only after results are published']);
        commit();
        return ev;
    },
    /** Asks to reopen locked marks; the chain (coordinator → principal by default) decides. */
    requestMarksUnlock(exam, sec, sub, reason) {
        const m = S.marks[exam]?.[sec]?.[sub];
        if (!m || m.status !== 'locked')
            return { error: 'Only locked marks can be unlocked.' };
        if (!reason?.trim())
            return { error: 'A reason is required.' };
        const ref = `${exam}|${sec}|${sub}`;
        if (approvals.blocks(ref))
            return { error: 'An unlock request is already waiting.' };
        approvals.start('marksUnlock', ref, `${must(S.exams.find(e => e.id === exam)).name} · ${sec} · ${sub} — ${reason.trim()}`, { sec, note: reason.trim() });
        const ev = emit('MarksUnlockRequested', `${sec} · ${sub} — ${reason.trim()}`, ['Sent to its approval chain; marks stay locked until approved']);
        commit();
        return ev;
    },
    unlockMarks(exam, sec, sub, reason) {
        inChain(`${exam}|${sec}|${sub}`, 'unlock');
        const m = S.marks[exam][sec][sub];
        m.status = 'draft';
        const ev = emit('MarksUnlocked', `${must(S.exams.find(e => e.id === exam)).name} · ${sec} · ${sub} — ${reason}`, [`Approved by ${actorName()}`, 'Teacher can edit; parents see last published marks until re-lock']);
        notify(teacherFor(sec, sub), 'Marks unlocked', `${sec} · ${sub}: ${reason}`, 'lock', 'teacher/marks');
        commit();
        return ev;
    },
    publishCircular({ title, body, audience, channels }) {
        const ch = [].concat(channels ?? []).filter(x => ['push', 'sms', 'whatsapp', 'email'].includes(x));
        const c = { id: uid('ci'), title, body, audience, date: todayISO(), at: Date.now(), by: actorName(), acks: [], channels: ch, status: 'published' };
        S.circulars.unshift(c);
        const principalOrAdmin = S.session?.portal === 'admin' || S.staff.find(x => x.id === me())?.role === 'principal';
        if (S.comms?.circularApproval && !principalOrAdmin) {
            c.status = 'pending';
            approvals.start('circular', c.id, `“${title}” → ${audienceLabel(audience)}`, {});
            const ev = emit('CircularSubmitted', `“${title}” → ${audienceLabel(audience)}`, ['Waiting for approval before anyone receives it']);
            commit();
            return ev;
        }
        const rec = sendCircular(c);
        const ev = emit('CircularPublished', `“${title}” → ${audienceLabel(audience)}`, [`${rec} recipient(s) notified in the app${ch.length ? `, plus ${ch.join(', ')} (server mode)` : ''}`, 'Read receipts and acknowledgements tracked', 'Archived in Communication']);
        commit();
        return ev;
    },
    ackCircular(id) { const c = must(S.circulars.find(x => x.id === id)); if (!c.acks.includes(me()))
        c.acks.push(me()); const ev = emit('CircularAcknowledged', `${actorName()} · “${c.title}”`, ['Acknowledgement count updated']); commit(); return ev; },
    addEnquiry({ child, parent, phone, cls, source }) {
        const e = { id: uid('en'), child, parent, phone, cls, source, stage: 'Enquiry', at: Date.now(), notes: '' };
        S.enquiries.unshift(e);
        const digits = (p) => p.replace(/\D/g, '').slice(-10);
        const dup = S.enquiries.find(x => x.id !== e.id && digits(x.phone) === digits(phone) && x.child.trim().toLowerCase() === child.trim().toLowerCase());
        const sibling = !dup && S.students.find(x => digits(x.guardian.phone) === digits(phone));
        const ev = emit('EnquiryCaptured', `${child} · Class ${cls} · via ${source}`, ['Added to the admissions pipeline',
            dup ? `Possible duplicate: ${dup.child} already enquired on ${dfmt(new Date(dup.at).toISOString().slice(0, 10))} (${dup.stage})` : 'No earlier enquiry for this child and mobile',
            sibling ? `Sibling in school: ${sibling.name} (${sibling.sec})` : 'No sibling found by mobile']);
        commit();
        return ev;
    },
    moveEnquiry(id, dir) {
        const e = must(S.enquiries.find(x => x.id === id));
        const i = STAGES.indexOf(e.stage) + dir;
        // free moves only between enquiry, application and test; offers, acceptance and admission have their own checks
        if (i < 0 || i > STAGES.indexOf('Test') || STAGES.indexOf(e.stage) > STAGES.indexOf('Test'))
            return null;
        e.stage = STAGES[i];
        const ev = emit('AdmissionStageChanged', `${e.child} → ${e.stage}`, [e.stage === 'Offer' ? 'Offer letter with fee schedule sent' : e.stage === 'Test' ? 'Entrance interaction scheduled' : 'Application status updated', 'Parent notified']);
        commit();
        return ev;
    },
    confirmAdmission(id) {
        const e = must(S.enquiries.find(x => x.id === id));
        const block = admissionHooks.canConfirm(e);
        if (block)
            throw new Error(block);
        const cls = S.classes.find(c => c.id === e.cls || String(c.level) === e.cls);
        const secs = (cls?.sections ?? []).map(x => x.id).filter(id => studentsOf(id).length < (sectionDef(id)?.capacity ?? 40)).sort((a, b) => studentsOf(a).length - studentsOf(b).length);
        const sec = secs[0];
        if (!sec)
            return null;
        const adm = nextAdmissionNo();
        // a brother or sister already in school: same parent record, so one parent login sees both children
        const digits = (p) => p.replace(/\D/g, '').slice(-10);
        const sibling = S.students.find(x => digits(x.guardian.phone) === digits(e.phone));
        const sid = uid('stu');
        const pid = sibling?.parentId ?? uid('par');
        const roll = Math.max(0, ...studentsOf(sec).map(s => s.roll)) + 1;
        // houses: the one with the fewest members in the section
        const houses = [...new Set(S.students.map(x => x.house).filter(Boolean))];
        const house = houses.sort((a, b) => studentsOf(sec).filter(x => x.house === a).length - studentsOf(sec).filter(x => x.house === b).length)[0];
        const g = e.app?.guardians?.[0];
        const s = { id: sid, name: e.child, gender: e.gender ?? 'M', sec, roll, adm, dob: e.dob ?? '', blood: '—', apaar: '', apaarStatus: e.app?.apaarConsent ? 'Consent given' : 'Pending consent', pen: '', route: null, ability: .7,
            guardian: { name: g?.name ?? e.parent, relation: g?.relation ?? 'Parent', phone: g?.phone ?? e.phone }, parentId: pid, category: e.quota === 'rte' ? 'EWS' : 'General', aadhaar: '', tongue: '—', joined: todayISO() };
        if (house)
            s.house = house;
        if (e.app) {
            s.guardians = e.app.guardians;
            s.nationality = e.app.nationality;
            s.prevSchool = e.app.prevSchool;
            s.address = { line: e.app.address, city: e.app.city, pin: e.app.pin };
            s.apaarConsent = { given: !!e.app.apaarConsent, at: Date.now(), by: 'Admission form' };
        }
        if (e.quota)
            s.quota = e.quota;
        if (e.docs)
            s.docs = e.docs;
        S.students.push(s);
        const plan = feeHooks.forNew(s); // admission, one-time and remaining instalment fees per the fee structure
        e.stage = 'Admitted';
        e.sid = sid;
        const more = admissionHooks.afterConfirm(e, s);
        notify(pid, `Welcome to ${SCHOOL.short}`, `${e.child} is admitted to ${sec} (roll ${roll}${house ? `, ${house} house` : ''}). Your login and app link come by SMS.`, 'check');
        notify(classTeacherOf(sec)?.id ?? principals()[0], 'New student in your class', `${e.child} joins ${sec} as roll ${roll}`, 'users', 'teacher/class');
        const ev = emit('StudentAdmitted', `${e.child} admitted to ${sec} · ${s.adm}`, [
            `Admission number ${s.adm} generated`, 'Student and parent logins created (server mode)', plan, `Section ${sec}, roll ${roll}${house ? `, ${house} house` : ''} allotted`,
            ...more, 'Listed in the UDISE+ student export', 'Welcome message to the parent (SMS and email in server mode)',
        ]);
        commit();
        return ev;
    },
    runPayroll(month) {
        if (!S.attLocks?.[month])
            throw new Error(`Lock attendance for ${month} first, so paid days and loss of pay can't change after the run.`);
        const prev = S.payroll[month];
        if (prev && prev.status !== 'draft')
            throw new Error(prev.status === 'locked' ? 'Payroll is locked. Ask for a reopen.' : 'This run is being reviewed. Send it back first.');
        const slips = {};
        S.staff.filter(st => !st.left || st.left >= `${month}-01`).forEach(st => slips[st.id] = computeSlip(st, month));
        S.payroll[month] = { status: 'draft', slips, at: Date.now(), by: actorName(), rev: prev?.rev, revisions: prev?.revisions };
        const flags = Object.values(slips).filter(x => x.wageRatio < 50).length;
        const ev = emit('PayrollComputed', `${month} · ${S.staff.length} staff · net ${rupee(Object.values(slips).reduce((a, x) => a + x.net, 0))}`, ['Locked attendance & leave pulled (paid days, LOP, substitutions)', 'Statutory deductions computed: PF, ESI, PT, TDS', `${flags} structure(s) breach the 50% wage rule (Labour Codes)`]);
        commit();
        return ev;
    },
    lockPayroll(month) {
        const block = slipHooks.canLock(month);
        if (block)
            throw new Error(block);
        const p = S.payroll[month];
        p.status = 'locked';
        p.lockedAt = Date.now();
        p.approvedBy = actorName();
        Object.values(p.slips).forEach(x => notify(x.staffId, 'Payslip available', `${new Date(month + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} · net ${rupee(x.net)}`, 'file', 'teacher/hr'));
        const tot = Object.values(p.slips);
        feeHooks.onPayroll(month);
        const more = slipHooks.afterLock(month);
        const ev = emit('PayrollLocked', `${month} · ${tot.length} payslips · net ${rupee(tot.reduce((a, x) => a + x.net, 0))}`, ['Payslips published to staff self-service', `PF: ${rupee(tot.reduce((a, x) => a + (x.deductions['Provident fund'] ?? 0) + x.employerPf, 0))} (employee + employer)`, 'Journal posted to Finance', ...more]);
        commit();
        return ev;
    },
    toggleModule(key) {
        const m = S.modules[key];
        m.on = !m.on;
        const ev = emit('ModuleToggled', `${m.label} ${m.on ? 'enabled' : 'disabled'}`, [`${m.label} ${m.on ? 'shown' : 'hidden'} in ${Object.keys(m.portals).join(', ')} portal menus`, 'APIs and app screens updated on next sync', 'Audit entry written']);
        commit();
        return ev;
    },
    togglePortalModule(key, portal) {
        const m = S.modules[key];
        m.portals[portal] = !m.portals[portal];
        const ev = emit('PortalPolicyChanged', `${m.label} ${m.portals[portal] ? 'visible' : 'hidden'} in ${portal} portal`, ['Menu configuration updated', 'Audit entry written']);
        commit();
        return ev;
    },
    togglePerm(roleId, mod, action) {
        const r = must(S.roles.find(x => x.id === roleId));
        r.perms[mod] ||= [];
        const has = r.perms[mod].includes(action);
        r.perms[mod] = has ? r.perms[mod].filter(a => a !== action) : [...r.perms[mod], action];
        const ev = emit('RolePermissionChanged', `${r.name}: ${has ? 'revoked' : 'granted'} ${mod}.${action}`, [`${r.users} user(s) affected`, 'Sessions refreshed on next request', 'Audit entry with before/after values']);
        commit();
        return ev;
    },
    toggleMask(field, roleId) {
        const list = S.masking[field];
        const i = list.indexOf(roleId);
        i >= 0 ? list.splice(i, 1) : list.push(roleId);
        const ev = emit('FieldSecurityChanged', `${field}: ${i >= 0 ? 'masked for' : 'unmasked for'} ${must(S.roles.find(r => r.id === roleId)).name}`, ['Field-level security updated', 'Audit entry written']);
        commit();
        return ev;
    },
    saveFence(f) {
        const i = S.fences.findIndex(x => x.id === f.id);
        const before = i >= 0 ? { ...S.fences[i] } : null;
        if (i >= 0)
            S.fences[i] = { ...S.fences[i], ...f };
        else
            S.fences.push({ ...f, id: uid('gf'), active: true });
        const ev = emit('GeoFenceUpdated', `${f.name}: radius ${f.radius} m @ ${Number(f.lat).toFixed(5)}, ${Number(f.lng).toFixed(5)}`, [f.from ? `Applies from ${f.from}${f.to ? ` to ${f.to}` : ''}` : f.to ? `Applies until ${f.to}` : 'Applies from now', f.roles?.length || f.staffIds?.length ? `Only for ${[...(f.roles ?? []), ...(f.staffIds ?? []).map(x => S.staff.find(y => y.id === x)?.name ?? x)].join(', ')}` : 'For all staff', before ? `Before: radius ${before.radius} m @ ${before.lat.toFixed(5)}, ${before.lng.toFixed(5)}` : 'New fence created']);
        commit();
        return ev;
    },
    toggleFence(id) { const f = must(S.fences.find(x => x.id === id)); f.active = !f.active; const ev = emit('GeoFenceUpdated', `${f.name} ${f.active ? 'activated' : 'deactivated'}`, ['Audit entry written']); commit(); return ev; },
    savePolicy(patch) {
        Object.assign(S.policy.attendance, patch);
        const ev = emit('AttendancePolicyChanged', Object.entries(patch).map(([k, v]) => `${k}=${v}`).join(', '), ['Applies to all assigned staff from today', 'Change written to audit trail']);
        commit();
        return ev;
    },
    /** School admin: require two-step sign-in for admin, finance and HR accounts. */
    setSecurityPolicy(p) {
        S.policy.security = { mfa: !!p.mfa };
        const ev = emit('SecurityPolicyChanged', `Two-step sign-in ${p.mfa ? 'required' : 'optional'} for admin, finance and HR`, p.mfa
            ? ['Those accounts set up an authenticator app at their next sign-in', 'Their actions are refused until they do', 'Other accounts can still turn it on for themselves'] : ['Accounts keep two-step sign-in if they turned it on']);
        commit();
        return ev;
    },
    /** School admin's adjustments to the board defaults. Pass `{}` to go back to the board's own rules. */
    setBoardRules(r) {
        const num = (v, lo, hi) => v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi);
        if (!num(r.passPct, 0, 100) || !num(r.attendancePct, 0, 100) || !num(r.internal, 0, 100))
            return { error: 'Percentages must be between 0 and 100.' };
        if (r.scheme && !SCHEMES.some(x => x.id === r.scheme))
            return { error: 'Unknown grading scheme.' };
        const b = boardById(SCHOOL.board);
        const base = (boardHooks.resolve() ?? b);
        // only differences from the attached pack are kept as the school's adjustments
        const clean = Object.fromEntries(Object.entries({ scheme: r.scheme, passPct: r.passPct, attendancePct: r.attendancePct, internal: r.internal })
            .filter(([k, v]) => v !== undefined && v !== base[k]));
        S.boardRules = clean && Object.keys(clean).length ? clean : undefined;
        const a = activeBoard();
        const ev = emit('BoardRulesChanged', `${b.short} · pass ${a.passPct}% · attendance ${a.attendancePct}% · internal ${a.internal}`, [
            `Grades use ${a.scheme.name}`, 'Report cards and progress cards re-graded', `Board-exam eligibility list uses ${a.attendancePct}%`, `Board internal-marks export scales to ${a.internal}`
        ]);
        commit();
        return { ev };
    },
    saveWorkflow(id, levels, sla) {
        const w = must(S.workflows.find(x => x.id === id));
        w.levels = levels;
        w.sla = Number(sla);
        const ev = emit('WorkflowUpdated', `${w.name}: ${levels.join(' → ')} · SLA ${sla} h`, ['New requests follow the updated chain', 'In-flight requests keep their original chain']);
        commit();
        return ev;
    },
    reserveBook(bookId) {
        const b = must(S.books.find(x => x.id === bookId));
        const sid = me();
        if (b.reservations.includes(sid))
            return null;
        b.reservations.push(sid);
        const ev = emit('BookReserved', `${student(sid).name} · “${b.title}”`, [b.available ? 'Ready for pickup at the library counter' : `Added to wait-list (position ${b.reservations.length})`, 'Librarian notified']);
        commit();
        return ev;
    },
    returnBook(loanId) {
        const l = must(S.loans.find(x => x.id === loanId));
        l.returned = todayISO();
        const b = must(S.books.find(x => x.id === l.bookId));
        b.available++;
        const over = Math.max(0, Math.floor((+new Date(todayISO()) - +new Date(l.due)) / 86400000));
        const fine = over * 2;
        if (fine)
            S.demands.push({ id: uid('dm'), sid: l.sid, title: `Library fine — ${b.title}`, head: 'Library fine', q: 'Fine', amount: fine, due: todayISO(), status: 'due' });
        const ev = emit('BookReturned', `${student(l.sid).name} · “${b.title}”`, [fine ? `Fine ${rupee(fine)} added to fee dues` : 'Returned on time', 'Transfer-certificate clearance updated']);
        commit();
        return ev;
    },
    bookPTM(sid, time) {
        const s = student(sid);
        const ct = classTeacherOf(s.sec);
        if (!ct)
            return null;
        const key = `${ct.id}|${time}`;
        Object.keys(S.ptm.bookings).forEach(k => { if (S.ptm.bookings[k] === sid)
            delete S.ptm.bookings[k]; });
        S.ptm.bookings[key] = sid;
        notify(ct.id, 'PTM booked', `${s.name}'s parent · ${dfmt(S.ptm.date)} at ${time}`, 'calendar');
        const ev = emit('PTMBooked', `${s.name} with ${ct.name} at ${time}`, ['Slot reserved', 'Class teacher notified']);
        commit();
        return ev;
    },
    /** Gives a staff member a role (one role each); they can then sign in with it. */
    assignRole(staffId, roleId) {
        const st = S.staff.find(x => x.id === staffId);
        const r = S.roles.find(x => x.id === roleId);
        if (!st || !r)
            return null;
        const prev = roleName(st.role);
        st.role = roleId;
        S.roles.forEach(x => { x.users = holdersOfRole(x.id).length || x.users; });
        notify(st.id, 'Role assigned', `You can now sign in as ${r.name}.`, 'lock');
        const ev = emit('RoleAssigned', `${st.name} → ${r.name}${prev ? ` (was ${prev})` : ''}`, [`${st.name} signs in to the ${r.portal} portal as ${r.name}`, 'Menus and actions follow the role’s permissions', 'Audit entry written']);
        commit();
        return ev;
    },
    /** Sends fee reminders to the guardians of the given students (parents only, never the child). */
    sendFeeReminders(studentIds) {
        const list = studentIds.map(id => S.students.find(x => x.id === id)).filter((x) => !!x && outstanding(x.id) > 0);
        list.forEach(s => notify(s.parentId, 'Fee reminder', `Fees for ${s.name} are overdue: ${rupee(outstanding(s.id))}. Pay in the app to avoid further late fee.`, 'rupee', 'parent/fees'));
        const ev = emit('FeeReminderSent', list.length === 1 ? `${list[0].name} · ${rupee(outstanding(list[0].id))}` : `${list.length} families reminded`, [`${list.length} reminder(s) to primary guardians (app, plus SMS and WhatsApp in server mode)`, 'Reminder logged on the demand', 'No messages sent to students']);
        commit();
        return ev;
    },
    /** Takes a role away from a staff member; they can't sign in to that portal until given a role again. */
    unassignRole(staffId) {
        const st = S.staff.find(x => x.id === staffId);
        if (!st?.role)
            return { error: 'This person holds no role.' };
        const r = S.roles.find(x => x.id === st.role);
        if (st.role === 'principal' && holdersOfRole('principal').length <= 1)
            return { error: 'The school needs a principal. Assign the role to someone else first; that moves it.' };
        const open = (S.approvals ?? []).filter(a => a.status === 'pending' && a.steps?.[a.step ?? 0]?.ids?.includes(staffId)).length;
        st.role = undefined;
        S.roles.forEach(x => { x.users = holdersOfRole(x.id).length; });
        notify(st.id, 'Role removed', `You no longer hold ${r?.name ?? 'your role'}.`, 'lock');
        const ev = emit('RoleRemoved', `${st.name} no longer holds ${r?.name ?? 'a role'}`, ['Their sign-in to that portal stops', open ? `${open} pending approval(s) move to the next approver for the role` : 'No pending approvals affected', 'Audit entry written']);
        commit();
        return { ev };
    },
    /** Deletes a custom role that no one holds. System roles can't be deleted. */
    deleteRole(roleId) {
        const r = S.roles.find(x => x.id === roleId);
        if (!r)
            return { error: 'Unknown role.' };
        if (r.system)
            return { error: 'System roles can’t be deleted. Remove their holders instead.' };
        const h = holdersOfRole(roleId);
        if (h.length)
            return { error: `Remove ${h.map(x => x.name).join(', ')} from the role first.` };
        S.roles = S.roles.filter(x => x !== r);
        const ev = emit('RoleDeleted', r.name, ['Removed from the role catalogue', 'Audit entry written']);
        commit();
        return { ev };
    },
    createRole(name, portal) {
        const n = name.trim();
        if (!n || S.roles.some(r => r.name.toLowerCase() === n.toLowerCase()))
            return null;
        const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        S.roles.push({ id, name: n, portal: portal === 'Teacher' ? 'Teacher' : 'School', users: 0, system: false, perms: { communication: ['view'] } });
        const ev = emit('RoleCreated', `${n} (${portal} portal)`, ['Starts with view access to Communication', 'Grant permissions in the matrix, then assign a staff member']);
        commit();
        return { id, ev };
    },
    // ---------- timetable (principal / coordinator) ----------
    /** Assigns a subject's teacher in a section. Refused if it would double-book the teacher. */
    allocate(sec, sub, staffId) {
        if (!can('academics', 'edit'))
            return { error: `Only staff with timetable edit rights (${holdersOf('academics', 'edit').join(', ') || 'Academic Coordinator'}) can change the timetable.` };
        ensureDraft();
        const was = TT_DRAFT;
        TT_DRAFT = true;
        try {
            const prev = teacherFor(sec, sub);
            if (prev === staffId)
                return {};
            if (staffId) {
                const conflicts = [];
                for (let di = 0; di < DAY_COUNT; di++)
                    for (let pi = 0; pi < periodsInDay(di); pi++) {
                        if (subjectAt(sec, di, pi) !== sub)
                            continue;
                        const other = busyIn(staffId, di, pi, sec);
                        if (other)
                            conflicts.push(`${DAYS[di]} P${pi + 1} (${other})`);
                    }
                if (conflicts.length)
                    return { error: `${staff(staffId).name} already teaches at ${conflicts.slice(0, 3).join(', ')}${conflicts.length > 3 ? ` and ${conflicts.length - 3} more` : ''}. Move those periods first.` };
            }
            (S.ttDraft.allocations[sec] ||= {})[sub] = staffId;
            const name = staffId ? staff(staffId).name : 'Unassigned';
            S.ttDraft.changes.push(`${sec} ${sub} → ${name}`);
            const ev = emit('TeacherAllocated', `${sec} · ${sub} → ${name}`, [`${countPeriods(sec, sub)} period(s) a week`, 'Saved in the draft; teachers, students and parents see it once the timetable is published', staffId ? `${name}'s load: ${teacherLoad(staffId)} periods a week` : 'Periods show as unassigned']);
            commit();
            return { ev };
        }
        finally {
            TT_DRAFT = was;
        }
    },
    /** Sets one period's subject ('' = free). Refused if that subject's teacher is busy elsewhere then. */
    setPeriod(sec, di, pi, sub) {
        if (!can('academics', 'edit'))
            return { error: `Only staff with timetable edit rights (${holdersOf('academics', 'edit').join(', ') || 'Academic Coordinator'}) can change the timetable.` };
        if (di < 0 || di >= DAY_COUNT || pi >= periodsInDay(di))
            return { error: 'No school in that period.' };
        ensureDraft();
        const was = TT_DRAFT;
        TT_DRAFT = true;
        try {
            if ((subjectAt(sec, di, pi) ?? '') === sub)
                return {};
            const t = sub ? teacherFor(sec, sub) : '';
            const other = t ? busyIn(t, di, pi, sec) : undefined;
            if (other)
                return { error: `${staff(t).name} is teaching ${other} on ${DAYS[di]} P${pi + 1}. Choose another subject or period.` };
            (S.ttDraft.timetable[sec] ||= {})[`${di}-${pi}`] = sub;
            S.ttDraft.changes.push(`${sec} ${DAYS[di]} P${pi + 1} → ${sub || 'Free'}`);
            const ev = emit('PeriodChanged', `${sec} · ${DAYS[di]} P${pi + 1} → ${sub || 'Free'}`, [t ? `${staff(t).name} teaches this period` : sub ? 'No teacher allocated for this subject yet' : 'Free period', 'Day views updated for teacher, students and parents']);
            commit();
            return { ev };
        }
        finally {
            TT_DRAFT = was;
        }
    },
    resetTimetable(sec) {
        if (!can('academics', 'edit'))
            return { error: `Only staff with timetable edit rights (${holdersOf('academics', 'edit').join(', ') || 'Academic Coordinator'}) can change the timetable.` };
        ensureDraft();
        const t = {};
        for (let di = 0; di < DAY_COUNT; di++)
            for (let pi = 0; pi < periodsInDay(di); pi++)
                t[`${di}-${pi}`] = templateSubject(sec, di, pi);
        S.ttDraft.timetable[sec] = t;
        S.ttDraft.changes.push(`${sec} reset to the template`);
        const ev = emit('TimetableReset', `${sec} periods reset to the generated template (draft)`, ['Teacher allocations kept', 'Takes effect when the timetable is published']);
        commit();
        return { ev };
    },
    // ---------- classes & sections (school admin) ----------
    /** Onboard a faculty/staff member into this school only (each school keeps its own staff register). */
    addStaff(i) {
        const name = (i.name || '').trim();
        if (!name)
            return { error: 'Enter the faculty member’s name.' };
        if (S.staff.some(s => !s.left && s.name.toLowerCase() === name.toLowerCase()))
            return { error: 'A staff member with this name already exists in this school.' };
        const basic = Math.max(0, Math.round(i.basic || 40000));
        // the caller may supply the id so the client and server agree on it (needed to link a login)
        const id = i.id && !S.staff.some(s => s.id === i.id) ? i.id : uid('stf');
        const st = {
            id, name, desig: (i.desig || 'Teacher').trim(), dept: (i.dept || 'Academics').trim(), subjects: [],
            basic, da: Math.round(basic * .1), hra: Math.round(basic * .4), special: Math.round(basic * .2),
            qual: i.qual?.trim() || undefined, phone: (i.phone || '').trim(), joined: todayISO(),
            leave: { CL: { bal: 12, total: 12 }, SL: { bal: 10, total: 10 }, EL: { bal: 15, total: 15 } },
            police: 'Pending', pocso: false, type: i.type === 'Non-teaching' ? 'Non-teaching' : 'Teaching', uan: '', regime: 'New', gender: i.gender,
        };
        S.staff.push(st);
        let roleName = '';
        if (i.roleId) {
            const r = S.roles.find(x => x.id === i.roleId);
            if (r) {
                st.role = r.id;
                roleName = r.name;
            }
        }
        const ev = emit('StaffOnboarded', `${name} · ${st.desig}${roleName ? ` · ${roleName}` : ''}`, ['Added to this school’s staff register', roleName ? `Holds the ${roleName} role and can sign in to their portal` : 'No sign-in role yet — assign one under Roles & access', 'Police verification pending', 'If they sign in, create their login under Users & logins']);
        commit();
        return { ev, id };
    },
    /** Onboard a faculty member and give them a chosen level of access to specific modules by creating a personal sign-in role. */
    addFacultyWithAccess(i, access, portal) {
        const entries = Object.entries(access || {}).filter(([m, a]) => S.modules[m] && Array.isArray(a) && a.length);
        if (!entries.length)
            return A.addStaff(i);
        const name = (i.name || '').trim();
        if (!name)
            return { error: 'Enter the faculty member’s name.' };
        const first = name.split(/\s+/)[0] || 'Staff';
        let rname = `${first} — custom access`, k = 2;
        while (S.roles.some(r => r.name.toLowerCase() === rname.toLowerCase()))
            rname = `${first} — custom access ${k++}`;
        const rid = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        const perms = { communication: ['view'] };
        entries.forEach(([m, a]) => { perms[m] = a.filter(x => ['view', 'create', 'edit', 'approve', 'export'].includes(x)); });
        S.roles.push({ id: rid, name: rname, portal, users: 0, system: false, perms });
        const res = A.addStaff({ ...i, roleId: rid });
        if (res.error) {
            S.roles = S.roles.filter(r => r.id !== rid);
            return res;
        }
        S.roles.forEach(x => { x.users = holdersOfRole(x.id).length || x.users; });
        commit();
        return { ...res, roleId: rid };
    },
    /** Record a student's re-enrolment intent for next year (retention funnel). */
    setRetention(sid, intent, reason) {
        const s = S.students.find(x => x.id === sid && !x.left);
        if (!s)
            return { error: 'Student not found.' };
        if (!['continuing', 'leaving', 'undecided'].includes(intent))
            return { error: 'Choose an intent.' };
        s.retention = { intent: intent, reason: (reason || '').trim() || undefined, by: actorName(), at: Date.now() };
        const ev = emit('RetentionUpdated', `${s.name}: ${intent}${reason?.trim() ? ` — ${reason.trim()}` : ''}`, ['Recorded for the re-enrolment report']);
        commit();
        return { ev };
    },
    /** Confirm the child's name and date of birth are correct before the graduation certificate is issued. */
    confirmGraduation(sid) {
        const s = S.students.find(x => x.id === sid && !x.left);
        if (!s)
            return { error: 'Student not found.' };
        s.gradConfirmed = { by: actorName(), at: Date.now() };
        const ev = emit('GraduationConfirmed', `${s.name}: name & date of birth confirmed`, ['Cleared for the graduation certificate']);
        commit();
        return { ev };
    },
    addClass(i) {
        const std = i.stdId ? STANDARD_CLASSES.find(c => c.id === i.stdId) : undefined;
        if (std && S.classes.some(c => c.id === std.id))
            return null;
        const name = (std?.name ?? i.name ?? '').trim();
        if (!name)
            return null;
        if (S.classes.some(c => c.name.toLowerCase() === name.toLowerCase()))
            return null;
        let id = std?.id ?? (name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 8) || 'cls');
        let k = 2;
        while (S.classes.some(c => c.id === id))
            id = `${id}${k++}`;
        let code = std ? std.code : (name.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'CLS');
        let n = 2;
        while (!std && S.classes.some(c => c.code === code || STANDARD_CLASSES.some(x => x.code === code)))
            code = `${code.slice(0, 3)}${n++}`;
        const c = { id, name, level: std?.level ?? i.level ?? 11, wing: std?.wing ?? i.wing ?? 'Primary', tuition: Math.max(0, i.tuition), sections: [], custom: !std, code };
        S.classes.push(c);
        for (let n = 0; n < Math.max(0, Math.min(10, i.sections)); n++)
            addSectionTo(c, i.capacity);
        syncSections();
        const ev = emit('ClassCreated', `${name} · ${c.sections.length} section(s) · ${rupee(c.tuition)} per quarter`, [`${c.sections.map(x => x.id).join(', ') || 'No sections yet'} available for admissions`, 'Timetable template generated for each section', 'Fee plan uses the class tuition', 'Appears in every portal that lists classes']);
        commit();
        return ev;
    },
    addSection(classId, capacity) {
        const c = S.classes.find(x => x.id === classId);
        if (!c)
            return null;
        if (c.sections.length >= 10)
            return null;
        const sec = addSectionTo(c, capacity);
        syncSections();
        const ev = emit('SectionCreated', `${c.name} · section ${sec.id} · capacity ${sec.capacity}`, ['Open for admissions and transfers', 'Timetable template generated; assign subject teachers', 'Assign a class teacher to start attendance']);
        commit();
        return ev;
    },
    updateSection(secId, patch) {
        const d = sectionDef(secId);
        if (!d)
            return null;
        const fx = [];
        if (patch.capacity != null) {
            const enrolled = studentsOf(secId).length;
            d.capacity = Math.max(enrolled, Math.max(1, patch.capacity));
            fx.push(`Capacity ${d.capacity} (${enrolled} enrolled)`);
        }
        if (patch.classTeacher !== undefined) {
            const prev = classTeacherOf(secId);
            if (prev)
                prev.classTeacher = undefined;
            if (patch.classTeacher) {
                const t = staff(patch.classTeacher);
                if (t) {
                    const old = t.classTeacher;
                    t.classTeacher = secId;
                    fx.push(`${t.name} is now class teacher${old && old !== secId ? ` (moved from ${old})` : ''}`);
                    notify(t.id, 'Class teacher assignment', `You are now class teacher of ${secId}.`, 'users', 'teacher/class');
                }
            }
            else
                fx.push('Class teacher removed');
        }
        const ev = emit('SectionUpdated', `${secId}: ${fx.join(' · ')}`, [...fx, 'Attendance and leave approvals follow the class teacher']);
        commit();
        return ev;
    },
    updateClass(classId, patch) {
        const c = S.classes.find(x => x.id === classId);
        if (!c)
            return null;
        if (patch.name && c.custom)
            c.name = patch.name.trim();
        const was = c.tuition;
        if (patch.tuition != null)
            c.tuition = Math.max(0, patch.tuition);
        const cap = feeHooks.capCheck();
        if (cap) {
            c.tuition = was;
            throw new Error(`Not saved: ${cap}`);
        }
        const ev = emit('ClassUpdated', `${c.name} · ${rupee(c.tuition)} per quarter`, ['New fee demands use the updated tuition', 'Existing invoices are unchanged']);
        commit();
        return ev;
    },
    removeSection(secId) {
        const c = classOfSection(secId);
        if (!c)
            return null;
        if (studentsOf(secId).length)
            return null;
        c.sections = c.sections.filter(x => x.id !== secId);
        delete S.allocations?.[secId];
        delete S.timetable?.[secId];
        const ct = classTeacherOf(secId);
        if (ct)
            ct.classTeacher = undefined;
        Object.values(S.marks).forEach(m => { delete m[secId]; });
        syncSections();
        const ev = emit('SectionRemoved', `${c.name} · ${secId}`, ['Removed from timetables, admissions and reports', 'Audit entry written']);
        commit();
        return ev;
    },
    removeClass(classId) {
        const c = S.classes.find(x => x.id === classId);
        if (!c)
            return null;
        if (c.sections.some(x => studentsOf(x.id).length))
            return null;
        c.sections.forEach(x => { delete S.allocations?.[x.id]; delete S.timetable?.[x.id]; const ct = classTeacherOf(x.id); if (ct)
            ct.classTeacher = undefined; Object.values(S.marks).forEach(m => { delete m[x.id]; }); });
        S.classes = S.classes.filter(x => x.id !== classId);
        syncSections();
        const ev = emit('ClassRemoved', c.name, ['Class and its empty sections removed', 'Audit entry written']);
        commit();
        return ev;
    },
    markRead() { S.notifications.forEach(n => { if (n.to === me())
        n.read = true; }); commit(); },
};
// The approval engine calls these originals (captured here, before the app wraps actions to send them to the server).
approvals.finals.staffLeave = A.decideStaffLeave;
approvals.finals.regularisation = A.decideReg;
approvals.finals.studentLeave = A.decideStudentLeave;
approvals.finals.marksUnlock = (ref, ok) => {
    const [exam, sec, sub] = ref.split('|');
    const reason = (S.approvals ?? []).find(a => a.ref === ref && a.status === 'pending')?.meta.note ?? '';
    if (ok)
        return A.unlockMarks(exam, sec, sub, reason);
    notify(teacherFor(sec, sub), 'Unlock not approved', `${sec} · ${sub}: marks stay locked`, 'lock', 'teacher/marks');
    return null;
};
/** Cancels a staff leave: a pending one simply stops; an approved one not yet started gives back the balance, the cover and the attendance marks. */
approvals.cancels.staffLeave = ref => {
    const lv = S.leaves.find(l => l.id === ref);
    if (!lv)
        return 'Leave not found.';
    if (lv.status === 'approved') {
        if (lv.from <= todayISO())
            return 'This leave has already started. Ask HR to adjust it.';
        const st = staff(lv.staffId);
        const dates = dateRange(lv.from, lv.to).filter(d => isWorkingDay(d, "staff"));
        const bal = st.leave[lv.type];
        if (bal)
            bal.bal += dates.length - (lv.lop ?? 0);
        dates.forEach(d => { if (S.staffAtt[d]?.[st.id]?.status === 'L')
            delete S.staffAtt[d][st.id]; });
        const gone = S.subs.filter(x => x.from === st.id && dates.includes(x.date));
        gone.forEach(x => notify(x.to, 'Substitution cancelled', `${x.sec} ${x.subject} P${x.period + 1} · ${dfmt(x.date)} — ${st.name} is back`, 'calendar', 'teacher/day'));
        S.subs = S.subs.filter(x => !gone.includes(x));
        lv.lop = 0;
    }
    lv.status = 'cancelled';
    return null;
};
approvals.cancels.studentLeave = ref => { const l = S.studentLeaves.find(x => x.id === ref); if (!l)
    return 'Leave not found.'; if (l.status === 'approved' && l.from <= todayISO())
    return 'This leave has already started.'; l.status = 'cancelled'; return null; };
approvals.cancels.regularisation = ref => { const r = S.regs.find(x => x.id === ref); if (!r || r.status !== 'pending')
    return 'Only a pending request can be withdrawn.'; r.status = 'cancelled'; return null; };
/** Data saved before per-user School roles: add the Academic Coordinator and give timetable editing to that role only. */
function migrateRoles() {
    if (!S.staff.some(x => x.id === 'stf_principal')) {
        assignDefaultRoles(S.staff);
        return;
    } // real (imported) school: no sample people
    if (!S.staff.some(x => x.id === 'stf_nandini')) {
        const base = 46000;
        S.staff.splice(1, 0, { id: 'stf_nandini', name: 'Nandini Kulkarni', desig: 'Academic Coordinator', dept: 'Academics', subjects: [], basic: base, da: base * .1, hra: base * .4, special: base * .2, qual: 'M.Sc, M.Ed', role: 'coordinator', phone: '9845000111', joined: '2019-06-01', leave: { CL: { bal: 8, total: 12 }, SL: { bal: 6, total: 10 }, EL: { bal: 12, total: 15 } }, police: 'Verified', pocso: true, type: 'Non-teaching', uan: '100912345678', regime: 'New' });
        const p = S.roles.find(r => r.id === 'principal');
        if (p)
            p.perms.academics = (p.perms.academics || []).filter(a => a !== 'edit' && a !== 'create');
        const c = S.roles.find(r => r.id === 'coordinator');
        if (c)
            c.perms.academics = ['view', 'create', 'edit', 'approve', 'export'];
    }
    if (!S.staff.some(x => x.id === 'stf_rekha')) {
        const base = 24000;
        S.staff.push({ id: 'stf_rekha', name: 'Rekha Shenoy', desig: 'Front Office Executive', dept: 'Administration', subjects: [], basic: base, da: base * .1, hra: base * .4, special: base * .2, role: 'office', phone: '9845000222', joined: '2021-06-01', leave: { CL: { bal: 9, total: 12 }, SL: { bal: 7, total: 10 }, EL: { bal: 10, total: 15 } }, police: 'Verified', pocso: true, type: 'Non-teaching', uan: '100912345679', regime: 'New' });
    }
    assignDefaultRoles(S.staff);
}
/** Gives every system role a named holder so each one can be signed in to and tested. */
export function assignDefaultRoles(list) {
    const want = { stf_principal: 'principal', stf_nandini: 'coordinator', stf_suresh: 'accountant', stf_geeta: 'hr', stf_rekha: 'office' };
    list.forEach(st => {
        if (st.role)
            return;
        if (want[st.id])
            st.role = want[st.id];
        else if (st.type === 'Teaching')
            st.role = st.classTeacher ? 'classteacher' : 'subjectteacher';
    });
}
export function countPeriods(sec, sub) {
    let n = 0;
    for (let di = 0; di < DAY_COUNT; di++)
        for (let pi = 0; pi < periodsInDay(di); pi++)
            if (subjectAt(sec, di, pi) === sub)
                n++;
    return n;
}
export function addSectionTo(c, capacity) {
    const used = new Set(c.sections.map(x => x.name));
    let letter = 'A';
    while (used.has(letter))
        letter = String.fromCharCode(letter.charCodeAt(0) + 1);
    const slot = Math.max(5, ...S.classes.flatMap(x => x.sections.map(y => y.slot))) + 1;
    const sec = { id: sectionId(c, letter), name: letter, capacity: Math.max(1, Math.round(capacity) || 40), slot };
    c.sections.push(sec);
    c.sections.sort((a, b) => a.name.localeCompare(b.name));
    // open mark sheets for every exam so marks entry and report cards work immediately
    S.exams.forEach(e => { S.marks[e.id] ||= {}; S.marks[e.id][sec.id] = Object.fromEntries((c.wing === 'Pre-primary' ? PRE_SUBJECTS : SUBJECTS).map(sub => [sub, { entries: {}, status: 'open', at: Date.now() }])); });
    return sec;
}
/** Tells the coordinator (or principal) that proposed cover needs confirming. */
export function coverToConfirm(subs, forName) {
    const n = subs.filter(x => x.status === 'proposed').length;
    if (!n)
        return;
    routeTo('coordinator').forEach(id => notify(id, 'Cover to confirm', `${n} period(s) for ${forName}: check the proposed substitutes`, 'calendar', 'school/academics'));
}
export function proposeSubs(staffId, dates) {
    const res = [];
    const load = {};
    dates.forEach(date => {
        const di = dayIdx(date);
        if (di < 0 || !isWorkingDay(date, "students"))
            return;
        PERIODS.forEach((p, pi) => {
            SECTIONS.forEach(sec => {
                const sub = subjectAt(sec, di, pi);
                if (!sub || teacherFor(sec, sub) !== staffId)
                    return;
                const busy = new Set(SECTIONS.map(s2 => { const x = subjectAt(s2, di, pi); return x && teacherFor(s2, x); }));
                const onLeave = (id) => S.staffAtt[date]?.[id]?.status === 'L';
                const cands = teachingStaff().filter(t => t.id !== staffId && !busy.has(t.id) && !onLeave(t.id) && !res.some(x => x.date === date && x.period === pi && x.to === t.id) && !S.subs.some(x => x.date === date && x.period === pi && x.to === t.id));
                cands.sort((a, b) => (Number(b.subjects.includes(sub)) - Number(a.subjects.includes(sub))) || ((load[a.id] || 0) - (load[b.id] || 0)));
                const to = cands[0];
                if (to) {
                    load[to.id] = (load[to.id] || 0) + 1;
                    res.push({ id: uid('sb'), date, period: pi, sec, subject: sub, from: staffId, to: to.id, status: S.policy.subsConfirm ? 'proposed' : 'assigned' });
                }
            });
        });
    });
    return res;
}
export function audienceLabel(a) { return { all: 'Everyone', parents: 'All parents', teachers: 'All staff', students: 'All students' }[a] || `Class ${a}`; }
/** Sends a circular to its audience on the chosen channels; returns how many people. */
export function sendCircular(c) {
    const rec = circularRecipients(c.audience);
    rec.forEach(id => notify(id, 'New circular', c.title, 'megaphone', '', { ref: c.id, channels: c.channels }));
    c.recipients = rec.length;
    c.status = 'published';
    return rec.length;
}
function circularRecipients(a) {
    // students who have left (TC issued) and their families no longer receive circulars
    const current = S.students.filter(s => !s.left);
    const parents = [...new Set(current.filter(s => a === 'all' || a === 'parents' || s.sec === a).map(s => s.parentId))];
    const studs = current.filter(s => a === 'all' || a === 'students' || s.sec === a).map(s => s.id);
    const teachers = S.staff.filter(s => a === 'all' || a === 'teachers' || s.classTeacher === a).map(s => s.id);
    return [...(a === 'teachers' || a === 'students' ? [] : parents), ...(a === 'teachers' || a === 'parents' ? [] : studs), ...(a === 'parents' || a === 'students' ? [] : teachers)];
}
export function circularsFor(portal, id) {
    return S.circulars.filter(c => {
        // a circular waiting for approval (or rejected) is seen only by the office
        if ((c.status === 'pending' || c.status === 'rejected') && portal !== 'school' && portal !== 'admin')
            return false;
        if (c.audience === 'all')
            return true;
        if (portal === 'teacher')
            return c.audience === 'teachers' || c.audience === staff(id)?.classTeacher;
        if (portal === 'student')
            return c.audience === 'students' || c.audience === student(id)?.sec;
        if (portal === 'parent')
            return c.audience === 'parents' || childrenOf(id).some(s => s.sec === c.audience);
        return true;
    });
}
export const feeFor = (sec) => classOfSection(sec)?.tuition ?? 18000;
// ---------- seed ----------
function seed(t) {
    let h = 7;
    for (const c of t.tenantId)
        h = (h * 31 + c.charCodeAt(0)) % 2147483646;
    const r = rng(t.tenantId === 'greenwood' ? 20261128 : h + 1);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const ri = (a, b) => a + Math.floor(r() * (b - a + 1));
    const pad = (n, l = 2) => String(n).padStart(l, '0');
    const today = todayISO();
    let dmN = 0, rcN = 0;
    const first = {
        M: ['Aditya', 'Arjun', 'Vihaan', 'Kabir', 'Rohan', 'Ishaan', 'Reyansh', 'Krishna', 'Atharv', 'Dhruv', 'Sai', 'Karthik', 'Rahul', 'Nikhil', 'Varun', 'Pranav', 'Tejas', 'Yash'],
        F: ['Ananya', 'Saanvi', 'Aadhya', 'Kavya', 'Ira', 'Myra', 'Anika', 'Riya', 'Meera', 'Pooja', 'Sneha', 'Tara', 'Nisha', 'Lakshmi', 'Navya', 'Shreya', 'Divya', 'Avni'],
    };
    const last = ['Reddy', 'Iyer', 'Nair', 'Gowda', 'Patel', 'Rao', 'Menon', 'Kulkarni', 'Shetty', 'Hegde', 'Das', 'Joshi', 'Pillai', 'Bhat', 'Naidu', 'Kamath'];
    const tongues = ['Kannada', 'Hindi', 'Tamil', 'Telugu', 'Malayalam', 'Marathi', 'Kannada', 'Konkani'];
    const staffList = [
        { id: 'stf_principal', name: 'Dr. Meera Iyer', desig: 'Principal', dept: 'Administration', subjects: [], basic: 72000, role: 'principal' },
        { id: 'stf_nandini', name: 'Nandini Kulkarni', desig: 'Academic Coordinator', dept: 'Academics', subjects: [], basic: 46000, role: 'coordinator', qual: 'M.Sc, M.Ed' },
        { id: 'stf_priya', name: 'Priya Nair', desig: 'TGT Mathematics', dept: 'Mathematics', subjects: ['Mathematics'], basic: 38000, classTeacher: '8A', qual: 'M.Sc, B.Ed, CTET' },
        { id: 'stf_arun', name: 'Arun Kumar', desig: 'TGT Science', dept: 'Science', subjects: ['Science'], basic: 36500, classTeacher: '8B', qual: 'M.Sc, B.Ed' },
        { id: 'stf_lata', name: 'Lata Hegde', desig: 'PGT English', dept: 'Languages', subjects: ['English'], basic: 41000, classTeacher: '9A', qual: 'M.A, B.Ed' },
        { id: 'stf_ravi', name: 'Ravi Shetty', desig: 'TGT Social Science', dept: 'Humanities', subjects: ['Social Science'], basic: 37000, classTeacher: '10A', qual: 'M.A, B.Ed' },
        { id: 'stf_sunita', name: 'Sunita Joshi', desig: 'TGT Hindi', dept: 'Languages', subjects: ['Hindi'], basic: 34000, classTeacher: '7A', qual: 'M.A, B.Ed' },
        { id: 'stf_manju', name: 'Manjunath Gowda', desig: 'TGT Kannada', dept: 'Languages', subjects: ['Kannada'], basic: 33000, classTeacher: '6A', qual: 'M.A, B.Ed, KARTET' },
        { id: 'stf_farah', name: 'Farah Khan', desig: 'Computer Teacher', dept: 'Computer Science', subjects: ['Computer'], basic: 18000, special: 22000, qual: 'MCA' },
        { id: 'stf_deepak', name: 'Deepak Rao', desig: 'PRT Mathematics', dept: 'Mathematics', subjects: ['Mathematics'], basic: 29000, qual: 'B.Sc, B.Ed' },
        { id: 'stf_kavitha', name: 'Kavitha Menon', desig: 'TGT Science', dept: 'Science', subjects: ['Science'], basic: 35000, qual: 'M.Sc, B.Ed' },
        { id: 'stf_suresh', name: 'Suresh Patil', desig: 'Accountant', dept: 'Accounts', subjects: [], basic: 30000 },
        { id: 'stf_geeta', name: 'Geeta Bhat', desig: 'HR Manager', dept: 'Human Resources', subjects: [], basic: 34000 },
        { id: 'stf_lakshmi', name: 'Lakshmi Devi', desig: 'Librarian', dept: 'Library', subjects: [], basic: 22000 },
        { id: 'stf_ramesh', name: 'Ramesh Naik', desig: 'Driver', dept: 'Transport', subjects: [], basic: 12500, special: 2500 },
        { id: 'stf_rekha', name: 'Rekha Shenoy', desig: 'Front Office Executive', dept: 'Administration', subjects: [], basic: 24000, role: 'office' },
    ];
    const staffArr = staffList.map((s) => ({
        ...s, phone: `9${ri(100000000, 999999999)}`, joined: `20${ri(12, 24)}-06-01`, da: s.da ?? Math.round(s.basic * .1), hra: s.hra ?? Math.round(s.basic * .4), special: s.special ?? Math.round(s.basic * .2),
        leave: { CL: { bal: ri(4, 9), total: 12 }, SL: { bal: ri(3, 8), total: 10 }, EL: { bal: ri(6, 15), total: 15 } }, police: r() > .12 ? 'Verified' : 'Pending', pocso: true,
        type: s.subjects.length ? 'Teaching' : 'Non-teaching', uan: `1009${ri(10000000, 99999999)}`, regime: 'New',
    }));
    assignDefaultRoles(staffArr);
    const classes = defaultClasses();
    const SPrev = S;
    S = { classes };
    syncSections(classes);
    const students = [];
    SECTIONS.forEach(sec => {
        for (let i = 0; i < 12; i++) {
            let g = r() < .5 ? 'M' : 'F', fn = pick(first[g]), ln = pick(last), id = `stu_${sec}_${i + 1}`, parentId = 'par_' + id;
            if (sec === '8A' && i === 0) {
                id = 'stu_aarav';
                fn = 'Aarav';
                ln = 'Sharma';
                g = 'M';
                parentId = 'par_rajesh';
            }
            if (sec === '6A' && i === 0) {
                id = 'stu_diya';
                fn = 'Diya';
                ln = 'Sharma';
                g = 'F';
                parentId = 'par_rajesh';
            }
            const cls = classOfSection(sec)?.level ?? 6;
            students.push({
                id, name: `${fn} ${ln}`, gender: g, sec, roll: i + 1, adm: `${t.code}/${2026 - ri(0, cls - 1)}/${pad(students.length + 101, 4)}`,
                dob: `${2026 - cls - 6}-${pad(ri(1, 12))}-${pad(ri(1, 28))}`, blood: pick(['A+', 'B+', 'O+', 'AB+', 'O-', 'B-']), apaar: `${ri(100000, 999999)}${ri(100000, 999999)}`, apaarStatus: r() > .15 ? 'Generated' : 'Pending consent',
                pen: `${ri(1000, 9999)}${ri(1000000, 9999999)}`, route: id === 'stu_aarav' ? 'R2' : id === 'stu_diya' ? 'R2' : r() < .5 ? pick(['R1', 'R2', 'R3']) : null,
                ability: id === 'stu_aarav' ? .82 : id === 'stu_diya' ? .88 : .42 + r() * .52,
                guardian: parentId === 'par_rajesh' ? { name: 'Rajesh Sharma', relation: 'Father', phone: '98450 12345' } : { name: `${pick(first.M)} ${ln}`, relation: 'Father', phone: `9${ri(100000000, 999999999)}` },
                mother: parentId === 'par_rajesh' ? 'Neha Sharma' : `${pick(first.F)} ${ln}`,
                parentId, category: pick(['General', 'General', 'General', 'OBC', 'SC', 'ST']), aadhaar: `XXXX XXXX ${ri(1000, 9999)}`, tongue: id.includes('aarav') || id.includes('diya') ? 'Hindi' : pick(tongues),
                medical: r() < .12 ? pick(['Asthma — inhaler in bag', 'Peanut allergy', 'Wears spectacles']) : '', house: pick(['Ganga', 'Kaveri', 'Narmada', 'Godavari']), joined: '2024-06-01',
            });
        }
    });
    const ctOf = (sec) => staffArr.find(s => s.classTeacher === sec)?.id;
    // attendance history
    const att = {}, staffAtt = {};
    for (let k = 40; k >= 1; k--) {
        const d = new Date();
        d.setDate(d.getDate() - k);
        if (d.getDay() === 0)
            continue;
        const iso = localISO(d);
        att[iso] = {};
        staffAtt[iso] = {};
        SECTIONS.forEach(sec => {
            const marks = {};
            students.filter(s => s.sec === sec).forEach(s => { const x = r(); marks[s.id] = x < (s.id === 'stu_aarav' ? .03 : .055) ? 'A' : x < .075 ? 'L' : x < .1 ? 'T' : 'P'; });
            att[iso][sec] = { marks, submitted: true, by: ctOf(sec), at: new Date(iso + 'T09:' + pad(ri(0, 29))).getTime() };
        });
        staffArr.forEach(s => {
            const x = r();
            staffAtt[iso][s.id] = x < .025 ? { status: 'A' } : x < .06 ? { status: 'L', type: 'CL' } : x < .14 ? { status: 'Late', in: `08:${pad(ri(16, 40))}`, out: `15:${pad(ri(30, 59))}`, method: 'Geo-fence' } : { status: 'P', in: `08:${pad(ri(0, 14))}`, out: `15:${pad(ri(30, 59))}`, method: r() < .85 ? 'Geo-fence' : 'Biometric' };
        });
    }
    // today: most sections in, two pending; most staff punched in
    att[today] = {};
    ['6A', '7A', '9A', '10A'].forEach(sec => {
        const marks = {};
        students.filter(s => s.sec === sec).forEach(s => { const x = r(); marks[s.id] = x < .06 ? 'A' : x < .09 ? 'T' : 'P'; });
        att[today][sec] = { marks, submitted: true, by: ctOf(sec), at: new Date(today + 'T09:' + pad(ri(2, 25))).getTime() };
    });
    staffAtt[today] = {};
    staffArr.forEach(s => { if (['stf_priya', 'stf_arun'].includes(s.id))
        return; if (s.id === 'stf_deepak') {
        staffAtt[today][s.id] = { status: 'L', type: 'SL' };
        return;
    } staffAtt[today][s.id] = { status: r() < .15 ? 'Late' : 'P', in: `08:${pad(ri(0, 20))}`, method: 'Geo-fence', fence: 'Main campus', dist: ri(8, 120), acc: ri(6, 30), lat: 12.9719 + (r() - .5) * .002, lng: 77.6412 + (r() - .5) * .002 }; });
    // fees
    const QS = [['Q1', '2026-04-10'], ['Q2', '2026-07-10'], ['Q3', '2026-10-10'], ['Q4', '2027-01-10']];
    const demands = [], receipts = [];
    students.forEach(s => {
        QS.forEach(([q, due], qi) => {
            const items = [{ head: 'Tuition fee', amount: feeFor(s.sec) }];
            if (s.route)
                items.push({ head: 'Transport fee', amount: 4500 });
            if (q === 'Q1')
                items.push({ head: 'Annual activity fee', amount: 6000 });
            const ds = items.map((it) => ({ id: 'dm' + (dmN++), sid: s.id, title: `${it.head} — ${q}`, head: it.head, q, amount: it.amount, due, status: 'due' }));
            demands.push(...ds);
            const paid = qi < 2 || (qi === 2 && (s.id === 'stu_diya' || (s.id !== 'stu_aarav' && r() < .74)));
            if (paid) {
                const rec = { at: 0, id: 'rc' + rcN, no: `RCT/${AY}/${pad(++rcN, 5)}`, sid: s.id, amount: ds.reduce((a, d) => a + d.amount, 0), late: 0, mode: pick(['UPI', 'UPI', 'UPI', 'Card', 'Cash', 'Net banking', 'UPI AutoPay']), date: addDays(due, -ri(0, 9)), demandIds: ds.map(d => d.id), by: 'Parent app' };
                rec.at = new Date(rec.date + 'T11:00').getTime();
                ds.forEach(d => { d.status = 'paid'; d.receiptId = rec.id; });
                receipts.push(rec);
            }
        });
    });
    // a few counter receipts today
    students.filter(s => s.sec === '9A').slice(0, 3).forEach(s => {
        const ds = demands.filter(d => d.sid === s.id && d.q === 'Q3' && d.status === 'due');
        if (!ds.length)
            return;
        const rec = { id: 'rc' + rcN, no: `RCT/${AY}/${pad(++rcN, 5)}`, sid: s.id, amount: ds.reduce((a, d) => a + d.amount, 0) + 500, late: 500, mode: 'UPI', date: today, at: Date.now() - ri(1, 4) * 3600000, demandIds: ds.map(d => d.id), by: 'Parent app' };
        ds.forEach(d => { d.status = 'paid'; d.receiptId = rec.id; d.latePaid = 500 / ds.length; });
        receipts.push(rec);
    });
    // exams & marks
    const exams = [
        { id: 'pt1', name: 'Periodic Test 1', short: 'PT1', max: 40, date: '2026-07-20' },
        { id: 'hy', name: 'Half-Yearly Exam', short: 'HY', max: 80, date: '2026-09-28' },
        { id: 'pt2', name: 'Periodic Test 2', short: 'PT2', max: 40, date: '2026-11-20' },
    ];
    const marks = {};
    exams.forEach((e, ei) => {
        marks[e.id] = {};
        SECTIONS.forEach(sec => {
            marks[e.id][sec] = {};
            SUBJECTS.forEach((sub, subi) => {
                const open = e.id === 'pt2' && sub === 'Mathematics' && ['8A', '8B', '9A', '10A'].includes(sec);
                const entries = {};
                if (!open)
                    students.filter(s => s.sec === sec).forEach(s => {
                        entries[s.id] = r() < .015 ? 'AB' : Math.max(0, Math.min(e.max, Math.round(e.max * (s.ability + (r() - .5) * .22 + (subi % 3 - 1) * .03 + ei * .015))));
                    });
                marks[e.id][sec][sub] = { entries, status: open ? 'open' : 'locked', by: teacherFor(sec, sub), at: new Date(e.date).getTime() + 5 * 86400000 };
            });
        });
    });
    // homework
    const hw = (sec, subject, title, desc, due, max, rate) => {
        const h = { id: 'hw' + Math.floor(r() * 1e9), sec, subject, title, desc, due, max, by: teacherFor(sec, subject), at: Date.now() - ri(1, 3) * 86400000, subs: {} };
        students.filter(s => s.sec === sec).forEach(s => { if (r() < rate && s.id !== 'stu_aarav')
            h.subs[s.id] = { at: Date.now() - ri(1, 30) * 3600000, text: 'Submitted in notebook; photo attached.', file: 'page1.jpg', grade: rate > .8 ? ri(Math.round(max * .5), max) : null }; });
        return h;
    };
    const homework = [
        hw('8A', 'Mathematics', 'Linear equations — Exercise 2.3 (Q1–12)', 'Solve and show each step. Q10–12 are word problems: write the equation before solving.', nextWorkingDay(today, 2), 10, .2),
        hw('8A', 'Science', 'Crop production — label the diagram', 'Draw and label the stages of crop production; one paragraph on irrigation methods.', nextWorkingDay(today, 1), 10, .35),
        hw('8A', 'English', 'Letter to the editor', 'Write a 150-word letter about traffic near the school gate.', addDays(today, -2), 10, .9),
        hw('8B', 'Mathematics', 'Linear equations — Exercise 2.2', 'Questions 1–10.', nextWorkingDay(today, 1), 10, .5),
        hw('9A', 'Mathematics', 'Polynomials — remainder theorem worksheet', 'Complete worksheet 3 (attached in class).', nextWorkingDay(today, 3), 20, .1),
        hw('6A', 'Kannada', 'ಪದ್ಯ — ಕಂಠಪಾಠ', 'Learn the first two stanzas by heart.', nextWorkingDay(today, 1), 5, .4),
        hw('6A', 'Science', 'Sorting materials into groups', 'List 10 objects at home and group them by material.', nextWorkingDay(today, 2), 10, .3),
    ];
    homework[2].subs['stu_aarav'] = { at: Date.now() - 3 * 86400000, text: 'Letter attached.', file: 'letter.jpg', grade: 8 };
    const circulars = [
        { id: 'ci1', title: 'Annual Sports Day on 12 December', body: 'Sports Day will be held on the main ground from 8:00 am. Students report in house T-shirts. Parents are welcome from 9:30 am; please carry your parent ID card.', audience: 'all', date: addDays(today, -1), at: Date.now() - 86400000, by: 'Dr. Meera Iyer', acks: [] },
        { id: 'ci2', title: 'Winter uniform from 1 December', body: 'The winter uniform (navy blazer or sweater) is compulsory from 1 December. The uniform counter is open 8:00–10:00 am on working days.', audience: 'parents', date: addDays(today, -3), at: Date.now() - 3 * 86400000, by: 'Office', acks: ['par_stu_8A_2'] },
        { id: 'ci3', title: 'Staff meeting — Monday 3:45 pm', body: 'Agenda: PT2 moderation, half-yearly analysis, Sports Day duties. Venue: AV room.', audience: 'teachers', date: addDays(today, -2), at: Date.now() - 2 * 86400000, by: 'Dr. Meera Iyer', acks: [] },
        { id: 'ci4', title: 'Class 8 science exhibition — project groups', body: 'Groups and topics are posted on the class notice board. Models are due on 18 December.', audience: '8A', date: addDays(today, -4), at: Date.now() - 4 * 86400000, by: 'Arun Kumar', acks: [] },
    ];
    const nt = (to, title, body, icon, link, hrs, read = false) => ({ id: 'nt' + Math.floor(r() * 1e9), to, title, body, icon, link, at: Date.now() - hrs * 3600000, read });
    const notifications = [
        nt('par_rajesh', 'Fee overdue', 'Aarav Sharma · Q3 tuition and transport are overdue. Late fee applies.', 'alert', 'parent/fees', 3),
        nt('par_rajesh', 'Marks published', 'Aarav · Periodic Test 2 · Science: 34/40', 'award', 'parent/academics', 20),
        nt('par_rajesh', 'Bus boarded', 'Aarav and Diya boarded Route 2 at 07:34', 'bus', 'parent/bus', 6, true),
        nt('stf_priya', 'Attendance pending', 'Mark 8A attendance before the 09:30 cut-off.', 'clock', 'teacher/attendance', 1),
        nt('stf_principal', 'Leave request', 'Arun Kumar: CL · 2 day(s) — periods need cover', 'calendar', 'school/approvals', 5),
        nt('stf_principal', 'Regularisation request', 'Ravi Shetty: Punch outside fence — board exam centre duty', 'clock', 'school/approvals', 26),
        nt('stu_aarav', 'New homework', 'Mathematics: Linear equations — Exercise 2.3', 'book', 'student/homework', 22),
        nt('usr_admin', 'Board Pack update', 'CBSE pack 2026.2 released: two-exam scheme for Class 10.', 'award', 'admin/boards', 48),
    ];
    const kid8A5 = students.filter(s => s.sec === '8A')[4];
    const leaves = [
        { id: 'lv1', staffId: 'stf_arun', type: 'CL', from: nextWorkingDay(today, 2), to: nextWorkingDay(today, 3), days: 2, reason: 'Family function in Mysuru', status: 'pending', at: Date.now() - 5 * 3600000 },
        { id: 'lv0', staffId: 'stf_priya', type: 'SL', from: addDays(today, -15), to: addDays(today, -15), days: 1, reason: 'Fever', status: 'approved', at: Date.now() - 16 * 86400000, decidedBy: 'Dr. Meera Iyer', lop: 0 },
        { id: 'lv2', staffId: 'stf_deepak', type: 'SL', from: today, to: today, days: 1, reason: 'Medical appointment', status: 'approved', at: Date.now() - 86400000, decidedBy: 'Dr. Meera Iyer', lop: 0 },
    ];
    const studentLeaves = [
        { id: 'sl1', sid: kid8A5.id, from: today, to: today, reason: 'Fever since last night', status: 'pending', by: kid8A5.parentId, at: Date.now() - 2 * 3600000 },
    ];
    const regs = [
        { id: 'rg1', staffId: 'stf_ravi', date: addDays(today, -1), kind: 'Punch outside fence', note: 'On board practical-exam duty at the external centre', dist: 4200, time: '08:05', status: 'pending', at: Date.now() - 26 * 3600000 },
    ];
    const enquiries = [
        ['Advait Kulkarni', 'Sameer Kulkarni', '8', 'Website', 'Enquiry'], ['Ishita Rao', 'Kiran Rao', '6', 'Walk-in', 'Enquiry'], ['Mohammed Zayan', 'Imran Ali', '9', 'Referral', 'Applied'],
        ['Tanvi Shetty', 'Prakash Shetty', '7', 'Campaign QR', 'Applied'], ['Aryan Joshi', 'Mahesh Joshi', '8', 'Phone', 'Test'], ['Kiara Das', 'Ritu Das', '6', 'Website', 'Offer'],
        ['Samarth Bhat', 'Ganesh Bhat', '10', 'Walk-in', 'Offer'], ['Anvi Menon', 'Suresh Menon', '7', 'Referral', 'Admitted'],
    ].map(([child, parent, cls, source, stage], i) => ({ id: 'en' + i, child, parent, phone: `9${ri(100000000, 999999999)}`, cls, source, stage: stage, at: Date.now() - ri(1, 20) * 86400000, score: stage === 'Test' || stage === 'Offer' ? ri(62, 94) : null }));
    const books = [
        ['Wings of Fire', 'A. P. J. Abdul Kalam', 'Biography'], ['The Story of My Experiments with Truth', 'M. K. Gandhi', 'Biography'], ['Malgudi Days', 'R. K. Narayan', 'Fiction'],
        ['The Blue Umbrella', 'Ruskin Bond', 'Fiction'], ['Panchatantra Tales', 'Vishnu Sharma (retold)', 'Fiction'], ['NCERT Mathematics Exemplar — Class 8', 'NCERT', 'Reference'],
        ['Science Experiments for Young Minds', 'Library collection', 'Science'], ['Atlas of India', 'Library collection', 'Reference'], ['Gitanjali', 'Rabindranath Tagore', 'Poetry'],
        ['Swami and Friends', 'R. K. Narayan', 'Fiction'], ['Tenali Raman Stories', 'Retold', 'Fiction'], ['Ignited Minds', 'A. P. J. Abdul Kalam', 'Non-fiction'],
        ['Basics of Python for School', 'Library collection', 'Computer'], ['A Brief History of Time', 'Stephen Hawking', 'Science'], ['Discovery of India', 'Jawaharlal Nehru', 'History'],
    ].map(([title, author, cat], i) => { const copies = ri(1, 5); return { id: 'bk' + i, title, author, cat, copies, available: Math.max(0, copies - ri(0, 2)), isbn: `978-81-${ri(1000, 9999)}-${ri(100, 999)}-${ri(0, 9)}`, reservations: [] }; });
    const loans = [
        { id: 'ln1', bookId: 'bk2', sid: 'stu_aarav', issued: addDays(today, -10), due: addDays(today, 4), returned: null },
        { id: 'ln2', bookId: 'bk0', sid: 'stu_diya', issued: addDays(today, -18), due: addDays(today, -4), returned: null },
        { id: 'ln3', bookId: 'bk5', sid: students[30].id, issued: addDays(today, -6), due: addDays(today, 8), returned: null },
    ];
    const routes = [
        { id: 'R1', name: 'Indiranagar loop', vehicle: 'KA-01-F-4521', driver: 'Ramesh Naik', attendant: 'Shobha', capacity: 40, stops: [['Indiranagar 100 ft Rd', '07:15'], ['Domlur', '07:28'], ['HAL 2nd Stage', '07:40'], ['School gate', '08:05']], fitness: '2027-03-31', insurance: addDays(today, 17), puc: addDays(today, 7), gps: 'AIS-140 online' },
        { id: 'R2', name: 'Koramangala express', vehicle: 'KA-01-G-7782', driver: 'Venkatesh', attendant: 'Mary', capacity: 40, stops: [['Koramangala 5th Block', '07:20'], ['Sony Signal', '07:34'], ['Ejipura', '07:44'], ['Old Airport Rd', '07:52'], ['School gate', '08:02']], fitness: '2027-01-20', insurance: '2027-05-10', puc: '2027-02-01', gps: 'AIS-140 online' },
        { id: 'R3', name: 'Whitefield link', vehicle: 'KA-53-H-1190', driver: 'Iqbal', attendant: 'Lalitha', capacity: 32, stops: [['ITPL Main Rd', '06:55'], ['Marathahalli', '07:20'], ['Kundalahalli', '07:32'], ['School gate', '08:08']], fitness: addDays(today, 24), insurance: '2027-04-02', puc: '2027-03-11', gps: 'AIS-140 online' },
    ];
    const MODS = {
        admissions: ['Admissions & CRM', ['school']], attendance: ['Attendance', ['school', 'teacher', 'student', 'parent']], academics: ['Timetable & academics', ['school', 'teacher', 'student', 'parent']],
        homework: ['Homework', ['teacher', 'student', 'parent']], exams: ['Exams & report cards', ['school', 'teacher', 'student', 'parent']], fees: ['Fees & finance', ['school', 'parent']],
        hrms: ['HRMS & payroll', ['school', 'teacher']], transport: ['Transport', ['school', 'parent']], library: ['Library', ['school', 'student']],
        communication: ['Communication', ['school', 'teacher', 'student', 'parent']], ptm: ['PTM booking', ['parent']],
    };
    const modules = {};
    Object.entries(MODS).forEach(([k, [label, ps]]) => { modules[k] = { label, on: t.modules.includes(k), portals: Object.fromEntries(ps.map(p => [p, true])) }; });
    const ALL = ['view', 'create', 'edit', 'approve', 'export'];
    const roles = [
        { id: 'principal', name: 'Principal', portal: 'School', users: 1, system: true, perms: Object.fromEntries(Object.keys(modules).map(m => [m, m === 'academics' ? ['view', 'approve', 'export'] : ALL])) },
        { id: 'coordinator', name: 'Academic Coordinator', portal: 'School', users: 1, system: true, perms: { academics: ALL, exams: ['view', 'edit', 'approve'], homework: ['view'], attendance: ['view', 'approve'], communication: ['view', 'create'] } },
        { id: 'accountant', name: 'Accountant', portal: 'School', users: 1, system: true, perms: { fees: ['view', 'create', 'edit', 'export'], hrms: ['view'], transport: ['view'] } },
        { id: 'hr', name: 'HR Manager', portal: 'School', users: 1, system: true, perms: { hrms: ALL, attendance: ['view', 'approve', 'export'] } },
        { id: 'office', name: 'Front Office', portal: 'School', users: 2, system: true, perms: { admissions: ['view', 'create', 'edit'], communication: ['view'], transport: ['view'] } },
        { id: 'classteacher', name: 'Class Teacher', portal: 'Teacher', users: 6, system: true, perms: { attendance: ['view', 'create', 'edit', 'approve'], homework: ['view', 'create', 'edit'], exams: ['view', 'create', 'edit'], communication: ['view', 'create'], academics: ['view'] } },
        { id: 'subjectteacher', name: 'Subject Teacher', portal: 'Teacher', users: 9, system: true, perms: { attendance: ['view'], homework: ['view', 'create', 'edit'], exams: ['view', 'create', 'edit'], academics: ['view'] } },
        { id: 'parent', name: 'Primary Guardian', portal: 'Parent', users: 71, system: true, perms: { fees: ['view', 'create'], attendance: ['view'], exams: ['view'], homework: ['view'], transport: ['view'], ptm: ['view', 'create'], communication: ['view'] } },
        { id: 'student', name: 'Student', portal: 'Student', users: 72, system: true, perms: { homework: ['view', 'create'], exams: ['view'], attendance: ['view'], library: ['view', 'create'], communication: ['view'] } },
    ];
    const ev = (type, summary, effects, hrs, actor = 'System') => ({ id: 'ev' + Math.floor(r() * 1e9), at: Date.now() - hrs * 3600000, type, actor, portal: 'system', summary, effects });
    const events = [
        ev('StudentAttendanceSubmitted', '10A: 11/12 present · 1 absent', ['1 parent absent alert(s) sent', 'Monthly % and board eligibility recalculated', 'Mid-day meal headcount: 11'], 1.5, 'Ravi Shetty'),
        ev('FeeReceiptIssued', `RCT/${AY}/00${rcN} · ${students[37].name} · ₹27,500 via UPI`, ['Dues updated', 'Receipt sent to the parent'], 2, 'Parent app'),
        ev('StaffLeaveRequested', 'Arun Kumar: CL (2 day(s))', ['Sent to the principal for approval'], 5, 'Arun Kumar'),
        ev('BoardPackChanged', 'CBSE v2026.2 attached', ['Grading scales, exam structure and report templates loaded'], 48, 'Platform team'),
    ];
    const audit = events.map(e => ({ id: 'au' + e.id, at: e.at, actor: e.actor, portal: e.portal, action: e.type, detail: e.summary, device: 'Android 14 · app 3.2.1' }));
    S = SPrev;
    const S0 = {
        v: 1, classes, theme: 'light', session: null, school: schoolOf(t), seq: { receipt: rcN, adm: 120 },
        staff: staffArr, students, att, staffAtt, demands, receipts, exams, marks, homework, circulars, notifications, leaves, studentLeaves, regs, enquiries, books, loans, routes,
        subs: [], payroll: {}, events, audit, modules, roles,
        masking: { 'Aadhaar number': ['principal', 'office'], 'Salary': ['principal', 'hr', 'accountant'], 'Medical notes': ['principal', 'classteacher'], 'Caste category': ['principal', 'office'] },
        fences: [
            { id: 'gf1', name: 'Main campus', lat: 12.9719, lng: 77.6412, radius: 150, active: true, assigned: 'All staff' },
            { id: 'gf2', name: 'Sports ground', lat: 12.9734, lng: 77.6441, radius: 80, active: true, assigned: 'PE staff, coaches' },
        ],
        policy: {
            attendance: { start: '07:45', late: '08:15', halfDay: '10:30', end: '15:30', cutoff: '09:30', accuracy: 50, outside: 'approve', selfie: true, wifi: false, beacon: false, qr: false, deviceBinding: true },
            fee: { lateFeePerDay: 10, lateFeeCap: 500 }, homeworkCap: 90,
        },
        workflows: [
            { id: 'wf1', name: 'Staff leave', levels: ['HOD', 'Principal'], sla: 24, note: 'More than 2 days always reaches the Principal' },
            { id: 'wf2', name: 'Attendance regularisation', levels: ['HOD', 'HR Manager'], sla: 24, note: 'Original punch is kept in the audit trail' },
            { id: 'wf3', name: 'Fee concession', levels: ['Accountant', 'Principal'], sla: 48, note: 'Needs document proof and validity dates' },
            { id: 'wf4', name: 'Marks unlock', levels: ['Exam Controller', 'Principal'], sla: 12, note: 'Reason is mandatory' },
            { id: 'wf5', name: 'Student leave', levels: ['Class Teacher'], sla: 12, note: 'Longer than 3 days escalates to Coordinator' },
            { id: 'wf6', name: 'Transfer certificate', levels: ['Accounts', 'Library', 'Transport', 'Principal'], sla: 72, note: 'Dues clearance from every module' },
        ],
        ptm: { date: nextWorkingDay(today, 10), slots: ['09:00', '09:10', '09:20', '09:30', '09:40', '09:50', '10:00', '10:10', '10:20', '10:30', '10:40', '10:50'], bookings: { 'stf_priya|09:20': students[3].id, 'stf_priya|09:50': students[7].id } },
    };
    // previous month's payroll, locked
    const prev = monthKey(addDays(today.slice(0, 8) + '01', -1));
    const prevSlips = {};
    const Stmp = S;
    S = S0;
    staffArr.forEach(st => prevSlips[st.id] = computeSlip(st, prev));
    S = Stmp;
    S0.payroll[prev] = { status: 'locked', slips: prevSlips, at: Date.now() - 20 * 86400000, by: 'Geeta Bhat', lockedAt: Date.now() - 19 * 86400000 };
    return S0;
}
