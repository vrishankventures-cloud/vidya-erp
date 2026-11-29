import { S, uid, emit, notify, commit, todayISO, addDays, actorName, student, rupee, dfmt, onSchoolLoad, feeHooks, fyOf, roleHolders, lateFee, AY } from './store.js';
import { onJobs } from './attn.js';
import { concessionPct } from './fees.js';
/** A trust / society chart of accounts. Codes: 1 assets, 2 liabilities, 3 funds, 4 income, 5 expenses. */
export const DEFAULT_ACCOUNTS = [
    { code: '1001', name: 'Cash in hand (fee counter)', group: 'asset', system: true },
    { code: '1020', name: 'Payment gateway clearing', group: 'asset', system: true },
    { code: '1030', name: 'Bank — current account', group: 'asset', system: true },
    { code: '1100', name: 'Advances and deposits paid', group: 'asset' },
    { code: '1200', name: 'Stores and inventory', group: 'asset', system: true },
    { code: '2100', name: 'Caution deposits held', group: 'liability', system: true },
    { code: '2200', name: 'Salaries payable', group: 'liability', system: true },
    { code: '2210', name: 'Provident fund payable', group: 'liability', system: true },
    { code: '2220', name: 'ESI payable', group: 'liability', system: true },
    { code: '2230', name: 'Professional tax payable', group: 'liability', system: true },
    { code: '2240', name: 'TDS payable', group: 'liability', system: true },
    { code: '2300', name: 'Vendors payable', group: 'liability', system: true },
    { code: '2400', name: 'GST output tax payable', group: 'liability', system: true },
    { code: '3001', name: 'General fund', group: 'fund', system: true },
    { code: '4001', name: 'Tuition fee income', group: 'income', system: true },
    { code: '4002', name: 'Admission fee income', group: 'income', system: true },
    { code: '4003', name: 'Transport fee income', group: 'income', system: true },
    { code: '4004', name: 'Activity fee income', group: 'income', system: true },
    { code: '4005', name: 'Hostel fee income', group: 'income', system: true },
    { code: '4006', name: 'Library fines', group: 'income', system: true },
    { code: '4007', name: 'Late fee income', group: 'income', system: true },
    { code: '4008', name: 'Cheque bounce charges', group: 'income', system: true },
    { code: '4050', name: 'RTE reimbursement (state)', group: 'income', system: true },
    { code: '4099', name: 'Other fee income', group: 'income', system: true },
    { code: '5001', name: 'Salaries and allowances', group: 'expense', system: true },
    { code: '5002', name: 'Employer PF and ESI contribution', group: 'expense', system: true },
    { code: '5003', name: 'Gratuity', group: 'expense', system: true },
    { code: '5100', name: 'Gateway and bank charges', group: 'expense', system: true },
    { code: '5200', name: 'Stores consumed / purchases', group: 'expense', system: true },
    { code: '5300', name: 'Repairs and maintenance', group: 'expense' },
    { code: '5400', name: 'Electricity and water', group: 'expense' },
    { code: '5500', name: 'Fee waivers written off', group: 'expense', system: true },
];
/** Income account for a fee head by its name (the fee structure can override it per head). */
function headAccount(headName, headId) {
    const h = S.fees?.heads.find(x => x.id === headId || x.name === headName);
    if (h?.account)
        return h.account;
    if (h?.refundable)
        return '2100';
    const n = headName.toLowerCase();
    return n.includes('tuition') ? '4001' : n.includes('admission') ? '4002' : n.includes('transport') ? '4003' : n.includes('activity') ? '4004'
        : n.includes('hostel') ? '4005' : n.includes('library') ? '4006' : n.includes('bounce') ? '4008' : n.includes('caution') || n.includes('deposit') ? '2100' : '4099';
}
const counterAccount = (r) => r.online ? '1020' : /cash/i.test(r.mode) ? '1001' : '1030';
const FIN = () => S.fin;
const round = (n) => Math.round(n * 100) / 100;
/** Posts a balanced voucher (or a pending payment). Returns it, or throws when the lines don't balance. */
function post(type, date, narration, lines, o = {}) {
    const clean = lines.filter(l => l.dr || l.cr).map(l => ({ ...l, dr: round(l.dr), cr: round(l.cr) }));
    const dr = round(clean.reduce((a, l) => a + l.dr, 0)), cr = round(clean.reduce((a, l) => a + l.cr, 0));
    if (Math.abs(dr - cr) > 0.01 || !dr)
        throw new Error(`Voucher doesn't balance (Dr ${dr} / Cr ${cr}).`);
    const fy = fyOf(date);
    const prefix = { receipt: 'RV', payment: 'PV', journal: 'JV', contra: 'CV' }[type];
    const key = `${prefix}/${fy}`;
    FIN().seq[key] = (FIN().seq[key] ?? 0) + 1;
    const v = { id: uid('vc'), no: `${key}/${String(FIN().seq[key]).padStart(5, '0')}`, fy, type, date, narration: narration.slice(0, 200), lines: clean, ref: o.ref, by: o.by ?? actorName(), at: Date.now(), status: o.pending ? 'pending' : 'posted', source: o.source };
    FIN().vouchers.push(v);
    return v;
}
/** Receipt voucher lines for a fee receipt: cash/bank/gateway debit, income (and GST, deposits) credits. */
function receiptLines(r, ds) {
    const party = student(r.sid).name;
    const lines = [{ acct: counterAccount(r), dr: r.amount, cr: 0, party }];
    for (const d of ds) {
        const h = S.fees?.heads.find(x => x.id === d.headId || x.name === d.head);
        const rate = h?.gst ?? 0;
        const taxable = rate ? d.amount / (1 + rate / 100) : d.amount;
        lines.push({ acct: headAccount(d.head, d.headId), dr: 0, cr: taxable, party });
        if (rate) {
            lines.push({ acct: '2400', dr: 0, cr: d.amount - taxable, party });
            r.gst = round((r.gst ?? 0) + d.amount - taxable);
        }
    }
    if (r.late)
        lines.push({ acct: '4007', dr: 0, cr: r.late, party });
    return lines;
}
function postReceipt(r, ds, by) {
    const v = post('receipt', r.date, `Fees ${r.no} · ${student(r.sid).name} · ${r.mode}`, receiptLines(r, ds), { ref: r.no, source: 'fees', by });
    r.voucherId = v.id;
}
function postPayroll(month) {
    const run = S.payroll[month];
    if (!run)
        return;
    const slips = Object.values(run.slips);
    if (!slips.length)
        return;
    const sum = (f) => round(slips.reduce((a, x) => a + f(x), 0));
    const ded = (k) => sum(x => Object.entries(x.deductions).filter(([n]) => k.test(n)).reduce((a, [, v]) => a + v, 0));
    const er = (k) => sum(x => Object.entries(x.employer ?? { PF: x.employerPf }).filter(([n]) => k.test(n)).reduce((a, [, v]) => a + v, 0));
    const erAll = sum(x => Object.values(x.employer ?? { PF: x.employerPf }).reduce((a, v) => a + v, 0));
    const date = `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()).padStart(2, '0')}`;
    const statutory = /provident|esi|professional|tds|labour welfare/i;
    const v = post('journal', date, `Payroll ${month}${run.rev && run.rev > 1 ? ` (revision ${run.rev})` : ''} · ${slips.length} staff`, [
        { acct: '5001', dr: sum(x => x.gross), cr: 0 }, { acct: '5002', dr: erAll, cr: 0 },
        { acct: '2200', dr: 0, cr: sum(x => x.net) }, { acct: '2210', dr: 0, cr: ded(/provident/i) + er(/EPS|EPF|EDLI|admin|^PF$/) }, { acct: '2220', dr: 0, cr: ded(/esi/i) + er(/^ESI$/) },
        { acct: '2230', dr: 0, cr: ded(/professional|labour welfare/i) + er(/LWF/) }, { acct: '2240', dr: 0, cr: ded(/tds/i) },
        // loans, advances and other recoveries come back to salaries payable
        { acct: '2200', dr: 0, cr: sum(x => x.ded) - ded(statutory) },
    ], { ref: `PAY-${month}`, source: 'payroll' });
    run.voucherId = v.id;
}
/** Reverses a reopened payroll's journal. */
export function reversePayroll(month, reason) {
    const run = S.payroll[month];
    const v = S.fin?.vouchers.find(x => x.id === run?.voucherId && !x.reversedBy);
    return v ? reverse(v, `payroll reopened: ${reason}`).no : undefined;
}
/** Full and final settlement: salary expense (and gratuity) against salaries payable. */
export function postFnF(name, net, gratuity) {
    if (!S.fin || net <= 0)
        return undefined;
    return post('journal', todayISO(), `Full and final settlement · ${name}`, [{ acct: '5001', dr: net - gratuity, cr: 0 }, ...(gratuity ? [{ acct: '5003', dr: gratuity, cr: 0 }] : []), { acct: '2200', dr: 0, cr: net }], { ref: `FNF-${name}`, source: 'payroll' }).no;
}
/** Goods received against an approved purchase: stores up, vendor owed. */
export function postPurchase(amount, vendor, ref) {
    if (!S.fin || amount <= 0)
        return undefined;
    return post('journal', todayISO(), `Goods received · ${vendor}`, [{ acct: '1200', dr: amount, cr: 0, party: vendor }, { acct: '2300', dr: 0, cr: amount, party: vendor }], { ref, source: 'inventory' }).no;
}
/** Money taken outside a fee demand (application fee, sale of forms): cash/bank up, income up. Returns the voucher number. */
export function postIncome(amount, mode, narration, ref, acct = '4099') {
    if (!S.fin || amount <= 0)
        return undefined;
    const cash = /online|upi|gateway/i.test(mode) ? '1020' : /cash/i.test(mode) ? '1001' : '1030';
    return post('receipt', todayISO(), narration, [{ acct: cash, dr: amount, cr: 0 }, { acct, dr: 0, cr: amount }], { ref, source: 'admissions' }).no;
}
/** Pays out a refundable deposit (caution money) from the deposits liability. */
export function postRefund(amount, mode, narration, ref) {
    if (!S.fin || amount <= 0)
        return undefined;
    const cash = /cash/i.test(mode) ? '1001' : '1030';
    return post('payment', todayISO(), narration, [{ acct: '2100', dr: amount, cr: 0 }, { acct: cash, dr: 0, cr: amount }], { ref, source: 'exit' }).no;
}
/** Reverses a posted voucher with a mirror entry; the original stays on record. */
function reverse(v, reason) {
    const r = post(v.type === 'receipt' ? 'journal' : v.type, todayISO(), `Reversal of ${v.no}: ${reason}`, v.lines.map(l => ({ ...l, dr: l.cr, cr: l.dr })), { ref: v.no, source: v.source });
    r.reverses = v.id;
    v.reversedBy = r.id;
    return r;
}
// ---------- set-up and hooks ----------
onSchoolLoad(st => {
    if (st.fin)
        return;
    st.fin = { accounts: DEFAULT_ACCOUNTS.map(a => ({ ...a })), vouchers: [], seq: {}, dayClose: {}, cancels: [], waivers: [], rteClaims: [], unmatched: [], holdOverride: {} };
    st.policy.fee.holds ??= { reportCard: false, overdueDays: 45 };
    st.policy.fee.bounceCharge ??= 500;
    backfillLedger(); // hooks run with this school as the current one
});
/** Brings older records into the ledger once (receipts and locked payrolls made before it existed). */
export function backfillLedger() {
    const f = FIN();
    let n = 0;
    if (f.seq['backfilled'])
        return 0;
    f.seq['backfilled'] = 1;
    S.receipts.filter(r => !r.voucherId && r.status !== 'cancelled' && r.status !== 'bounced').sort((a, b) => a.at - b.at).forEach(r => {
        r.fy ??= fyOf(r.date);
        if (r.online === undefined)
            r.online = !/cash|cheque|draft|pos|counter/i.test(r.mode) && !/^UPI$/.test(r.mode);
        const ds = S.demands.filter(d => r.demandIds.includes(d.id));
        if (!ds.length)
            return;
        try {
            postReceipt(r, ds, r.by);
            n++;
        }
        catch { /* skip an unbalanced legacy record */ }
    });
    Object.entries(S.payroll).filter(([, p]) => p.status === 'locked').forEach(([m]) => { postPayroll(m); n++; });
    return n;
}
feeHooks.onReceipt = (r, ds) => { if (S.fin)
    postReceipt(r, ds); };
