import { S, AY, uid, emit, notify, commit, todayISO, addDays, classOfSection, SECTIONS, studentsOf, onSchoolLoad, rupee, actorName, feeHooks, must, approvals } from './store.js';
const DEFAULT_INSTALMENTS = [
    { id: 'q1', name: 'Q1', due: '2026-04-10' }, { id: 'q2', name: 'Q2', due: '2026-07-10' },
    { id: 'q3', name: 'Q3', due: '2026-10-10' }, { id: 'q4', name: 'Q4', due: '2027-01-10' },
];
export const FREQ_LABEL = { instalment: 'Every instalment', annual: 'Once a year', 'one-time': 'Once, at joining' };
export const APPLIES_LABEL = { all: 'All students', new: 'New admissions only', transport: 'Bus users only' };
export const JOIN_LABEL = {
    remaining: 'Charge only the instalments still to come',
    'half-current': 'Charge half of the running instalment, plus those to come',
    'full-current': 'Charge the running instalment in full, plus those to come',
};
/** The structure a school starts with: today's behaviour, written down so it can be edited. */
function defaults(st) {
    const raised = DEFAULT_INSTALMENTS.filter(i => st.demands.some(d => d.q === i.name)).map(i => i.id);
    return {
        heads: [
            { id: 'fh_tuition', name: 'Tuition fee', freq: 'instalment', appliesTo: 'all', basis: 'tuition', lateFee: true, active: true, system: true },
            { id: 'fh_transport', name: 'Transport fee', freq: 'instalment', appliesTo: 'transport', basis: 'flat', flat: 4500, active: true },
            { id: 'fh_activity', name: 'Annual activity fee', freq: 'annual', appliesTo: 'all', basis: 'flat', flat: 6000, billIn: 'q1', active: true },
            { id: 'fh_admission', name: 'Admission fee', freq: 'one-time', appliesTo: 'new', basis: 'flat', flat: 15000, active: true },
            { id: 'fh_caution', name: 'Caution deposit', freq: 'one-time', appliesTo: 'new', basis: 'flat', flat: 5000, refundable: true, active: false },
        ],
        instalments: DEFAULT_INSTALMENTS.map(i => ({ ...i })),
        joinRule: 'half-current',
        rules: [
            { id: 'cr_sibling', name: 'Sibling', pct: 10, heads: ['fh_tuition'], proof: 'Another child enrolled in the school', active: true },
            { id: 'cr_staff', name: 'Staff ward', pct: 50, heads: ['fh_tuition'], proof: 'Parent is on the school staff', active: true },
            { id: 'cr_rte', name: 'RTE 25% quota', pct: 100, heads: ['fh_tuition', 'fh_activity', 'fh_admission'], proof: 'RTE allotment order', active: true },
            { id: 'cr_merit', name: 'Merit scholarship', pct: 25, heads: ['fh_tuition'], proof: 'Previous year result', active: true },
        ],
        concessions: [], raised,
    };
}
onSchoolLoad(st => { st.fees ||= defaults(st); });
const FS = () => must(S.fees);
const headById = (id) => FS().heads.find(h => h.id === id);
const sortedInst = () => FS().instalments.slice().sort((a, b) => a.due.localeCompare(b.due));
/** Amount of one charge of a head for a class (per instalment, per year, or once — by its frequency). */
export function headAmount(h, classId) {
    if (h.basis === 'tuition')
        return S.classes.find(c => c.id === classId)?.tuition ?? 0;
    if (h.basis === 'class')
        return h.byClass?.[classId ?? ''] ?? 0;
    return h.flat ?? 0;
}
const applies = (h, s, isNew) => h.active && (h.appliesTo === 'all' || (h.appliesTo === 'new' && isNew) || (h.appliesTo === 'transport' && !!s.route));
/** Approved concessions for a student that cover a head and are valid on a due date. */
const activeConcessions = (sid, headId, due) => {
    const f = S.fees;
    if (!f)
        return [];
    return f.concessions.filter(c => c.sid === sid && c.status === 'approved' && (!due || ((!c.from || due >= c.from) && (!c.to || due <= c.to))))
        .map(c => f.rules.find(x => x.id === c.ruleId)).filter((r) => !!r && r.heads.includes(headId));
};
/** Percentage off a head for a student, from approved percentage concessions (capped at 100). */
export function concessionPct(sid, headId, due) {
    return Math.min(100, activeConcessions(sid, headId, due).reduce((a, r) => a + (r.amount ? 0 : r.pct), 0));
}
/** Rupees off one charge: percentage concessions plus fixed-amount ones, never more than the charge. */
export function concessionOff(sid, headId, gross, due) {
    const fixed = activeConcessions(sid, headId, due).reduce((a, r) => a + (r.amount ?? 0), 0);
    return Math.min(gross, Math.round(gross * concessionPct(sid, headId, due) / 100) + fixed);
}
const matches = (d, h) => d.headId === h.id || (!d.headId && d.head === h.name);
function charge(s, h, q, gross, due, note = '') {
    const concession = concessionOff(s.id, h.id, gross, due);
    return { id: uid('dm'), sid: s.id, headId: h.id, head: h.name, title: `${h.name}${q === 'One-time' || q === 'Annual' ? '' : ` — ${q}`}${note}`, q, gross, concession: concession || undefined, amount: gross - concession, due, status: 'due' };
}
/**
 * Raises a student's fees for the rest of the year. New admissions also pay one-time heads, and the
 * running instalment per the joining rule; students brought in by import pay only what is still to come.
 */
