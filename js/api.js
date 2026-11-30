import { A, replaceState } from './store.js';
import { B } from './ops.js';
import { F } from './fees.js';
import { T } from './attn.js';
import { FN } from './finance.js';
import { W } from './workflow.js';
import { C } from './comms.js';
import { Y } from './academic.js';
import { AD } from './admissions.js';
import { BP } from './packs.js';
import { PR } from './promotion.js';
import { EX } from './exams.js';
import { PY } from './payroll.js';
import { LP } from './lessons.js';
import { TR } from './transport.js';
import { LB } from './library.js';
import { toast, esc } from './ui.js';
export const server = { on: false, user: null, providers: {} };
class ApiError extends Error {
    status;
    constructor(msg, status) {
        super(msg);
        this.status = status;
    }
}
export async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
    const r = await fetch(path, { method, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-vidya': '1' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok)
        throw new ApiError(data.error || `Request failed (${r.status})`, r.status);
    return data;
}
export const errMsg = (e) => e instanceof Error ? e.message : String(e);
/** True when the page was served by the Vidya ERP server (not static hosting). */
export async function detectServer() {
    try {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 2500);
        const r = await fetch('/api/health', { signal: ctl.signal, cache: 'no-store' });
        clearTimeout(t);
        if (!r.ok)
            return false;
        const d = await r.json();
        server.on = d.mode === 'server';
        server.providers = d.providers || {};
        return server.on;
    }
    catch {
        return false;
    }
}
export async function fetchMe() {
    try {
        server.user = (await api('/api/auth/me')).user;
    }
    catch {
        server.user = null;
    }
    return server.user;
}
/** Signs in. Resolves 'mfa' when the account still needs its authenticator code. */
export async function login(loginId, password) {
    const r = await api('/api/auth/login', { login: loginId, password });
    return r.mfa ? 'mfa' : (server.user = r.user);
}
export const requestOtp = (loginId) => api('/api/auth/otp/request', { login: loginId });
export async function verifyOtp(loginId, code) {
    const r = await api('/api/auth/otp/verify', { login: loginId, code });
    return r.mfa ? 'mfa' : (server.user = r.user);
}
export const mfaVerify = async (code) => (server.user = (await api('/api/auth/mfa/verify', { code })).user);
export const mfaSetup = () => api('/api/auth/mfa/setup', {});
export const mfaEnable = (code) => api('/api/auth/mfa/enable', { code });
export const mfaDisable = (code) => api('/api/auth/mfa/disable', { code });
export async function logout() { try {
    await api('/api/auth/logout', {});
}
finally {
    server.user = null;
    location.hash = '#/';
    location.reload();
} }
export const changePassword = (current, next) => api('/api/auth/password', { current, next });
/** Portal an account signs in to. */
export function portalOf(u, st) {
    if (u.kind === 'platform')
        return 'platform';
    if (u.kind === 'admin')
        return 'admin';
    if (u.kind === 'student' || u.kind === 'parent')
        return u.kind;
    const s = st?.staff.find(x => x.id === u.refId);
    return st?.roles.find(r => r.id === s?.role)?.portal === 'Teacher' ? 'teacher' : 'school';
}
// ---------- school data sync ----------
let base = null; // last copy confirmed by the server
let baseVersion = 0;
let wantVersion = 0;
let inflight = 0;
const sessionOf = () => (base ? { portal: portalOf(server.user, base), at: Date.now(), userId: server.user.refId ?? undefined } : null);
function settle() {
    if (!base || inflight > 0 || baseVersion < wantVersion)
        return;
    const copy = structuredClone(base);
    copy.session = sessionOf();
    replaceState(copy);
}
export async function loadSchool() {
    const d = await api('/api/school');
    base = d.state;
    baseVersion = d.version;
    wantVersion = Math.max(wantVersion, d.version);
    d.state.session = sessionOf();
    return d;
}
async function resync() { try {
    await loadSchool();
    settle();
}
catch (e) {
    console.warn('resync', e);
} }
/** Sends every store action to the server after running it locally. */
export function routeActionsToServer() {
    for (const group of [A, B, F, T, FN, W, C, Y, AD, BP, PR, EX, PY, LP, TR, LB])
        routeGroup(group);
}
function routeGroup(actions) {
    for (const name of Object.keys(actions)) {
        const local = actions[name];
        actions[name] = (...args) => {
            const result = local(...args);
            send(name, args);
            return result;
        };
    }
}
async function send(action, args) {
    inflight++;
    try {
        const r = await api('/api/school/action', { action, args: JSON.parse(JSON.stringify(args)) });
        wantVersion = Math.max(wantVersion, r.version);
        setTimeout(() => { if (baseVersion < r.version)
            resync(); }, 4000);
    }
    catch (e) {
        toast(`<strong>Not saved</strong><div class="tiny muted">${esc(errMsg(e))}</div>`, 'bad', 6000);
        wantVersion = baseVersion; // drop the optimistic change
    }
    finally {
        inflight--;
        settle();
    }
}
/** Live patches for this device. Reconnects automatically. */
export function openStream(onStatus) {
    const es = new EventSource('/api/school/stream', { withCredentials: true });
    es.addEventListener('hello', e => { const d = JSON.parse(e.data); if (d.version !== baseVersion)
        resync(); onStatus?.(true); });
    es.addEventListener('patch', e => {
        const d = JSON.parse(e.data);
        if (!base || d.from !== baseVersion) {
            resync();
            return;
        }
        try {
            applyPatch(base, d.patch);
            baseVersion = d.to;
            settle();
        }
        catch {
            resync();
        }
    });
    es.addEventListener('version', e => { baseVersion = JSON.parse(e.data).to; settle(); });
    es.onerror = () => onStatus?.(false);
}
function applyPatch(doc, ops) {
    for (const o of ops) {
        const keys = o.path.split('/').slice(1).map(k => k.replace(/~1/g, '/').replace(/~0/g, '~'));
        const last = keys.pop();
        let parent = doc;
        for (const k of keys)
            parent = parent[k];
        if (Array.isArray(parent)) {
            const i = last === '-' ? parent.length : Number(last);
            if (o.op === 'add')
                parent.splice(i, 0, o.value);
            else if (o.op === 'remove')
                parent.splice(i, 1);
            else if (o.op === 'replace')
                parent[i] = o.value;
            else
                throw new Error('unsupported op ' + o.op);
        }
        else {
            const obj = parent;
            if (o.op === 'add' || o.op === 'replace')
                obj[last] = o.value;
            else if (o.op === 'remove')
                delete obj[last];
            else
                throw new Error('unsupported op ' + o.op);
        }
    }
}
// ---------- platform (Vrishank Ventures) ----------
export const fetchPlatform = () => api('/api/platform');
export const onboardRemote = (input) => api('/api/platform/tenants', input);
/** Public school self-signup: creates a trial school + admin and signs the admin in. */
export const signupSchool = (input) => api('/api/auth/signup/school', input);
/** Public parent/student self-registration: verifies admission no. + registered mobile, then signs in. */
export const signupUser = (input) => api('/api/auth/signup/user', input);
export const savePlanRemote = (p) => api('/api/platform/plans', { plan: p });
export const updateTenantRemote = (id, patch) => api(`/api/platform/tenants/${encodeURIComponent(id)}`, patch, 'PATCH');
export const createOrder = (demandIds) => api('/api/school/payments/order', { demandIds });
export const confirmPayment = (orderId, paymentId, signature) => api('/api/school/payments/confirm', { orderId, paymentId, signature });
/** Opens Razorpay Checkout and resolves with its signed response. */
export function razorpayCheckout(o, prefill) {
    return new Promise((resolve, reject) => {
        const open = () => {
            const Rzp = window.Razorpay;
            const rz = new Rzp({ key: o.keyId, order_id: o.orderId, amount: o.amount, currency: 'INR', name: 'School fees', description: o.description, prefill, handler: resolve, modal: { ondismiss: () => reject(new Error('Payment cancelled.')) } });
            rz.on('payment.failed', () => reject(new Error('Payment failed.')));
            rz.open();
        };
        if (window.Razorpay)
            return open();
        const s = document.createElement('script');
        s.src = 'https://checkout.razorpay.com/v1/checkout.js';
        s.onload = open;
        s.onerror = () => reject(new Error('Could not load the payment page.'));
        document.head.appendChild(s);
    });
}
export const listAccounts = () => api('/api/school/users');
export const createAccount = (b) => api('/api/school/users', b);
export const createFaculty = (input, createLogin, email, modules, accessPortal) => api('/api/school/faculty', { input, createLogin, email, modules, accessPortal });
export const resetAccount = (id) => api(`/api/school/users/${id}/reset`, {});
export const setAccountActive = (id, active) => api(`/api/school/users/${id}`, { active }, 'PATCH');
export const verifyCode = (code) => api(`/api/verify/${encodeURIComponent(code)}`);
export const verifyIdCard = (token) => api(`/api/verify/idcard/${encodeURIComponent(token)}`);
export const serverAudit = () => api('/api/school/audit');
export const listOutbox = () => api('/api/school/outbox');
// ---------- this phone: device ID and offline punches ----------
/** A random ID for this installed app, used to bind punches to one registered phone. */
export function deviceId() {
    let id = localStorage.getItem('vidya-device');
    if (!id) {
        const b = new Uint8Array(18);
        crypto.getRandomValues(b);
        id = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
        localStorage.setItem('vidya-device', id);
    }
    return id;
}
export const deviceLabel = () => { const ua = navigator.userAgent; return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (ua.match(/;\s*([^;)]+)\sBuild/)?.[1] ?? 'Android phone') : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : 'This device'; };
const QKEY = 'vidya-punch-queue';
export const queuedPunches = () => { try {
    return JSON.parse(localStorage.getItem(QKEY) || '[]');
}
catch {
    return [];
} };
/** Keeps a punch taken without a connection, with the time taken and a counter the server checks once. */
export function queuePunch(kind, loc) {
    const counter = Number(localStorage.getItem('vidya-device-counter') || '0') + 1;
    localStorage.setItem('vidya-device-counter', String(counter));
    localStorage.setItem(QKEY, JSON.stringify([...queuedPunches(), { kind, loc: { ...loc, offline: { takenAt: Date.now(), counter } } }]));
}
/** Sends queued punches once back online (oldest first). */
export function flushPunches(run) {
    const q = queuedPunches();
    if (!q.length || !navigator.onLine)
        return 0;
    localStorage.removeItem(QKEY);
    q.forEach(p => { const r = run(p.kind, p.loc); if (!r.ok)
        toast(`<strong>Offline punch ${p.kind} not accepted</strong><div class="tiny muted">${esc(r.reason)}</div>`, 'bad', 8000); });
    return q.length;
}
/** Shrinks a photo to a small JPEG and stores it on the server; resolves with its ID. */
export async function uploadSelfie(file) {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 320 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return (await api('/api/school/selfie', { data: c.toDataURL('image/jpeg', 0.72) })).id;
}
/** Uploads a document for an enquiry (`enq:<id>`) or student (`stu:<id>`): to the server when connected, else recorded on this device. */
export async function uploadDoc(owner, kind, file, expiry) {
    if (file.size > 5 * 1024 * 1024)
        return { error: 'Files must be under 5 MB.' };
    if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.type))
        return { error: 'Upload a PDF, JPEG, PNG or WebP file.' };
    if (!server.on)
        return AD.attachDoc(owner, { kind, name: file.name, size: file.size, expiry, stored: false });
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
    try {
        await api('/api/school/docs', { owner, kind, name: file.name, data, expiry });
        return {};
    }
    catch (e) {
        return { error: errMsg(e) };
    }
}