feeHooks.onPayroll = m => { if (S.fin)
    postPayroll(m); };
feeHooks.receiptNo = date => { const fy = fyOf(date); const key = `RCT/${fy}`; const f = FIN(); f.seq[key] = (f.seq[key] ?? 0) + 1; return `${key}/${String(f.seq[key]).padStart(5, '0')}`; };
feeHooks.canCollect = online => {
    const d = S.fin?.dayClose[todayISO()];
    return !online && d && !d.reopened ? `The counter for ${dfmt(d.date)} was closed by ${d.by}. Ask the principal to reopen it, or collect tomorrow.` : null;
};
// ---------- report-card holds ----------
/** A message when the student's report card is on hold for overdue fees (null when not held). */
export function holdFor(sid) {
    const h = S.policy.fee.holds;
    if (!h?.reportCard || S.fin?.holdOverride[sid])
        return null;
    const limit = addDays(todayISO(), -h.overdueDays);
    const old = S.demands.filter(d => d.sid === sid && d.status === 'due' && d.due < limit);
    return old.length ? `On hold: fees of ${rupee(old.reduce((a, d) => a + d.amount + lateFee(d), 0))} are more than ${h.overdueDays} days overdue. Pay the dues or speak to the principal.` : null;
}
// ---------- scheduled fee reminders ----------
const STAGES = [['-7', -7], ['-1', -1], ['+3', 3], ['+15', 15], ['+30', 30]];
onJobs(() => {
    if (!S.fees)
        return [];
    const today = todayISO();
    const byParent = new Map();
    S.demands.filter(d => d.status === 'due' && d.amount > 0).forEach(d => {
        // the latest stage reached today that hasn't been sent for this line
        const stage = [...STAGES].reverse().find(([, off]) => addDays(d.due, off) <= today && (off < 0 ? today < d.due : true));
        if (!stage || d.reminders?.includes(stage[0]))
            return;
        if (stage[1] < 0 && today >= d.due)
            return;
        const s = S.students.find(x => x.id === d.sid);
        if (!s || s.left)
            return;
        const e = byParent.get(s.parentId) ?? { sid: s.id, lines: [], overdue: false, ids: [], stage: stage[0] };
        e.lines.push(`${s.name.split(' ')[0]}: ${d.title} ${rupee(d.amount + lateFee(d))} due ${dfmt(d.due)}`);
        e.overdue ||= stage[1] > 0;
        e.ids.push(d);
        (d.reminders ||= []).push(stage[0]);
        byParent.set(s.parentId, e);
    });
    byParent.forEach((e, pid) => notify(pid, 'Fee reminder', `${e.overdue ? 'Overdue — late fee applies. ' : ''}${e.lines.join('; ')}. Pay in the app.`, 'rupee', 'parent/fees'));
    return byParent.size ? [`${byParent.size} fee reminder(s) sent to parents`] : [];
});
export const FN = {
    // ---------- cashier day ----------
    /** Cashier closes the counter for a day: expected totals by mode, cash counted, and the difference. */
    closeDay(date, counted, note) {
        const f = FIN();
        if (f.dayClose[date] && !f.dayClose[date].reopened)
            return { error: `${dfmt(date)} is already closed.` };
        if (!(counted >= 0))
            return { error: 'Enter the cash counted.' };
        const recs = S.receipts.filter(r => r.date === date && !r.online && r.status !== 'cancelled');
        const expected = {};
        recs.forEach(r => { expected[r.mode] = (expected[r.mode] ?? 0) + r.amount; });
        const cash = expected['Cash'] ?? 0;
        const diff = Math.round(counted - cash);
        if (diff && !note?.trim())
            return { error: `Cash counted differs by ${rupee(Math.abs(diff))}. Add a note explaining it.` };
        f.dayClose[date] = { date, by: actorName(), at: Date.now(), expected, counted, note: (note || '').trim().slice(0, 200) };
        if (diff)
            roleHolders('principal').forEach(p => notify(p, 'Cash difference at day close', `${dfmt(date)}: counted ${rupee(counted)}, receipts ${rupee(cash)} (${diff > 0 ? 'excess' : 'short'} ${rupee(Math.abs(diff))}) — ${note}`, 'alert', 'school/fees'));
        const ev = emit('CounterDayClosed', `${dfmt(date)} · ${recs.length} counter receipt(s) · cash ${rupee(cash)} · counted ${rupee(counted)}`, [
            ...Object.entries(expected).map(([m, v]) => `${m}: ${rupee(v)}`), diff ? `Difference ${rupee(diff)} flagged to the principal` : 'Cash matches', 'Counter collections for the day are closed'
        ]);
        commit();
        return { ev };
    },
    reopenDay(date, reason) {
        const d = FIN().dayClose[date];
        if (!d || d.reopened)
            return { error: 'That day is not closed.' };
        if (d.by === actorName())
            return { error: 'Someone other than the cashier who closed it must reopen it.' };
        if (!reason?.trim())
            return { error: 'Give a reason.' };
        d.reopened = { by: actorName(), at: Date.now(), reason: reason.trim() };
        const ev = emit('CounterDayReopened', `${dfmt(date)} · ${reason.trim()}`, ['Counter collections allowed again; close the day again when done']);
        commit();
        return { ev };
    },
    // ---------- receipts ----------
    requestReceiptCancel(receiptId, reason) {
        const r = S.receipts.find(x => x.id === receiptId);
        if (!r || r.status === 'cancelled' || r.status === 'bounced')
            return { error: 'Only a valid receipt can be cancelled.' };
        if (!reason?.trim())
            return { error: 'Give a reason.' };
        if (FIN().cancels.some(c => c.receiptId === receiptId && c.status === 'pending'))
            return { error: 'A cancellation is already waiting for approval.' };
        FIN().cancels.unshift({ id: uid('cx'), receiptId, reason: reason.trim().slice(0, 200), by: actorName(), at: Date.now(), status: 'pending' });
        roleHolders('principal').forEach(p => notify(p, 'Receipt cancellation to approve', `${r.no} · ${rupee(r.amount)} · ${reason.trim()}`, 'file', 'school/fees'));
        const ev = emit('ReceiptCancelRequested', `${r.no} · ${rupee(r.amount)}`, ['Sent to the principal; the receipt stays valid until approved']);
        commit();
        return { ev };
    },
    decideReceiptCancel(id, ok) {
        const c = FIN().cancels.find(x => x.id === id);
        if (!c || c.status !== 'pending')
            return { error: 'This request is no longer pending.' };
        if (c.by === actorName())
            return { error: 'Someone other than the requester must decide.' };
        const r = S.receipts.find(x => x.id === c.receiptId);
        c.status = ok ? 'approved' : 'rejected';
        c.decidedBy = actorName();
        if (ok)
            undoReceipt(r, 'cancelled', c.reason);
        const ev = emit(ok ? 'ReceiptCancelled' : 'ReceiptCancelRejected', `${r.no} · ${rupee(r.amount)}`, ok ? ['Receipt marked cancelled (kept on record)', 'The fee lines are due again', 'Ledger reversed', 'Parent notified'] : ['Receipt stays valid']);
        commit();
        return { ev };
    },
    /** The bank returned a cheque or DD: the receipt is void, dues reopen and a bounce charge is added. */
    markBounced(receiptId, reason) {
        const r = S.receipts.find(x => x.id === receiptId);
        if (!r || r.status === 'cancelled' || r.status === 'bounced')
            return { error: 'Only a valid receipt can be marked bounced.' };
        if (!/cheque|draft/i.test(r.mode))
            return { error: 'Only cheque and demand-draft receipts can bounce.' };
        undoReceipt(r, 'bounced', reason || 'Returned by the bank');
        const charge = S.policy.fee.bounceCharge ?? 500;
        if (charge)
            S.demands.push({ id: uid('dm'), sid: r.sid, head: 'Cheque bounce charge', title: `Cheque bounce charge — ${r.ref ?? r.no}`, q: 'Charge', amount: charge, due: todayISO(), status: 'due' });
        const ev = emit('ChequeBounced', `${r.no} · ${r.ref ?? ''} · ${rupee(r.amount)}`, ['Receipt marked bounced', 'Fee lines due again', `Bounce charge ${rupee(charge)} added`, 'Ledger reversed', 'Parent notified']);
        commit();
        return { ev };
    },
    /** Counts a print; every print after the first is marked DUPLICATE. */
    printReceipt(receiptId) {
        const r = S.receipts.find(x => x.id === receiptId);
        if (!r)
            return { error: 'Receipt not found.' };
        r.prints = (r.prints ?? 0) + 1;
        commit();
        return { copy: r.prints };
    },
    // ---------- waivers and holds ----------
    requestWaiver(demandId, kind, reason) {
        const d = S.demands.find(x => x.id === demandId);
        if (!d || d.status !== 'due')
            return { error: 'Only an unpaid fee line can be waived.' };
        if (kind === 'late' && !lateFee(d))
            return { error: 'There is no late fee on this line.' };
        if (!reason?.trim())
            return { error: 'Give a reason.' };
        if (FIN().waivers.some(w => w.demandId === demandId && w.status === 'pending'))
            return { error: 'A waiver is already waiting for approval.' };
        FIN().waivers.unshift({ id: uid('wv'), demandId, kind, reason: reason.trim().slice(0, 200), by: actorName(), at: Date.now(), status: 'pending' });
        roleHolders('principal').forEach(p => notify(p, 'Fee waiver to approve', `${student(d.sid).name} · ${kind === 'late' ? `late fee ${rupee(lateFee(d))}` : `${d.title} ${rupee(d.amount)}`} · ${reason.trim()}`, 'rupee', 'school/fees'));
        const ev = emit('FeeWaiverRequested', `${student(d.sid).name} · ${d.title}`, ['Sent to the principal']);
        commit();
        return { ev };
    },
    decideWaiver(id, ok) {
        const w = FIN().waivers.find(x => x.id === id);
        if (!w || w.status !== 'pending')
            return { error: 'This request is no longer pending.' };
        if (w.by === actorName())
            return { error: 'Someone other than the requester must decide.' };
        const d = S.demands.find(x => x.id === w.demandId);
        w.status = ok ? 'approved' : 'rejected';
        w.decidedBy = actorName();
        const s = student(d.sid);
        if (ok && w.kind === 'late')
            d.lateWaived = true;
        if (ok && w.kind === 'full') {
            d.gross ??= d.amount;
            d.waived = { by: actorName(), reason: w.reason, at: Date.now() };
            d.amount = 0;
            d.status = 'paid';
        }
        if (ok)
            notify(s.parentId, 'Fee waived', `${s.name} · ${w.kind === 'late' ? 'late fee on ' : ''}${d.title}`, 'check', 'parent/fees');
        const ev = emit(ok ? 'FeeWaived' : 'FeeWaiverRejected', `${s.name} · ${d.title}`, ok ? [w.kind === 'late' ? 'Late fee removed from this line' : 'Line written off (kept on record)', 'Parent notified'] : ['No change']);
        commit();
        return { ev };
    },
    overrideHold(sid, reason) {
        if (!reason?.trim())
            return { error: 'Give a reason.' };
        FIN().holdOverride[sid] = { by: actorName(), at: Date.now(), reason: reason.trim().slice(0, 200) };
        const s = student(sid);
        notify(s.parentId, 'Report card released', `${s.name}'s report card is available.`, 'award', 'parent/academics');
        const ev = emit('ReportCardHoldLifted', `${s.name} · ${reason.trim()}`, ['Report card visible to the parent and student']);
        commit();
        return { ev };
    },
    setFinancePolicy(p) {
        if (p.holds && !(p.holds.overdueDays >= 1 && p.holds.overdueDays <= 365))
            return { error: 'Overdue days must be between 1 and 365.' };
        if (p.bounceCharge !== undefined && !(p.bounceCharge >= 0 && p.bounceCharge <= 5000))
            return { error: 'Bounce charge must be ₹0–₹5,000.' };
        Object.assign(S.policy.fee, p);
        const ev = emit('FinancePolicyChanged', `Holds ${S.policy.fee.holds?.reportCard ? `on after ${S.policy.fee.holds.overdueDays} days` : 'off'} · bounce charge ${rupee(S.policy.fee.bounceCharge ?? 0)}`, ['Applies from now']);
        commit();
        return { ev };
    },
    // ---------- ledger ----------
    addAccount(a) {
        if (!/^\d{4}$/.test(a.code))
            return { error: 'Account codes are 4 digits.' };
        if (FIN().accounts.some(x => x.code === a.code))
            return { error: `Code ${a.code} is used.` };
        if (!a.name?.trim())
            return { error: 'Give the account a name.' };
        FIN().accounts.push({ code: a.code, name: a.name.trim().slice(0, 60), group: a.group });
        const ev = emit('AccountAdded', `${a.code} ${a.name.trim()}`, ['Available for vouchers']);
        commit();
        return { ev };
    },
    /** Manual voucher. Payments wait for a second person; journals and contras post at once. */
    createVoucher(v) {
        if (!['payment', 'journal', 'contra', 'receipt'].includes(v.type))
            return { error: 'Choose the voucher type.' };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date || '') || v.date > todayISO())
            return { error: 'Give a date (not in the future).' };
        if (!v.narration?.trim())
            return { error: 'Add a narration.' };
        const lines = (v.lines || []).filter(l => (l.dr || l.cr) && FIN().accounts.some(a => a.code === l.acct));
        if (lines.length < 2 || lines.some(l => l.dr < 0 || l.cr < 0 || (l.dr && l.cr)))
            return { error: 'Each line is either a debit or a credit, on a known account.' };
        try {
            const out = post(v.type, v.date, v.narration.trim(), lines, { ref: v.ref?.trim(), source: 'manual', pending: v.type === 'payment' });
            if (out.status === 'pending')
                roleHolders('principal').forEach(p => notify(p, 'Payment to approve', `${out.no} · ${rupee(out.lines.reduce((a, l) => a + l.dr, 0))} · ${out.narration}`, 'rupee', 'school/fees'));
            const ev = emit(out.status === 'pending' ? 'PaymentVoucherRaised' : 'VoucherPosted', `${out.no} · ${out.narration}`, [out.status === 'pending' ? 'Waiting for a second person to approve' : 'Posted to the ledger']);
            commit();
            return { ev };
        }
        catch (e) {
            return { error: e instanceof Error ? e.message : String(e) };
        }
    },
    decideVoucher(id, ok) {
        const v = FIN().vouchers.find(x => x.id === id);
        if (!v || v.status !== 'pending')
            return { error: 'This voucher is not waiting for approval.' };
        if (v.by === actorName())
            return { error: 'Someone other than the maker must approve a payment.' };
        v.status = ok ? 'posted' : 'rejected';
        v.approvedBy = actorName();
        const ev = emit(ok ? 'PaymentApproved' : 'PaymentRejected', `${v.no} · ${v.narration}`, [ok ? 'Posted to the ledger' : 'Not posted']);
        commit();
        return { ev };
    },
    reverseVoucher(id, reason) {
        const v = FIN().vouchers.find(x => x.id === id);
        if (!v || v.status !== 'posted' || v.reversedBy || v.reverses)
            return { error: 'Only a posted, unreversed voucher can be reversed.' };
        if (v.source === 'fees')
            return { error: 'Fee receipts are reversed by cancelling the receipt.' };
        if (!reason?.trim())
            return { error: 'Give a reason.' };
        const r = reverse(v, reason.trim());
        const ev = emit('VoucherReversed', `${v.no} → ${r.no}`, ['Original kept; mirror entry posted']);
        commit();
        return { ev };
    },
    // ---------- gateway settlements ----------
    /** Matches the gateway's settlement file to online receipts and moves the money from clearing to the bank. */
    reconcileSettlement(rows) {
        if (!Array.isArray(rows) || !rows.length)
            return { error: 'The file has no rows.' };
        const f = FIN();
        let matched = 0, total = 0, fees = 0;
        const left = [];
        for (const row of rows) {
            const r = S.receipts.find(x => x.online && x.txn === row.paymentId && x.status === 'valid');
            if (!r || r.settled || Math.abs(r.amount - row.amount) > 0.5) {
                left.push(row);
                continue;
            }
            r.settled = { on: row.settledOn, utr: row.utr, fee: row.fee };
            matched++;
            total += row.amount;
            fees += row.fee;
        }
        if (matched)
            post('contra', todayISO(), `Gateway settlement · ${matched} payment(s)`, [{ acct: '1030', dr: total - fees, cr: 0 }, { acct: '5100', dr: fees, cr: 0 }, { acct: '1020', dr: 0, cr: total }], { source: 'gateway' });
        f.unmatched.push(...left.filter(l => !f.unmatched.some(u => u.paymentId === l.paymentId)));
        const ev = emit('SettlementReconciled', `${matched} matched · ${left.length} unmatched`, [matched ? `${rupee(total - fees)} moved to the bank; charges ${rupee(fees)}` : 'Nothing matched', left.length ? `${left.length} line(s) in the unmatched queue` : 'No exceptions']);
        commit();
        return { ev, matched, unmatched: left.length };
    },
    clearUnmatched(paymentId, note) {
        const f = FIN();
        const i = f.unmatched.findIndex(u => u.paymentId === paymentId);
        if (i < 0)
            return { error: 'Not in the queue.' };
        if (!note?.trim())
            return { error: 'Say how it was resolved.' };
        const [u] = f.unmatched.splice(i, 1);
        const ev = emit('SettlementExceptionCleared', `${u.paymentId} · ${rupee(u.amount)} · ${note.trim()}`, ['Removed from the unmatched queue']);
        commit();
        return { ev };
    },
    // ---------- RTE reimbursement ----------
    fileRteClaim(fy, ref) {
        const rate = S.fees?.rteRate ?? 0;
        if (!rate)
            return { error: 'Set the state RTE rate per child first (Fee structure → Concessions).' };
        if (!ref?.trim())
            return { error: 'Give the claim reference.' };
        if (FIN().rteClaims.some(c => c.fy === fy))
            return { error: `A claim for ${fy} is already filed.` };
        const students = (S.fees?.concessions ?? []).filter(c => c.status === 'approved' && c.ruleId === 'cr_rte').map(c => c.sid).filter(sid => !S.students.find(s => s.id === sid)?.left);
        if (!students.length)
            return { error: 'No students hold an approved RTE concession.' };
        FIN().rteClaims.unshift({ id: uid('rt'), fy, students, amount: rate * students.length, ref: ref.trim().slice(0, 60), filedOn: todayISO(), by: actorName() });
        const ev = emit('RteClaimFiled', `${fy} · ${students.length} children · ${rupee(rate * students.length)}`, ['Claim register updated; record the amount when the state pays']);
        commit();
        return { ev };
    },
    recordRteReceipt(id, amount, on) {
        const c = FIN().rteClaims.find(x => x.id === id);
        if (!c || c.received)
            return { error: 'Claim not found or already received.' };
        if (!(amount > 0))
            return { error: 'Enter the amount received.' };
        c.received = { amount, on: on || todayISO() };
        post('receipt', c.received.on, `RTE reimbursement ${c.fy} (${c.ref})`, [{ acct: '1030', dr: amount, cr: 0 }, { acct: '4050', dr: 0, cr: amount }], { ref: c.ref, source: 'rte' });
        const ev = emit('RteReimbursementReceived', `${c.fy} · ${rupee(amount)} of ${rupee(c.amount)}`, ['Posted to the bank', amount < c.amount ? `${rupee(c.amount - amount)} short of the claim` : 'Claim settled in full']);
        commit();
        return { ev };
    },
};
/** Marks a receipt cancelled or bounced: fee lines reopen, the ledger is reversed, the parent is told. */
function undoReceipt(r, status, reason) {
    r.status = status;
    r.cancelReason = reason;
    S.demands.filter(d => r.demandIds.includes(d.id)).forEach(d => { d.status = 'due'; d.receiptId = undefined; d.latePaid = undefined; });
    const v = FIN().vouchers.find(x => x.id === r.voucherId);
    if (v && !v.reversedBy)
        reverse(v, `${status} receipt ${r.no}`);
    const s = student(r.sid);
    notify(s.parentId, status === 'bounced' ? 'Cheque returned' : 'Receipt cancelled', `${r.no} for ${s.name} (${rupee(r.amount)}) is ${status}. ${status === 'bounced' ? 'The fees are due again with a bounce charge.' : 'The fees are due again.'}`, 'alert', 'parent/fees');
}
/** Totals per account for vouchers dated within [from, to]. */
export function balances(from, to) {
    const f = S.fin;
    if (!f)
        return [];
    const t = {};
    f.vouchers.filter(v => v.status === 'posted' && v.date >= from && v.date <= to).forEach(v => v.lines.forEach(l => { const x = (t[l.acct] ||= { dr: 0, cr: 0 }); x.dr += l.dr; x.cr += l.cr; }));
    return f.accounts.map(a => ({ acct: a, dr: round(t[a.code]?.dr ?? 0), cr: round(t[a.code]?.cr ?? 0), net: round((t[a.code]?.dr ?? 0) - (t[a.code]?.cr ?? 0)) })).filter(b => b.dr || b.cr);
}
/** First and last day of a financial year label (e.g. 2026-27 → 2026-04-01 … 2027-03-31). */
export const fyRange = (fy) => { const y = Number(fy.slice(0, 4)); return [`${y}-04-01`, `${y + 1}-03-31`]; };
export const currentFY = () => fyOf(todayISO());
/** Rows for Tally / Zoho import: one row per voucher line. */
export function ledgerCSV(from, to) {
    const name = (c) => S.fin?.accounts.find(a => a.code === c)?.name ?? c;
    return [['Date', 'Voucher type', 'Voucher no', 'Ledger', 'Debit', 'Credit', 'Party', 'Narration', 'Reference'],
        ...(S.fin?.vouchers ?? []).filter(v => v.status === 'posted' && v.date >= from && v.date <= to).flatMap(v => v.lines.map(l => [v.date.split('-').reverse().join('-'), { receipt: 'Receipt', payment: 'Payment', journal: 'Journal', contra: 'Contra' }[v.type], v.no, name(l.acct), l.dr || '', l.cr || '', l.party ?? '', v.narration, v.ref ?? '']))];
}
export { concessionPct, AY };