export function raiseFeesFor(s, opts) {
    const f = S.fees;
    if (!f)
        return { demands: [], summary: 'No fee structure' };
    const today = todayISO();
    const insts = sortedInst();
    const future = insts.filter(i => i.due >= today);
    const running = [...insts].reverse().find(i => i.due < today);
    const soon = addDays(today, 7);
    const classId = classOfSection(s.sec)?.id;
    const out = [];
    for (const h of f.heads) {
        if (!applies(h, s, opts.isNew))
            continue;
        const amt = headAmount(h, classId);
        if (amt <= 0)
            continue;
        if (h.freq === 'one-time') {
            if (opts.isNew)
                out.push(charge(s, h, 'One-time', amt, soon));
            continue;
        }
        if (h.freq === 'annual') {
            if (S.demands.some(d => d.sid === s.id && matches(d, h) && (d.ay ?? AY) === AY))
                continue;
            const bill = insts.find(i => i.id === h.billIn) ?? insts[0];
            if (bill && bill.due >= today)
                out.push(charge(s, h, 'Annual', amt, bill.due));
            else if (opts.isNew)
                out.push(charge(s, h, 'Annual', amt, soon));
            continue;
        }
        if (opts.isNew && running && f.joinRule !== 'remaining') {
            const half = f.joinRule === 'half-current';
            out.push(charge(s, h, running.name, half ? Math.round(amt / 2) : amt, soon, half ? ' (half, joined mid-term)' : ''));
        }
        future.forEach(i => out.push(charge(s, h, i.name, amt, i.due)));
    }
    S.demands.push(...out);
    const now = out.filter(d => d.due <= soon).reduce((a, d) => a + d.amount, 0);
    const later = out.reduce((a, d) => a + d.amount, 0) - now;
    return { demands: out, summary: out.length ? `Fees raised: ${rupee(now)} due within a week${later ? `, ${rupee(later)} in later instalments` : ''}` : 'No fees raised (nothing applies for the rest of the year)' };
}
feeHooks.forNew = s => raiseFeesFor(s, { isNew: true }).summary;
feeHooks.lateFeeApplies = d => {
    const h = S.fees?.heads.find(x => matches(d, x));
    return h ? !!h.lateFee : d.head === 'Tuition fee';
};
/** What a student in a class would pay over a full year (for the preview and the enrolment form). */
export function yearPlan(classId, opts) {
    const f = S.fees;
    if (!f)
        return [];
    const s = { route: opts.transport ? 'R' : null };
    const insts = sortedInst();
    const rows = insts.map(i => ({ inst: `${i.name} · due ${i.due}`, id: i.id, lines: [], total: 0 }));
    const atJoin = { inst: 'At joining', id: '_join', lines: [], total: 0 };
    for (const h of f.heads) {
        if (!applies(h, s, opts.isNew))
            continue;
        const amt = headAmount(h, classId);
        if (amt <= 0)
            continue;
        if (h.freq === 'one-time')
            atJoin.lines.push({ head: h.name, amount: amt });
        else if (h.freq === 'annual')
            (rows.find(r => r.id === (h.billIn ?? insts[0]?.id)) ?? rows[0])?.lines.push({ head: h.name, amount: amt });
        else
            rows.forEach(r => r.lines.push({ head: h.name, amount: amt }));
    }
    return [atJoin, ...rows].filter(r => r.lines.length).map(r => ({ inst: r.inst, lines: r.lines, total: r.lines.reduce((a, l) => a + l.amount, 0) }));
}
/**
 * A fee quote for a hypothetical admission: what a new student in `classId` joining on
 * `joinDate` would pay for the rest of the year, with mid-year pro-rata (the join rule)
 * and an optional concession applied. Pure — it never touches saved data.
 */
