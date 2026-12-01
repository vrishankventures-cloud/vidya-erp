import { S, SCHOOL, can, student, todayISO, lateFee, fyOf, actorName } from '../store.js';
import { FN, balances, fyRange, currentFY, ledgerCSV, holdFor } from '../finance.js';
import { ui, icon, esc, inr, fdate, ago, chip, card, tabs, empty, toast, toastEvent, rerender, openModal, closeModal, modalHead, downloadCSV, ask, kpi } from '../ui.js';
import { parseCSV } from './docs.js';
const done = (r, ok) => { if (r.error)
    toast(esc(r.error), 'bad', 6000);
else {
    ok?.();
    toastEvent(r.ev);
} };
const fin = () => S.fin;
const acctName = (c) => fin().accounts.find(a => a.code === c)?.name ?? c;
const valid = (r) => r.status !== 'cancelled' && r.status !== 'bounced';
const statusOf = (r) => r.status === 'cancelled' ? chip('Cancelled', 'bad') : r.status === 'bounced' ? chip('Bounced', 'bad') : r.online ? (r.settled ? chip('Settled', 'ok') : chip('Online', 'info')) : chip('Counter');
// ---------- day book ----------
export function dayBookTab() {
    const date = ui.dbDate || todayISO();
    const recs = S.receipts.filter(r => r.date === date).sort((a, b) => a.at - b.at);
    const byMode = {};
    recs.filter(valid).forEach(r => { byMode[r.mode] = (byMode[r.mode] ?? 0) + r.amount; });
    const closed = fin().dayClose[date];
    const cash = byMode['Cash'] ?? 0;
    const cancels = fin().cancels.filter(c => c.status === 'pending');
    return `<div class="row wrap" style="margin-bottom:16px"><label class="field" style="width:auto">Day<input class="input" type="date" value="${date}" max="${todayISO()}" data-change="dbDate"></label></div>
  <div class="grid g4">${kpi('Collected', inr(recs.filter(valid).reduce((a, r) => a + r.amount, 0)), `${recs.filter(valid).length} receipt(s)`, 'rupee', 'ok')}${kpi('Cash at counter', inr(cash), 'to be counted', 'rupee')}${kpi('Online', inr(recs.filter(r => valid(r) && r.online).reduce((a, r) => a + r.amount, 0)), 'gateway', 'phone', 'info')}${kpi('Counter day', closed && !closed.reopened ? 'Closed' : 'Open', closed ? `by ${esc(closed.by)} · ${ago(closed.at)}` : 'not closed yet', 'lock', closed && !closed.reopened ? 'ok' : 'warn')}</div>
  <div class="grid g-main">
    ${card(`${icon('file', 16)} Receipts · ${fdate(date)}`, recs.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Receipt</th><th>Student</th><th>Mode</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead><tbody>
      ${recs.map(r => `<tr><td class="small mono">${esc(r.no)}${r.ref ? `<div class="tiny faint">${esc(r.ref)}${r.bank ? ' · ' + esc(r.bank) : ''}</div>` : ''}</td><td class="small">${esc(student(r.sid).name)}</td><td class="small">${esc(r.mode)}</td><td class="num">${inr(r.amount)}</td><td>${statusOf(r)}${r.cancelReason ? `<div class="tiny faint">${esc(r.cancelReason)}</div>` : ''}</td>
        <td class="row" style="gap:4px;justify-content:flex-end">${valid(r) && can('fees', 'edit') ? `<button class="btn sm ghost" data-act="rcCancel" data-id="${r.id}">Cancel</button>${/cheque|draft/i.test(r.mode) ? `<button class="btn sm ghost" data-act="rcBounce" data-id="${r.id}">Bounced</button>` : ''}` : ''}<button class="btn sm ghost" data-act="rcPrint" data-id="${r.id}">Print</button></td></tr>`).join('')}
    </tbody></table></div>` : empty('No receipts on this day', 'file'))}
    <div class="stack-lg">
    ${card(`${icon('lock', 16)} Close the counter`, closed && !closed.reopened
        ? `<dl class="kv">${Object.entries(closed.expected).map(([m, v]) => `<dt>${esc(m)}</dt><dd>${inr(v)}</dd>`).join('')}<dt>Cash counted</dt><dd>${inr(closed.counted)}</dd><dt>Difference</dt><dd class="${closed.counted - (closed.expected['Cash'] ?? 0) ? 'bad-t' : 'ok-t'}">${inr(closed.counted - (closed.expected['Cash'] ?? 0))}</dd></dl>${closed.note ? `<p class="tiny faint">${esc(closed.note)}</p>` : ''}${can('fees', 'approve') ? `<button class="btn sm" data-act="dbReopen" data-d="${date}">Reopen</button>` : ''}`
        : can('fees', 'create') ? `<form class="stack" data-form="dbClose"><input type="hidden" name="date" value="${date}"><dl class="kv">${Object.entries(byMode).filter(([m]) => !recs.find(r => r.mode === m)?.online).map(([m, v]) => `<dt>${esc(m)}</dt><dd>${inr(v)}</dd>`).join('') || '<dt>Counter</dt><dd>Nothing collected</dd>'}</dl>
        <label class="field">Cash counted (₹)<input class="input" type="number" name="counted" min="0" step="1" value="${cash}" required></label><label class="field">Note (needed if it differs)<input class="input" name="note" maxlength="200"></label>
        <button class="btn primary">${icon('lock', 16)} Close the day</button><p class="tiny faint" style="margin:0">After closing, counter collections for the day are refused until the principal reopens it. Online payments continue.</p></form>` : empty('Only the accounts office closes the counter.', 'lock'))}
    ${cancels.length ? card(`${icon('alert', 16)} Cancellations to approve (${cancels.length})`, `<div class="list">${cancels.map(c => { const r = S.receipts.find(x => x.id === c.receiptId); return `<div class="item"><div class="grow"><div class="t small">${esc(r.no)} · ${inr(r.amount)} · ${esc(student(r.sid).name)}</div><div class="s">${esc(c.reason)} — ${esc(c.by)}</div></div>${can('fees', 'approve') && c.by !== actorName() ? `<button class="btn sm primary" data-act="rcDecide" data-id="${c.id}" data-ok="1">Approve</button><button class="btn sm ghost" data-act="rcDecide" data-id="${c.id}" data-ok="0">Reject</button>` : chip('Pending', 'warn')}</div>`; }).join('')}</div>`) : ''}
    </div>
  </div>`;
}
// ---------- accounts ----------
export function ledgerTab() {
    const fy = ui.lgFY || currentFY();
    const [from, to] = fyRange(fy);
    const t = ui.lgTab || 'vouchers';
    const fys = [...new Set([currentFY(), ...fin().vouchers.map(v => v.fy)])].sort().reverse();
    const head = `<div class="row wrap between" style="margin-bottom:16px"><div class="row wrap"><select class="input" style="width:auto" data-change="lgFY" aria-label="Financial year">${fys.map(f => `<option ${f === fy ? 'selected' : ''}>${f}</option>`).join('')}</select>${tabs('lgTab', [['vouchers', 'Vouchers'], ['tb', 'Trial balance'], ['ie', 'Income & expenditure'], ['rp', 'Receipts & payments'], ['bs', 'Balance sheet'], ['coa', 'Accounts']], t)}</div>
    <div class="row">${can('fees', 'export') ? `<button class="btn sm" data-act="lgExport">${icon('download', 14)} Tally / Zoho CSV</button>` : ''}${can('fees', 'create') ? `<button class="btn sm primary" data-act="lgNew">${icon('plus', 14)} Voucher</button>` : ''}</div></div>`;
    const bs = balances(from, to);
    const sum = (g) => bs.filter(b => b.acct.group === g);
    const money = (n) => `<span class="num">${inr(Math.abs(n))}</span>`;
    if (t === 'tb') {
        const dr = bs.reduce((a, b) => a + Math.max(0, b.net), 0), cr = bs.reduce((a, b) => a + Math.max(0, -b.net), 0);
        return head + card(`${icon('chart', 16)} Trial balance · FY ${fy}`, `<div class="table-wrap"><table class="table"><thead><tr><th>Account</th><th class="num">Debit</th><th class="num">Credit</th></tr></thead><tbody>
      ${bs.map(b => `<tr><td class="small"><span class="mono">${b.acct.code}</span> ${esc(b.acct.name)}</td><td class="num">${b.net > 0 ? inr(b.net) : ''}</td><td class="num">${b.net < 0 ? inr(-b.net) : ''}</td></tr>`).join('')}
      <tr><td><b>Total</b></td><td class="num"><b>${inr(dr)}</b></td><td class="num"><b>${inr(cr)}</b></td></tr></tbody></table></div>${Math.round(dr) === Math.round(cr) ? `<p class="tiny ok-t" style="margin:8px 0 0">Debits equal credits.</p>` : `<p class="tiny bad-t">Out of balance by ${inr(dr - cr)}.</p>`}`);
    }
    if (t === 'ie') {
        const inc = sum('income'), exp = sum('expense');
        const ti = -inc.reduce((a, b) => a + b.net, 0), te = exp.reduce((a, b) => a + b.net, 0);
        return head + card(`${icon('chart', 16)} Income and expenditure · FY ${fy}`, `<div class="grid g2"><div><h4 class="small muted">INCOME</h4><dl class="kv">${inc.map(b => `<dt>${esc(b.acct.name)}</dt><dd>${money(-b.net)}</dd>`).join('') || '<dt>—</dt><dd></dd>'}<dt><b>Total</b></dt><dd><b>${inr(ti)}</b></dd></dl></div>
      <div><h4 class="small muted">EXPENDITURE</h4><dl class="kv">${exp.map(b => `<dt>${esc(b.acct.name)}</dt><dd>${money(b.net)}</dd>`).join('') || '<dt>—</dt><dd></dd>'}<dt><b>Total</b></dt><dd><b>${inr(te)}</b></dd></dl></div></div>
      <p class="small" style="margin:12px 0 0"><b>${ti >= te ? 'Surplus' : 'Deficit'} ${inr(Math.abs(ti - te))}</b> for the year so far.</p>`);
    }
    if (t === 'rp') {
        const cashAccts = ['1001', '1020', '1030'];
        const rec = {}, pay = {};
        fin().vouchers.filter(v => v.status === 'posted' && v.date >= from && v.date <= to && v.type !== 'contra').forEach(v => {
            const cashIn = v.lines.filter(l => cashAccts.includes(l.acct)).reduce((a, l) => a + l.dr - l.cr, 0);
            if (!cashIn)
                return;
            v.lines.filter(l => !cashAccts.includes(l.acct)).forEach(l => { if (cashIn > 0)
                rec[l.acct] = (rec[l.acct] ?? 0) + l.cr - l.dr;
            else
                pay[l.acct] = (pay[l.acct] ?? 0) + l.dr - l.cr; });
        });
        const list = (o) => Object.entries(o).filter(([, v]) => Math.round(v)).map(([k, v]) => `<dt>${esc(acctName(k))}</dt><dd>${money(v)}</dd>`).join('') || '<dt>—</dt><dd></dd>';
        return head + card(`${icon('chart', 16)} Receipts and payments · FY ${fy}`, `<div class="grid g2"><div><h4 class="small muted">RECEIPTS</h4><dl class="kv">${list(rec)}<dt><b>Total</b></dt><dd><b>${inr(Object.values(rec).reduce((a, b) => a + b, 0))}</b></dd></dl></div><div><h4 class="small muted">PAYMENTS</h4><dl class="kv">${list(pay)}<dt><b>Total</b></dt><dd><b>${inr(Object.values(pay).reduce((a, b) => a + b, 0))}</b></dd></dl></div></div>`);
    }
    if (t === 'bs') {
        const assets = sum('asset');
        const liab = [...sum('liability'), ...sum('fund')];
        const ta = assets.reduce((a, b) => a + b.net, 0), tl = -liab.reduce((a, b) => a + b.net, 0);
        const surplus = -sum('income').reduce((a, b) => a + b.net, 0) - sum('expense').reduce((a, b) => a + b.net, 0);
        return head + card(`${icon('chart', 16)} Balance sheet · as at ${fdate(to < todayISO() ? to : todayISO())}`, `<div class="grid g2"><div><h4 class="small muted">FUNDS AND LIABILITIES</h4><dl class="kv">${liab.map(b => `<dt>${esc(b.acct.name)}</dt><dd>${money(-b.net)}</dd>`).join('')}<dt>Surplus for the year</dt><dd>${money(surplus)}</dd><dt><b>Total</b></dt><dd><b>${inr(tl + surplus)}</b></dd></dl></div>
      <div><h4 class="small muted">ASSETS</h4><dl class="kv">${assets.map(b => `<dt>${esc(b.acct.name)}</dt><dd>${money(b.net)}</dd>`).join('')}<dt><b>Total</b></dt><dd><b>${inr(ta)}</b></dd></dl></div></div>
      <p class="tiny faint" style="margin:8px 0 0">Movements for FY ${fy}. Opening balances are entered as a journal against the General fund.</p>`);
    }
    if (t === 'coa')
        return head + card(`${icon('layers', 16)} Chart of accounts`, `<div class="table-wrap"><table class="table"><thead><tr><th>Code</th><th>Account</th><th>Group</th></tr></thead><tbody>${fin().accounts.slice().sort((a, b) => a.code.localeCompare(b.code)).map(a => `<tr><td class="mono small">${a.code}</td><td class="small">${esc(a.name)}</td><td class="small">${a.group}</td></tr>`).join('')}</tbody></table></div>
    ${can('fees', 'edit') ? `<form class="row wrap" data-form="lgAcct" style="margin-top:12px"><input class="input" name="code" placeholder="Code (4 digits)" style="width:120px" pattern="[0-9]{4}" required><input class="input grow" name="name" placeholder="Account name" required><select class="input" name="group" style="width:auto">${['asset', 'liability', 'fund', 'income', 'expense'].map(g => `<option>${g}</option>`).join('')}</select><button class="btn sm primary">Add</button></form>` : ''}`);
    const vs = fin().vouchers.filter(v => v.fy === fy).sort((a, b) => b.at - a.at);
    const pending = vs.filter(v => v.status === 'pending');
    return head + `${pending.length ? card(`${icon('clock', 16)} Payments to approve (${pending.length})`, `<div class="list">${pending.map(v => `<div class="item"><div class="grow"><div class="t small">${esc(v.no)} · ${inr(v.lines.reduce((a, l) => a + l.dr, 0))} · ${esc(v.narration)}</div><div class="s">${v.lines.map(l => `${esc(acctName(l.acct))} ${l.dr ? 'Dr' : 'Cr'} ${inr(l.dr || l.cr)}`).join(' · ')} — ${esc(v.by)}</div></div>${can('fees', 'approve') && v.by !== actorName() ? `<button class="btn sm primary" data-act="lgDecide" data-id="${v.id}" data-ok="1">Approve</button><button class="btn sm ghost" data-act="lgDecide" data-id="${v.id}" data-ok="0">Reject</button>` : chip('Pending', 'warn')}</div>`).join('')}</div>`) : ''}
  ${card(`${icon('book', 16)} Vouchers · FY ${fy} (${vs.length})`, vs.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>No.</th><th>Date</th><th>Narration</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead><tbody>
    ${vs.slice(0, Number(ui.lgMore) || 80).map(v => `<tr><td class="mono small">${esc(v.no)}</td><td class="small">${fdate(v.date)}</td><td class="small">${esc(v.narration)}<div class="tiny faint">${v.lines.map(l => `${l.dr ? 'Dr' : 'Cr'} ${esc(acctName(l.acct))}`).join(' · ')}</div></td><td class="num">${inr(v.lines.reduce((a, l) => a + l.dr, 0))}</td>
      <td>${v.status === 'pending' ? chip('Pending', 'warn') : v.status === 'rejected' ? chip('Rejected', 'bad') : v.reversedBy ? chip('Reversed', 'bad') : v.reverses ? chip('Reversal') : chip(v.source ?? 'Posted', 'ok')}</td>
      <td>${v.status === 'posted' && !v.reversedBy && !v.reverses && v.source !== 'fees' && can('fees', 'approve') ? `<button class="btn sm ghost" data-act="lgReverse" data-id="${v.id}">Reverse</button>` : ''}</td></tr>`).join('')}
  </tbody></table></div>${vs.length > (Number(ui.lgMore) || 80) ? `<button class="btn sm ghost" data-act="ui" data-k="lgMore" data-v="${(Number(ui.lgMore) || 80) + 200}">Show more</button>` : ''}` : empty('No vouchers in this year', 'book'))}`;
}
function voucherModal() {
    const opts = fin().accounts.slice().sort((a, b) => a.code.localeCompare(b.code)).map(a => `<option value="${a.code}">${a.code} ${esc(a.name)}</option>`).join('');
    const row = (i) => `<div class="row" style="gap:6px"><select class="input sm grow" name="a${i}"><option value="">Account…</option>${opts}</select><input class="input sm" type="number" min="0" step="0.01" name="dr${i}" placeholder="Debit" style="width:110px"><input class="input sm" type="number" min="0" step="0.01" name="cr${i}" placeholder="Credit" style="width:110px"></div>`;
    openModal(`${modalHead('New voucher', 'Payments wait for a second person; journals and contras post at once')}<form class="stack" data-form="lgSave">
    <div class="form-grid"><label class="field">Type<select class="input" name="type"><option value="payment">Payment</option><option value="journal">Journal</option><option value="contra">Contra (cash ↔ bank)</option><option value="receipt">Receipt (non-fee)</option></select></label><label class="field">Date<input class="input" type="date" name="date" value="${todayISO()}" max="${todayISO()}" required></label>
    <label class="field full">Narration<input class="input" name="narration" required maxlength="200" placeholder="e.g. BESCOM electricity bill, November"></label><label class="field full">Reference<input class="input" name="ref" maxlength="60" placeholder="Bill / cheque no."></label></div>
    <div class="stack" style="gap:6px">${[0, 1, 2, 3].map(row).join('')}</div>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('check', 16)} Save</button></div></form>`, 'wide');
}
// ---------- collections ----------
export function collectionsTab() {
    const f = fin();
    const waivers = f.waivers.filter(w => w.status === 'pending');
    const online = S.receipts.filter(r => r.online && valid(r));
    const unsettled = online.filter(r => !r.settled && r.date < todayISO());
    const rteStudents = (S.fees?.concessions ?? []).filter(c => c.status === 'approved' && c.ruleId === 'cr_rte').length;
    const holds = S.policy.fee.holds;
    const held = holds?.reportCard ? S.students.filter(s => !s.left && holdFor(s.id)) : [];
    return `<div class="grid g-main"><div class="stack-lg">
    ${card(`${icon('refresh', 16)} Gateway settlements`, `<p class="small muted" style="margin:0 0 12px">Upload the settlement report from the gateway (CSV with payment ID, amount, fee and UTR). Matched payments move from gateway clearing to the bank, with charges booked.</p>
      <div class="row wrap"><label class="btn">${icon('file', 16)} Choose settlement CSV<input type="file" accept=".csv,text/csv" data-change="stFile" hidden></label><span class="small muted">${online.filter(r => r.settled).length} settled · ${unsettled.length} waiting</span></div>
      ${f.unmatched.length ? `<h4 class="small muted" style="margin:16px 0 8px">NOT MATCHED (${f.unmatched.length})</h4><div class="list">${f.unmatched.map(u => `<div class="item"><div class="grow"><div class="t small mono">${esc(u.paymentId)} · ${inr(u.amount)}</div><div class="s">settled ${esc(u.settledOn)} · ${esc(u.utr)}</div></div>${can('fees', 'edit') ? `<button class="btn sm ghost" data-act="stClear" data-id="${esc(u.paymentId)}">Resolve</button>` : ''}</div>`).join('')}</div>` : ''}`)}
    ${card(`${icon('rupee', 16)} Waivers to approve (${waivers.length})`, waivers.length ? `<div class="list">${waivers.map(w => { const d = S.demands.find(x => x.id === w.demandId); return `<div class="item"><div class="grow"><div class="t small">${esc(student(d.sid).name)} · ${esc(d.title)} · ${w.kind === 'late' ? `late fee ${inr(lateFee(d))}` : `whole line ${inr(d.amount)}`}</div><div class="s">${esc(w.reason)} — ${esc(w.by)}</div></div>${can('fees', 'approve') && w.by !== actorName() ? `<button class="btn sm primary" data-act="wvDecide" data-id="${w.id}" data-ok="1">Approve</button><button class="btn sm ghost" data-act="wvDecide" data-id="${w.id}" data-ok="0">Reject</button>` : chip('Pending', 'warn')}</div>`; }).join('')}</div>` : empty('No waivers waiting', 'check'))}
    ${holds?.reportCard ? card(`${icon('lock', 16)} Report cards on hold (${held.length})`, held.length ? `<div class="list">${held.map(s => `<div class="item"><div class="grow"><div class="t small">${esc(s.name)} · ${esc(s.sec)}</div><div class="s">${esc(holdFor(s.id) ?? '')}</div></div>${can('fees', 'approve') ? `<button class="btn sm" data-act="holdLift" data-id="${s.id}">Release</button>` : ''}</div>`).join('')}</div>` : empty(`No report card held (overdue more than ${holds.overdueDays} days)`, 'check')) : ''}
  </div>
  ${card(`${icon('heart', 16)} RTE reimbursement`, `<p class="small muted" style="margin:0 0 12px">${rteStudents} student(s) hold an approved RTE concession. State rate: ${S.fees?.rteRate ? inr(S.fees.rteRate) + ' per child per year' : 'not set (Admin → Fee structure)'}.</p>
    ${can('fees', 'create') ? `<form class="row wrap" data-form="rteFile"><input type="hidden" name="fy" value="${fyOf(todayISO())}"><input class="input grow" name="ref" placeholder="Claim reference, e.g. RTE/BLR/2026-27/118" required><button class="btn sm primary">File claim for ${fyOf(todayISO())}</button></form>` : ''}
    ${f.rteClaims.length ? `<div class="list" style="margin-top:12px">${f.rteClaims.map(c => `<div class="item"><div class="grow"><div class="t small">${esc(c.fy)} · ${c.students.length} children · ${inr(c.amount)}</div><div class="s">${esc(c.ref)} · filed ${fdate(c.filedOn)}${c.received ? ` · received ${inr(c.received.amount)} on ${fdate(c.received.on)}` : ''}</div></div>${!c.received && can('fees', 'edit') ? `<button class="btn sm" data-act="rteRecv" data-id="${c.id}">Record receipt</button>` : c.received ? chip('Received', 'ok') : chip('Filed', 'warn')}</div>`).join('')}</div>` : ''}`)}
  </div>`;
}
// ---------- fee reports & cash control ----------
const monthStart = () => todayISO().slice(0, 8) + '01';
const rpRange = () => [ui.rpFrom || monthStart(), ui.rpTo || todayISO()];
const rpReceipts = () => { const [from, to] = rpRange(); return S.receipts.filter(r => r.date >= from && r.date <= to); };
export function reportsTab() {
    const [from, to] = rpRange();
    const recs = rpReceipts();
    const good = recs.filter(valid);
    const byMode = {};
    good.forEach(r => { const m = r.mode || 'Cash'; (byMode[m] ||= { n: 0, amt: 0 }); byMode[m].n++; byMode[m].amt += r.amount; });
    const online = good.filter(r => r.online);
    const cash = good.filter(r => (r.mode || 'Cash') === 'Cash');
    const cancelled = recs.filter(r => !valid(r));
    const dueDemands = S.demands.filter(d => d.status !== 'paid' && d.due < todayISO()).sort((a, b) => a.due.localeCompare(b.due));
    const total = good.reduce((a, r) => a + r.amount, 0);
    return `<div class="row wrap" style="margin-bottom:16px;gap:8px"><label class="field" style="width:auto">From<input class="input" type="date" value="${from}" max="${todayISO()}" data-change="rpFrom"></label><label class="field" style="width:auto">To<input class="input" type="date" value="${to}" max="${todayISO()}" data-change="rpTo"></label><button class="btn sm" data-act="depositSlip" style="align-self:end">${icon('rupee', 14)} Bank deposit slip</button></div>
  <div class="grid g4">${kpi('Collected', inr(total), `${good.length} receipt(s)`, 'rupee', 'ok')}${kpi('Cash', inr(cash.reduce((a, r) => a + r.amount, 0)), `${cash.length} receipt(s)`, 'rupee')}${kpi('Online', inr(online.reduce((a, r) => a + r.amount, 0)), `${online.length} payment(s)`, 'phone', 'info')}${kpi('Cancelled', cancelled.length, 'in this range', 'x', cancelled.length ? 'bad' : 'ok')}</div>
  ${card(`${icon('rupee', 16)} Fee collection report (FCR)`, `<div class="table-wrap"><table class="table"><thead><tr><th>Mode</th><th class="num">Receipts</th><th class="num">Amount</th></tr></thead><tbody>${Object.entries(byMode).map(([m, v]) => `<tr><td>${esc(m)}</td><td class="num">${v.n}</td><td class="num">${inr(v.amt)}</td></tr>`).join('') || '<tr><td colspan="3" class="faint">No collections in this range</td></tr>'}<tr><td><b>Total</b></td><td class="num"><b>${good.length}</b></td><td class="num"><b>${inr(total)}</b></td></tr></tbody></table></div>`, `<button class="btn sm" data-act="rpCollect">${icon('download', 14)} Download (CSV)</button>`)}
  <div class="grid g2">
  ${card(`${icon('alert', 16)} Payment due report (${dueDemands.length})`, dueDemands.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th class="hide-sm">Fee</th><th class="num">Overdue</th></tr></thead><tbody>${dueDemands.slice(0, 30).map(d => `<tr><td class="small"><b>${esc(student(d.sid)?.name ?? '')}</b><div class="tiny faint">${esc(student(d.sid)?.sec ?? '')} · due ${fdate(d.due)}</div></td><td class="small hide-sm">${esc(d.title)}</td><td class="num">${inr(d.amount)}</td></tr>`).join('')}</tbody></table></div>${dueDemands.length > 30 ? `<p class="tiny faint" style="margin:8px 0 0">Showing 30 of ${dueDemands.length} — download for all.</p>` : ''}` : empty('Nothing overdue', 'check'), `<button class="btn sm" data-act="rpDue">${icon('download', 14)} Download (CSV)</button>`)}
  ${card(`${icon('x', 16)} Cancelled &amp; bounced receipts (${cancelled.length})`, cancelled.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Receipt</th><th>Student</th><th class="num">Amount</th></tr></thead><tbody>${cancelled.map(r => `<tr><td class="small">${esc(r.no)}<div class="tiny faint">${esc(r.status)} · ${fdate(r.date)}</div></td><td class="small">${esc(student(r.sid)?.name ?? '')}</td><td class="num">${inr(r.amount)}</td></tr>`).join('')}</tbody></table></div>` : empty('None cancelled', 'check'), `<button class="btn sm" data-act="rpCancel">${icon('download', 14)} Download (CSV)</button>`)}
  </div>
  ${card(`${icon('phone', 16)} Online payment report (${online.length})`, online.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Receipt</th><th>Student</th><th class="hide-sm">Mode</th><th class="num">Amount</th><th>Status</th></tr></thead><tbody>${online.map(r => `<tr><td class="small">${esc(r.no)}<div class="tiny faint">${fdate(r.date)}</div></td><td class="small">${esc(student(r.sid)?.name ?? '')}</td><td class="small hide-sm">${esc(r.mode)}</td><td class="num">${inr(r.amount)}</td><td>${r.settled ? chip('Settled', 'ok') : chip('Pending', 'warn')}</td></tr>`).join('')}</tbody></table></div>` : empty('No online payments in this range', 'phone'), `<button class="btn sm" data-act="rpOnline">${icon('download', 14)} Download (CSV)</button>`)}`;
}
function depositSlipModal() {
    const [from, to] = rpRange();
    const cash = rpReceipts().filter(r => valid(r) && (r.mode || 'Cash') === 'Cash');
    const total = cash.reduce((a, r) => a + r.amount, 0);
    const slipNo = `DEP/${to.replace(/-/g, '')}/${String(cash.length).padStart(3, '0')}`;
    openModal(`${modalHead('Bank deposit slip', `${fdate(from)} – ${fdate(to)}`)}
  <div class="receipt print-area">
    <div class="row between wrap"><div><h3>${esc(SCHOOL.name)}</h3><div class="muted tiny">${esc(SCHOOL.city)}${SCHOOL.state ? ', ' + esc(SCHOOL.state) : ''}</div></div><div class="right"><b>${esc(slipNo)}</b><div class="muted tiny">${fdate(todayISO())}</div></div></div>
    <hr style="border:0;border-top:1px solid #eee;margin:14px 0">
    <div class="small muted" style="margin-bottom:8px">Cash collected ${fdate(from)} to ${fdate(to)}, to be deposited into the school bank account.</div>
    <table class="table"><thead><tr><th>Receipt</th><th>Date</th><th>Student</th><th class="num">Amount</th></tr></thead><tbody>
      ${cash.length ? cash.map(r => `<tr><td class="small">${esc(r.no)}</td><td class="small">${fdate(r.date)}</td><td class="small">${esc(student(r.sid)?.name ?? '')}</td><td class="num">${inr(r.amount)}</td></tr>`).join('') : '<tr><td colspan="4" class="faint">No cash receipts in this range</td></tr>'}
      <tr><td colspan="3"><b>Total cash to deposit</b></td><td class="num"><b>${inr(total)}</b></td></tr></tbody></table>
    <div class="row between" style="margin-top:24px"><div class="small">Deposited by ________________</div><div class="small">Bank stamp</div></div>
    <p class="muted tiny" style="margin:12px 0 0">Computer-generated deposit slip. ${cash.length} receipt(s).</p>
  </div>
  <div class="modal-foot"><button class="btn" data-act="close">Close</button><button class="btn primary" data-act="print">${icon('print', 16)} Print</button></div>`, 'wide');
}
const rpCSV = (rows, name) => downloadCSV(name, [['Receipt', 'Date', 'Student', 'Class', 'Mode', 'Amount', 'Status'], ...rows.map(r => [r.no, r.date, student(r.sid)?.name ?? '', student(r.sid)?.sec ?? '', r.mode, r.amount, r.status ?? 'paid'])]);
/** Waive a late fee or a line (from the fee counter). */
export async function waiverPrompt(demandId) {
    const d = S.demands.find(x => x.id === demandId);
    if (!d)
        return;
    const kind = lateFee(d) > 0 ? 'late' : 'full';
    const reason = await ask(kind === 'late' ? `Waive the late fee (${inr(lateFee(d))})?` : `Write off ${esc(d.title)} (${inr(d.amount)})?`, 'The principal approves. The reason is kept with the fee line.', { ok: 'Send for approval', input: 'Reason', required: true });
    if (typeof reason === 'string')
        done(FN.requestWaiver(demandId, kind, reason));
}
export const finActions = {
    dbDate: (_d, el) => { ui.dbDate = el.value; rerender(); },
    rpFrom: (_d, el) => { ui.rpFrom = el.value; rerender(); },
    rpTo: (_d, el) => { ui.rpTo = el.value; rerender(); },
    depositSlip: () => depositSlipModal(),
    rpCollect: () => rpCSV(rpReceipts().filter(valid), 'fee-collection-report.csv'),
    rpCancel: () => rpCSV(rpReceipts().filter(r => !valid(r)), 'cancelled-receipts.csv'),
    rpOnline: () => rpCSV(rpReceipts().filter(r => valid(r) && r.online), 'online-payments.csv'),
    rpDue: () => downloadCSV('payment-due-report.csv', [['Student', 'Class', 'Guardian', 'Phone', 'Fee', 'Due date', 'Amount'], ...S.demands.filter(d => d.status !== 'paid' && d.due < todayISO()).map(d => { const s = student(d.sid); return [s?.name ?? '', s?.sec ?? '', s?.guardian.name ?? '', s?.guardian.phone ?? '', d.title, d.due, d.amount]; })]),
    dbClose: (fd) => done(FN.closeDay(fd.date, Number(fd.counted), fd.note)),
    dbReopen: async (d) => { const r = await ask(`Reopen ${d.d}?`, 'Counter collections are allowed again until it is closed again.', { ok: 'Reopen', input: 'Reason', required: true }); if (typeof r === 'string')
        done(FN.reopenDay(d.d || '', r)); },
    rcCancel: async (d) => { const r = await ask('Cancel this receipt?', 'The principal approves. The receipt stays on record as cancelled and the fees become due again.', { ok: 'Send for approval', danger: true, input: 'Reason', required: true }); if (typeof r === 'string')
        done(FN.requestReceiptCancel(d.id || '', r)); },
    rcBounce: async (d) => { const r = await ask('Mark this cheque as bounced?', `The fees become due again and a bounce charge of ${inr(S.policy.fee.bounceCharge ?? 500)} is added. The parent is told.`, { ok: 'Mark bounced', danger: true, input: 'Bank’s reason', required: true }); if (typeof r === 'string')
        done(FN.markBounced(d.id || '', r)); },
    rcDecide: (d) => done(FN.decideReceiptCancel(d.id || '', d.ok === '1')),
    rcPrint: (d) => { FN.printReceipt(d.id || ''); import('./shared.js').then(m => m.receiptModal(S.receipts.find(r => r.id === d.id))); },
    lgFY: (_d, el) => { ui.lgFY = el.value; rerender(); },
    lgNew: () => voucherModal(),
    lgSave: (fd) => {
        const lines = [0, 1, 2, 3].map(i => ({ acct: fd['a' + i], dr: Number(fd['dr' + i]) || 0, cr: Number(fd['cr' + i]) || 0 })).filter(l => l.acct && (l.dr || l.cr));
        done(FN.createVoucher({ type: fd.type, date: fd.date, narration: fd.narration, ref: fd.ref, lines }), closeModal);
    },
    lgDecide: (d) => done(FN.decideVoucher(d.id || '', d.ok === '1')),
    lgReverse: async (d) => { const r = await ask('Reverse this voucher?', 'A mirror entry is posted; the original stays on record.', { ok: 'Reverse', danger: true, input: 'Reason', required: true }); if (typeof r === 'string')
        done(FN.reverseVoucher(d.id || '', r)); },
    lgAcct: (fd, f) => done(FN.addAccount({ code: fd.code, name: fd.name, group: fd.group }), () => f.reset()),
    lgExport: () => { const fy = ui.lgFY || currentFY(); const [a, b] = fyRange(fy); downloadCSV(`ledger-${fy}.csv`, ledgerCSV(a, b)); },
    stFile: async (_d, el) => {
        const file = el.files?.[0];
        if (!file)
            return;
        const rows = parseCSV(await file.text());
        const [h, ...data] = rows;
        if (!h)
            return toast('Empty file.', 'bad');
        const col = (...names) => h.findIndex(x => names.some(n => x.toLowerCase().replace(/[^a-z]/g, '').includes(n)));
        const iId = col('paymentid', 'entityid', 'transactionid'), iAmt = col('amount', 'credit'), iFee = col('fee', 'commission'), iTax = col('tax', 'gst'), iUtr = col('utr', 'settlementid'), iOn = col('settledat', 'settlementdate', 'date');
        if (iId < 0 || iAmt < 0)
            return toast('Couldn’t find payment ID and amount columns in the file.', 'bad', 6000);
        const num = (v) => Number(String(v ?? '').replace(/[^0-9.]/g, '')) || 0;
        done(FN.reconcileSettlement(data.map(r => ({ paymentId: r[iId].trim(), amount: num(r[iAmt]), fee: num(r[iFee]) + (iTax >= 0 ? num(r[iTax]) : 0), utr: iUtr >= 0 ? r[iUtr] : '', settledOn: iOn >= 0 ? r[iOn] : todayISO() }))));
    },
    stClear: async (d) => { const r = await ask('Mark this settlement line resolved?', 'Say how it was resolved (e.g. refund, payment for another school).', { ok: 'Resolve', input: 'How it was resolved', required: true }); if (typeof r === 'string')
        done(FN.clearUnmatched(d.id || '', r)); },
    wvDecide: (d) => done(FN.decideWaiver(d.id || '', d.ok === '1')),
    wvAsk: (d) => { void waiverPrompt(d.id || ''); },
    holdLift: async (d) => { const r = await ask('Release this report card?', 'The parent and student can see it again even with dues open.', { ok: 'Release', input: 'Reason, e.g. instalment plan agreed', required: true }); if (typeof r === 'string')
        done(FN.overrideHold(d.id || '', r)); },
    rteFile: (fd) => done(FN.fileRteClaim(fd.fy, fd.ref)),
    rteRecv: async (d) => { const r = await ask('Amount received from the state', 'It is posted to the bank against RTE reimbursement income.', { ok: 'Record', input: 'Amount in ₹', required: true }); if (typeof r === 'string')
        done(FN.recordRteReceipt(d.id || '', Number(r.replace(/[^0-9.]/g, '')), todayISO())); },
};