export function feeQuote(classId, opts) {
    const f = S.fees;
    if (!f || !classId)
        return { rows: [], gross: 0, saved: 0, total: 0 };
    const s = { route: opts.transport ? 'R' : null };
    const insts = sortedInst();
    const join = opts.joinDate || todayISO();
    const future = insts.filter(i => i.due >= join);
    const running = [...insts].reverse().find(i => i.due < join);
    const rule = opts.concessionId ? f.rules.find(r => r.id === opts.concessionId && r.active) : undefined;
    const off = (h, amt) => rule && rule.heads.includes(h.id) ? Math.min(amt, rule.amount ? rule.amount : Math.round(amt * rule.pct / 100)) : 0;
    const bucket = new Map();
    const add = (key, label, due, h, gross) => {
        let b = bucket.get(key);
        if (!b) {
            b = { label, due, lines: [] };
            bucket.set(key, b);
        }
        const o = off(h, gross);
        b.lines.push({ head: h.name, gross, off: o, net: gross - o });
    };
    for (const h of f.heads) {
        if (!applies(h, s, true))
            continue;
        const amt = headAmount(h, classId);
        if (amt <= 0)
            continue;
        if (h.freq === 'one-time') {
            add('_join', 'At joining', undefined, h, amt);
            continue;
        }
        if (h.freq === 'annual') {
            const bill = insts.find(i => i.id === h.billIn) ?? insts[0];
            if (bill && bill.due >= join)
                add(bill.id, bill.name, bill.due, h, amt);
            else
                add('_join', 'At joining', undefined, h, amt);
            continue;
        }
        if (running && f.joinRule !== 'remaining') {
            const half = f.joinRule === 'half-current';
            add(running.id, `${running.name}${half ? ' (half, mid-term)' : ''}`, running.due, h, half ? Math.round(amt / 2) : amt);
        }
        future.forEach(i => add(i.id, i.name, i.due, h, amt));
    }
    const rows = [...bucket.values()].map(b => ({ label: b.label, due: b.due, lines: b.lines, total: b.lines.reduce((a, l) => a + l.net, 0) }))
        .sort((a, b) => (a.due ? 1 : 0) - (b.due ? 1 : 0) || (a.due ?? '').localeCompare(b.due ?? ''));
    const gross = rows.reduce((a, r) => a + r.lines.reduce((x, l) => x + l.gross, 0), 0);
    const total = rows.reduce((a, r) => a + r.total, 0);
    return { rows, gross, saved: gross - total, total, concession: rule?.name };
}
/** A student's actual fees grouped by instalment, in order, with what is paid. */
export function studentPlan(sid) {
    const order = ['One-time', 'Annual', ...sortedInst().map(i => i.name)];
    const groups = new Map();
    S.demands.filter(d => d.sid === sid).forEach(d => { const k = d.q || 'Other'; groups.set(k, [...(groups.get(k) ?? []), d]); });
    return [...groups.entries()].sort(([a], [b]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b))
        .map(([q, lines]) => ({ q, lines: lines.sort((a, b) => a.due.localeCompare(b.due)), total: lines.reduce((a, d) => a + d.amount, 0), paid: lines.filter(d => d.status === 'paid').reduce((a, d) => a + d.amount, 0) }));
}
/** Re-prices a student's unpaid demands after a concession changes. Paid demands are never touched. */
function reprice(sid) {
    let saved = 0;
    S.demands.filter(d => d.sid === sid && d.status !== 'paid').forEach(d => {
        const h = S.fees?.heads.find(x => matches(d, x));
        if (!h)
            return;
        d.gross ??= d.amount;
        d.headId ??= h.id;
        const c = concessionOff(sid, h.id, d.gross, d.due);
        saved += c - (d.concession ?? 0);
        d.concession = c || undefined;
        d.amount = d.gross - c;
    });
    return saved;
}
/** First class whose full-year fee (new admission, with transport) would exceed its approved cap, as a message. */
export function capProblem() {
    const caps = S.fees?.caps;
    if (!caps)
        return null;
    for (const [classId, cap] of Object.entries(caps)) {
        const total = yearPlan(classId, { isNew: true, transport: true }).reduce((a, r) => a + r.total, 0);
        if (total > cap.annual)
            return `${S.classes.find(c => c.id === classId)?.name ?? classId} would be charged ${rupee(total)} a year, above the approved ${rupee(cap.annual)} (${cap.order}).`;
    }
    return null;
}
feeHooks.capCheck = capProblem;
const money = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 10_000_000;
const F_HEAD = {
    saveFeeHead(input) {
        const snap = structuredClone(FS().heads);
        const r = saveHead(input);
        if (!r.error) {
            const cap = capProblem();
            if (cap) {
                FS().heads = snap;
                return { error: `Not saved: ${cap}` };
            }
            commit();
        }
        return r;
    },
    setFeeHeadActive(id, active) {
        const h = headById(id);
        if (!h)
            return { error: 'Fee head not found.' };
        if (h.system && !active)
            return { error: 'Tuition can’t be switched off. Set a class’s tuition to ₹0 instead.' };
        const was = h.active;
        h.active = active;
        const cap = capProblem();
        if (cap) {
            h.active = was;
            return { error: `Not switched on: ${cap}` };
        }
        const ev = emit('FeeHeadSaved', `${h.name} · ${active ? 'switched on' : 'switched off'}`, [active ? 'Charged on fees raised from now on' : 'No longer charged on new fees; existing fees are unchanged']);
        commit();
        return { ev };
    },
    /** Records the fee committee / state approved annual ceiling for a class (0 removes it). */
    setFeeCap(classId, annual, order, date) {
        const f = FS();
        const c = S.classes.find(x => x.id === classId);
        if (!c)
            return { error: 'Choose a class.' };
        if (!annual) {
            if (f.caps)
                delete f.caps[classId];
            const ev = emit('FeeCapRemoved', c.name, ['No ceiling checked for this class']);
            commit();
            return { ev };
        }
        if (!money(annual) || annual < 1000)
            return { error: 'Enter the approved annual amount.' };
        if (!order?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date || ''))
            return { error: 'Give the approval order number and date.' };
        const total = yearPlan(classId, { isNew: true, transport: true }).reduce((a, r) => a + r.total, 0);
        if (total > annual)
            return { error: `${c.name} is already charged ${rupee(total)} a year (new admission with transport). Lower the fees first, or check the approved amount.` };
        (f.caps ||= {})[classId] = { annual: Math.round(annual), order: order.trim().slice(0, 80), date };
        const ev = emit('FeeCapSet', `${c.name} · ${rupee(annual)} a year · ${order.trim()}`, ['Fee changes that would exceed it are refused', `Current full-year charge: ${rupee(total)}`]);
        commit();
        return { ev };
    },
    setRteRate(rate) {
        if (!money(rate))
            return { error: 'Enter the state rate per child.' };
        FS().rteRate = Math.round(rate);
        const ev = emit('RteRateSet', `${rupee(rate)} per child per year`, ['Used for RTE reimbursement claims']);
        commit();
        return { ev };
    },
};
/** Body of saveFeeHead (kept apart so a cap breach can be rolled back). */
function saveHead(input) {
    const f = FS();
    const name = (input.name || '').trim();
    if (!name || name.length > 60)
        return { error: 'Give the fee head a name (up to 60 characters).' };
    const existing = input.id ? f.heads.find(h => h.id === input.id) : undefined;
    if (input.id && !existing)
        return { error: 'Fee head not found.' };
    if (f.heads.some(h => h.id !== input.id && h.name.toLowerCase() === name.toLowerCase()))
        return { error: `There is already a fee head called “${name}”.` };
    if (existing?.system) { // tuition: amounts live on the classes; only the name and late-fee flag change here
        existing.name = name;
        existing.lateFee = !!input.lateFee;
        if (input.account)
            existing.account = input.account;
    }
    else {
        const freq = input.freq ?? existing?.freq ?? 'instalment';
        const appliesTo = input.appliesTo ?? existing?.appliesTo ?? 'all';
        const basis = input.basis === 'class' ? 'class' : 'flat';
        if (!(freq in FREQ_LABEL) || !(appliesTo in APPLIES_LABEL))
            return { error: 'Choose how often and who pays.' };
        if (basis === 'flat' && !money(input.flat))
            return { error: 'Enter an amount of ₹0 or more.' };
        const byClass = {};
        if (basis === 'class')
            for (const c of S.classes) {
                const v = input.byClass?.[c.id] ?? 0;
                if (!money(v))
                    return { error: `Amount for ${c.name} must be ₹0 or more.` };
                byClass[c.id] = v;
            }
        if (freq === 'annual' && input.billIn && !f.instalments.some(i => i.id === input.billIn))
            return { error: 'Choose the instalment to bill it with.' };
        const h = { id: existing?.id ?? uid('fh'), name, freq, appliesTo, basis, flat: basis === 'flat' ? input.flat : undefined, byClass: basis === 'class' ? byClass : undefined,
            billIn: freq === 'annual' ? input.billIn || f.instalments[0]?.id : undefined, refundable: !!input.refundable, lateFee: !!input.lateFee, active: input.active ?? existing?.active ?? true,
            account: input.account || undefined, gst: input.gst && input.gst > 0 ? Math.min(28, input.gst) : undefined };
        if (existing)
            Object.assign(existing, h);
        else
            f.heads.push(h);
    }
    const ev = emit('FeeHeadSaved', `${name} · ${existing ? 'updated' : 'added'}`, ['Applies to fees raised from now on', 'Fees already raised are unchanged', 'Preview shows the new year totals']);
    return { ev };
}
const F_REST = {
    saveInstalments(list, joinRule, late) {
        const f = FS();
        if (late && !(money(late.perDay) && money(late.cap) && late.perDay <= 1000 && late.cap <= 100000))
            return { error: 'Late fee: up to ₹1,000 a day and a cap up to ₹1,00,000.' };
        if (!Array.isArray(list) || list.length < 1 || list.length > 12)
            return { error: 'Have between 1 and 12 instalments.' };
        if (!(joinRule in JOIN_LABEL))
            return { error: 'Choose how mid-year joiners are charged.' };
        const names = new Set();
        const out = [];
        for (const [i, x] of list.entries()) {
            const name = (x.name || '').trim();
            if (!name || name.length > 30)
                return { error: `Instalment ${i + 1} needs a short name.` };
            if (names.has(name.toLowerCase()) || ['one-time', 'annual'].includes(name.toLowerCase()))
                return { error: `“${name}” is used twice or is reserved.` };
            if (!/^\d{4}-\d{2}-\d{2}$/.test(x.due || ''))
                return { error: `Give ${name} a due date.` };
            const prev = x.id ? f.instalments.find(p => p.id === x.id) : undefined;
            if (prev && f.raised.includes(prev.id) && prev.name !== name)
                return { error: `${prev.name} has already been raised, so its name can’t change (receipts refer to it). Its due date can.` };
            names.add(name.toLowerCase());
            out.push({ id: prev?.id ?? uid('in'), name, due: x.due });
        }
        const dropped = f.instalments.filter(p => !out.some(o => o.id === p.id));
        const blocked = dropped.find(p => f.raised.includes(p.id));
        if (blocked)
            return { error: `${blocked.name} has already been raised and can’t be removed.` };
        f.instalments = out.sort((a, b) => a.due.localeCompare(b.due));
        f.joinRule = joinRule;
        if (late)
            S.policy.fee = { lateFeePerDay: Math.round(late.perDay), lateFeeCap: Math.round(late.cap) };
        f.heads.forEach(h => { if (h.billIn && !f.instalments.some(i => i.id === h.billIn))
            h.billIn = f.instalments[0].id; });
        const ev = emit('FeeScheduleSaved', `${out.length} instalment(s) · ${out.map(i => i.name).join(', ')}`, [JOIN_LABEL[joinRule], `Late fee ${rupee(S.policy.fee.lateFeePerDay)} a day, up to ${rupee(S.policy.fee.lateFeeCap)} per instalment`, 'Applies to fees raised from now on']);
        commit();
        return { ev };
    },
    /** Raises one instalment for every current student. Safe to repeat: nobody is charged twice. */
    raiseInstalment(id) {
        const f = FS();
        const inst = f.instalments.find(i => i.id === id);
        if (!inst)
            return { error: 'Instalment not found.' };
        let count = 0, amount = 0;
        S.students.filter(s => !s.left).forEach(s => {
            const classId = classOfSection(s.sec)?.id;
            for (const h of f.heads) {
                if (!applies(h, s, false))
                    continue;
                const billed = h.freq === 'instalment' || (h.freq === 'annual' && (h.billIn ?? f.instalments[0]?.id) === inst.id);
                if (!billed)
                    continue;
                const q = h.freq === 'annual' ? 'Annual' : inst.name;
                if (S.demands.some(d => d.sid === s.id && matches(d, h) && (h.freq === 'annual' || d.q === inst.name)))
                    continue;
                const amt = headAmount(h, classId);
                if (amt <= 0)
                    continue;
                const d = charge(s, h, q, amt, inst.due);
                S.demands.push(d);
                count++;
                amount += d.amount;
            }
        });
        if (!f.raised.includes(id))
            f.raised.push(id);
        const ev = emit('InstalmentRaised', `${inst.name} · ${count} fee line(s) · ${rupee(amount)}`, [count ? 'Parents see the new dues in the app' : 'Everyone already had this instalment', `Due ${inst.due}; late fees start after that`, 'Concessions already approved are applied']);
        commit();
        return { ev, count, amount };
    },
    saveConcessionRule(input) {
        const f = FS();
        const name = (input.name || '').trim();
        if (!name || name.length > 50)
            return { error: 'Give the concession a name.' };
        const amount = input.amount && input.amount > 0 ? Math.round(input.amount) : undefined;
        if (amount !== undefined ? amount > 10_000_000 : !(input.pct > 0 && input.pct <= 100))
            return { error: 'Give a percentage between 1 and 100, or a fixed amount.' };
        const heads = (input.heads || []).filter(id => f.heads.some(h => h.id === id));
        if (!heads.length)
            return { error: 'Pick at least one fee head it applies to.' };
        if (f.rules.some(r => r.id !== input.id && r.name.toLowerCase() === name.toLowerCase()))
            return { error: `There is already a concession called “${name}”.` };
        const existing = input.id ? f.rules.find(r => r.id === input.id) : undefined;
        const r = { id: existing?.id ?? uid('cr'), name, pct: amount ? 0 : Math.round(input.pct), amount, heads, proof: (input.proof || '').trim().slice(0, 120), active: input.active ?? true };
        if (existing)
            Object.assign(existing, r);
        else
            f.rules.push(r);
        // students already holding it get the new terms on unpaid fees
        const affected = new Set(f.concessions.filter(c => c.ruleId === r.id && c.status === 'approved').map(c => c.sid));
        affected.forEach(reprice);
        const ev = emit('ConcessionRuleSaved', `${name} · ${r.amount ? `${rupee(r.amount)}` : `${r.pct}%`} off ${heads.map(id => headById(id)?.name).join(', ')}`, [affected.size ? `${affected.size} student(s)’ unpaid fees re-priced` : 'Available to grant from School → Fees']);
        commit();
        return { ev };
    },
    requestConcession(sid, ruleId, note, from, to) {
        const f = FS();
        const s = S.students.find(x => x.id === sid);
        if (!s)
            return { error: 'Student not found.' };
        if (from && to && to < from)
            return { error: '“Valid until” is before “Valid from”.' };
        const r = f.rules.find(x => x.id === ruleId && x.active);
        if (!r)
            return { error: 'Choose a concession.' };
        if (f.concessions.some(c => c.sid === sid && c.ruleId === ruleId && (c.status === 'requested' || c.status === 'approved')))
            return { error: `${s.name} already has a ${r.name} concession or request.` };
        const c = { id: uid('cn'), sid, ruleId, note: (note || '').trim().slice(0, 200), status: 'requested', requestedBy: actorName(), at: Date.now(), from: from || undefined, to: to || undefined };
        f.concessions.unshift(c);
        approvals.start('concession', c.id, `${r.name} ${r.amount ? rupee(r.amount) : `${r.pct}%`} for ${s.name} (${s.sec})${c.note ? ` — ${c.note}` : ''}`, { sec: s.sec });
        const ev = emit('ConcessionRequested', `${r.name} ${r.pct}% · ${s.name}`, ['Sent to its approval chain', `Proof needed: ${r.proof || '—'}`]);
        commit();
        return { ev };
    },
    decideConcession(id, ok, reason = '') {
        const f = FS();
        const c = f.concessions.find(x => x.id === id);
        if (!c || c.status !== 'requested')
            return { error: 'This request is no longer pending.' };
        if (approvals.blocks(id))
            return { error: 'This concession goes through its approval chain. Decide it in Approvals.' };
        if (c.requestedBy === actorName())
            return { error: 'Someone other than the requester must approve a concession.' };
        const s = must(S.students.find(x => x.id === c.sid));
        const r = must(f.rules.find(x => x.id === c.ruleId));
        c.status = ok ? 'approved' : 'rejected';
        c.decidedBy = actorName();
        c.decidedAt = Date.now();
        c.reason = reason.trim().slice(0, 200) || undefined;
        if (ok)
            c.saved = reprice(c.sid);
        notify(s.parentId, ok ? 'Concession approved' : 'Concession not approved', ok ? `${r.name} (${r.pct}%) for ${s.name}. Unpaid fees reduced by ${rupee(c.saved ?? 0)}.` : `${r.name} for ${s.name}${c.reason ? ` — ${c.reason}` : ''}`, 'rupee', 'parent/fees');
        const ev = emit(ok ? 'ConcessionApproved' : 'ConcessionRejected', `${r.name} ${r.pct}% · ${s.name}`, ok ? [`Unpaid fees reduced by ${rupee(c.saved ?? 0)}`, 'Future instalments are raised with the concession', 'Paid receipts are unchanged', 'Parent notified'] : ['Parent notified']);
        commit();
        return { ev };
    },
    /** Move a student to another programme/class mid-year and re-price their unpaid tuition to the new class, reporting the fee difference. */
    changeProgramme(sid, newSec, reason) {
        const s = S.students.find(x => x.id === sid && !x.left);
        if (!s)
            return { error: 'Student not found.' };
        if (!SECTIONS.includes(newSec))
            return { error: 'Choose a class and section to move to.' };
        if (s.sec === newSec)
            return { error: 'The student is already in that class and section.' };
        const oldSec = s.sec;
        const oldCls = classOfSection(oldSec);
        const newCls = classOfSection(newSec);
        if (!newCls)
            return { error: 'That class is not set up.' };
        const tuition = FS().heads.find(h => h.id === 'fh_tuition' || h.name === 'Tuition fee');
        const newAmt = tuition ? headAmount(tuition, newCls.id) : 0;
        const before = S.demands.filter(d => d.sid === sid && d.status !== 'paid').reduce((a, d) => a + d.amount, 0);
        s.sec = newSec;
        s.roll = studentsOf(newSec).filter(x => x.id !== sid).reduce((m, x) => Math.max(m, x.roll), 0) + 1;
        S.demands.filter(d => d.sid === sid && d.status !== 'paid' && (d.headId === 'fh_tuition' || d.head === 'Tuition fee')).forEach(d => { d.gross = newAmt; });
        reprice(sid);
        const after = S.demands.filter(d => d.sid === sid && d.status !== 'paid').reduce((a, d) => a + d.amount, 0);
        const diff = after - before;
        const diffText = diff ? `${diff > 0 ? '+' : '−'}${rupee(Math.abs(diff))}` : '';
        notify(s.parentId, 'Programme changed', `${s.name} moved to ${newCls.name}.${diff ? ` Unpaid fees ${diff > 0 ? 'increase' : 'decrease'} by ${rupee(Math.abs(diff))}.` : ' No change to unpaid fees.'}`, 'rupee', 'parent/fees');
        const ev = emit('ProgrammeChanged', `${s.name}: ${oldCls?.name ?? oldSec} → ${newCls.name}`, [reason?.trim() ? `Reason: ${reason.trim()}` : 'Mid-year programme change', diff ? `Fee difference on unpaid instalments: ${diffText}` : 'No fee difference', `New roll no. ${s.roll} in ${newCls.name}`, 'Parent notified']);
        commit();
        return { ev, diff };
    },
    revokeConcession(id) {
        const f = FS();
        const c = f.concessions.find(x => x.id === id);
        if (!c || c.status !== 'approved')
            return { error: 'Only an approved concession can be withdrawn.' };
        c.status = 'revoked';
        c.decidedBy = actorName();
        c.decidedAt = Date.now();
        const back = -reprice(c.sid);
        const s = must(S.students.find(x => x.id === c.sid));
        const r = f.rules.find(x => x.id === c.ruleId);
        notify(s.parentId, 'Concession withdrawn', `${r?.name ?? 'Concession'} for ${s.name}. Unpaid fees increase by ${rupee(back)}.`, 'rupee', 'parent/fees');
        const ev = emit('ConcessionRevoked', `${r?.name ?? ''} · ${s.name}`, [`Unpaid fees restored (+${rupee(back)})`, 'Paid receipts are unchanged', 'Parent notified']);
        commit();
        return { ev };
    },
};
export const F = { ...F_HEAD, ...F_REST };
approvals.finals.concession = F.decideConcession;
approvals.cancels.concession = ref => { const c = FS().concessions.find(x => x.id === ref); if (!c || c.status !== 'requested')
    return 'Only a pending request can be withdrawn.'; c.status = 'rejected'; c.reason = 'Withdrawn'; return null; };
export const ruleName = (id) => S.fees?.rules.find(r => r.id === id)?.name ?? '—';
