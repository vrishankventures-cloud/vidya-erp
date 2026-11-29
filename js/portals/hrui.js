import { S, A, SCHOOL, staff, me, can, currentRole, todayISO, monthKey, rupee } from '../store.js';
import { PY, LEAVE_RULES, leaveTypesFor, variance, bankFile, BANK_FORMATS, ptReturn, form24Q, form16, gratuityDue, bonusEstimate, workload, qualificationReport, exitChecks, fnf, taxProjection, ratesOn } from '../payroll.js';
import { icon, esc, chip, kpi, card, empty, toast, toastEvent, rerender, openModal, modalHead, ask, fdateY, ago, downloadCSV, inrK, monthName } from '../ui.js';
import { printDocs } from './docs.js';
import { schoolMark } from '../brand.js';
const done = (r, after) => { if (r.error && !r.ev) {
    toast(esc(r.error), 'bad');
    return;
} if (r.ev)
    toastEvent(r.ev); after?.(); rerender(); };
const tryEv = (f) => { try {
    toastEvent(f());
    rerender();
}
catch (e) {
    toast(esc(e.message), 'bad', 6000);
} };
const fyNow = () => { const d = todayISO(); const y = Number(d.slice(0, 4)); return Number(d.slice(5, 7)) >= 4 ? `${y}-${String((y + 1) % 100).padStart(2, '0')}` : `${y - 1}-${String(y % 100).padStart(2, '0')}`; };
const STEPS = [['draft', 'Run'], ['reviewed', 'HR review'], ['verified', 'Accounts check'], ['locked', 'Principal approval']];
/** The approval chain and files for one month's run, shown under the payroll table. */
export function payrollPanel(m) {
    const p = S.payroll[m];
    if (!p)
        return '';
    const idx = STEPS.findIndex(([k]) => k === p.status);
    const r = currentRole();
    const v = variance(m);
    const bf = p.status === 'locked' ? bankFile(m) : null;
    const action = p.status === 'draft' && can('hrms', 'edit') ? `<button class="btn primary" data-act="pyReview" data-m="${m}">Mark reviewed</button>`
        : p.status === 'reviewed' && (r === 'accountant' || S.session?.portal === 'admin') ? `<button class="btn primary" data-act="pyVerify" data-m="${m}">Verify</button><button class="btn ghost" data-act="pyBack" data-m="${m}">Send back</button>`
            : p.status === 'verified' && (r === 'principal' || S.session?.portal === 'admin') ? `<button class="btn primary" data-act="lockPay" data-m="${m}">${icon('lock', 14)} Approve and lock</button><button class="btn ghost" data-act="pyBack" data-m="${m}">Send back</button>`
                : p.status === 'locked' && can('hrms', 'approve') && !p.reopenReq ? `<button class="btn ghost" data-act="pyReopen" data-m="${m}">Request reopen</button>` : '';
    return `${card(`${icon('check', 16)} Approval${p.rev && p.rev > 1 ? ` · revision ${p.rev}` : ''}`, `<div class="row wrap" style="gap:6px;margin-bottom:10px">${STEPS.map(([k, l], i) => chip(`${i + 1}. ${l}${k === 'reviewed' && p.reviewedBy ? ` · ${p.reviewedBy}` : k === 'verified' && p.verifiedBy ? ` · ${p.verifiedBy}` : k === 'locked' && p.approvedBy ? ` · ${p.approvedBy}` : ''}`, i <= idx ? 'ok' : ''))}</div>
      ${p.note && p.status === 'draft' ? `<div class="notice">${icon('alert', 16)}<div class="small"><b>Sent back:</b> ${esc(p.note)}</div></div>` : ''}
      ${p.reopenReq ? `<div class="notice">${icon('lock', 16)}<div class="small grow"><b>Reopen requested</b> by ${esc(p.reopenReq.by)}: ${esc(p.reopenReq.reason)}</div>${S.session?.portal === 'admin' ? `<button class="btn sm primary" data-act="pyReopenOk" data-m="${m}">Reopen</button><button class="btn sm ghost" data-act="pyReopenNo" data-m="${m}">Refuse</button>` : '<span class="tiny faint">Waiting for the super admin</span>'}</div>` : ''}
      <div class="row wrap">${action}</div>`)}
  ${v.length ? card(`${icon('alert', 16)} Changes over ${S.hrPolicy?.varianceAlertPct}% against last month`, `<div class="table-wrap"><table class="table"><thead><tr><th>Staff</th><th class="num">Last month</th><th class="num">This month</th><th class="num">Change</th></tr></thead><tbody>${v.map(x => `<tr><td class="small">${esc(staff(x.staffId).name)}</td><td class="num">${rupee(x.prev)}</td><td class="num">${rupee(x.now)}</td><td class="num"><b>${x.pct > 0 ? '+' : ''}${x.pct}%</b></td></tr>`).join('')}</tbody></table></div>`) : ''}
  ${p.status === 'locked' ? card(`${icon('download', 16)} Files`, `<div class="row wrap"><select class="input sm" style="width:auto" id="pyBankFmt">${Object.entries(BANK_FORMATS).map(([k, f]) => `<option value="${k}" ${k === S.hrPolicy?.bankFormat ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select><button class="btn sm primary" data-act="pyBank" data-m="${m}">${icon('download', 14)} Bank file</button>
      <button class="btn sm" data-act="pyPt" data-m="${m}">PT return</button><button class="btn sm" data-act="py24q" data-m="${m}">24Q (quarter)</button><span class="tiny faint">ECR and ESI files are under Admin → Government exports.</span></div>
      ${bf?.problems.length ? `<p class="tiny" style="color:var(--bad);margin:8px 0 0">${bf.problems.length} bank detail problem(s): ${esc(bf.problems.slice(0, 3).join('; '))}${bf.problems.length > 3 ? '…' : ''}</p>` : ''}`) : ''}`;
}
export function claimsTab() {
    const claims = (S.claims ?? []).slice().sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.at - a.at);
    const loans = S.staffLoans ?? [];
    return `<div class="grid g-main">
    ${card(`${icon('rupee', 16)} Reimbursement claims`, claims.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Staff</th><th>For</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead><tbody>${claims.map(c => `<tr><td class="small">${esc(staff(c.staffId).name)}<div class="tiny faint">${ago(c.at)} · ${esc(c.doc)}</div></td><td class="small">${esc(c.kind)}${c.note ? `<div class="tiny faint">${esc(c.note)}</div>` : ''}</td><td class="num">${rupee(c.amount)}</td><td>${chip(c.status === 'approved' && c.paidIn ? `Paid ${c.paidIn}` : c.status, c.status === 'approved' ? 'ok' : c.status === 'rejected' ? 'bad' : 'warn')}</td><td class="right">${c.status === 'pending' && can('hrms', 'approve') ? `<button class="btn sm primary" data-act="pyClaim" data-id="${c.id}" data-v="1">Approve</button><button class="btn sm ghost" data-act="pyClaim" data-id="${c.id}" data-v="0">Reject</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('No claims', 'rupee'))}
    ${card(`${icon('briefcase', 16)} Loans and advances`, `${loans.length ? `<div class="list">${loans.map(l => `<div class="item"><div class="grow"><div class="t">${esc(staff(l.staffId).name)} · ${l.kind} ${rupee(l.amount)}</div><div class="s">EMI ${rupee(l.emi)} from ${l.start} · balance ${rupee(l.balance)}</div></div>${chip(l.status, l.status === 'active' ? 'warn' : 'ok')}</div>`).join('')}</div>` : empty('None', 'briefcase')}
      ${can('hrms', 'approve') ? `<form class="stack" data-form="pyLoan" style="margin-top:12px"><div class="form-grid"><label class="field">Staff<select class="input" name="staffId">${S.staff.filter(x => !x.left).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label><label class="field">Kind<select class="input" name="kind"><option>Advance</option><option>Loan</option></select></label><label class="field">Amount<input class="input" type="number" name="amount" min="1" required></label><label class="field">EMI<input class="input" type="number" name="emi" min="1" required></label><label class="field">From month<input class="input" type="month" name="start" value="${monthKey()}" required></label></div><button class="btn sm" style="width:max-content">Grant</button></form>` : ''}`)}
  </div>`;
}
export function taxTab() {
    const fy = fyNow();
    const rows = Object.entries(S.taxDecl ?? {}).flatMap(([sid, y]) => Object.entries(y[fy]?.proofs ?? {}).map(([item, p]) => ({ sid, item, p, amt: y[fy].items[item] })));
    const pend = rows.filter(r => r.p.status === 'submitted');
    return `${card(`${icon('file', 16)} Tax proofs · FY ${fy}`, pend.length ? `<div class="list">${pend.map(r => `<div class="item"><div class="grow"><div class="t">${esc(staff(r.sid).name)} · ${esc(r.item)} ${rupee(r.amt)}</div><div class="s">${esc(r.p.doc)} · ${ago(r.p.at)}</div></div>${can('hrms', 'approve') || can('hrms', 'edit') ? `<button class="btn sm primary" data-act="pyProof" data-id="${r.sid}" data-k="${esc(r.item)}" data-v="1">Verify</button><button class="btn sm ghost" data-act="pyProof" data-id="${r.sid}" data-k="${esc(r.item)}" data-v="0">Reject</button>` : ''}</div>`).join('')}</div>` : empty('No proofs waiting', 'file'))}
  ${card(`${icon('chart', 16)} Projected tax`, `<div class="table-wrap"><table class="table"><thead><tr><th>Staff</th><th>Regime</th><th class="num">Taxable (yr)</th><th class="num">Tax (yr)</th><th></th></tr></thead><tbody>${S.staff.filter(x => !x.left).map(x => {
        const m = monthKey();
        const sl = S.payroll[m]?.slips[x.id];
        const t = taxProjection(x, m, sl?.gross ?? x.basic + x.da + x.hra + x.special, sl?.earnings.Basic ?? x.basic, sl?.earnings.HRA ?? x.hra);
        return `<tr><td class="small">${esc(x.name)}${x.pan ? '' : ' <span class="tiny" style="color:var(--bad)">no PAN</span>'}</td><td>${chip(t.regime === 'old' ? 'Old' : 'New')}</td><td class="num">${inrK(t.taxable)}</td><td class="num">${rupee(t.tax)}</td><td class="right"><button class="btn sm ghost" data-act="pyF16" data-id="${x.id}">Form 16</button></td></tr>`;
    }).join('')}</tbody></table></div>`)}`;
}
export function exitsTab() {
    const list = S.staff.filter(x => x.exit);
    return card(`${icon('door', 16)} Exits`, list.length ? `<div class="list">${list.map(x => {
        const ch = exitChecks(x);
        const e = x.exit;
        const f = e.status === 'settled' ? e.fnf : fnf(x);
        return `<div class="item stack" style="align-items:stretch"><div class="row between"><div><b>${esc(x.name)}</b> <span class="tiny faint">${esc(x.desig)} · last day ${fdateY(e.lastDay)}${e.shortfall ? ` · ${e.shortfall} day(s) short of notice` : ''}</span></div>${chip(e.status === 'settled' ? 'Settled' : 'Serving notice', e.status === 'settled' ? 'ok' : 'warn')}</div>
      <div class="row wrap" style="gap:4px">${ch.map(c => e.clear[c.dept] ? chip(`${c.dept}: cleared`, 'ok') : c.ok && can(c.perm[0], c.perm[1]) && e.status !== 'settled' ? `<button class="btn sm" data-act="pyClear" data-id="${x.id}" data-k="${c.dept}">${icon('check', 12)} ${c.dept}</button>` : chip(`${c.dept}: ${c.ok ? 'to sign off' : c.detail}`, c.ok ? 'warn' : 'bad')).join('')}</div>
      <div class="small">Salary ${rupee(f.salary)} + leave encashment ${rupee(f.encash)} + gratuity ${rupee(f.gratuity)} − notice ${rupee(f.notice)} − loans ${rupee(f.loans)} = <b>${rupee(f.net)}</b></div>
      <div class="row wrap">${e.status !== 'settled' && can('hrms', 'approve') ? `<button class="btn sm primary" data-act="pySettle" data-id="${x.id}">Settle full and final</button>` : ''}${e.status === 'settled' ? `<button class="btn sm" data-act="pyLetters" data-id="${x.id}">${icon('print', 14)} Relieving and experience letters</button>` : ''}</div></div>`;
    }).join('')}</div>` : empty('No resignations', 'door'));
}
export function workloadTab() {
    const q = qualificationReport();
    const teachers = S.staff.filter(x => x.type === 'Teaching' && !x.left);
    return `<div class="grid g3">${kpi('Pupil–teacher ratio', `${q.ptr}:1`, `Norm ${q.ptrNorm}:1`, 'users', q.ptr <= q.ptrNorm ? 'ok' : 'bad')}${kpi('Trained teachers', `${q.trainedPct}%`, 'B.Ed / D.El.Ed / M.Ed on record', 'award', q.trainedPct >= 100 ? 'ok' : 'warn')}${kpi('Subject mismatches', q.mismatches.length, 'Teaching outside their subjects', 'alert', q.mismatches.length ? 'warn' : 'ok')}</div>
  ${card(`${icon('chart', 16)} Workload this month`, `<div class="table-wrap"><table class="table"><thead><tr><th>Teacher</th><th class="num">Periods/wk</th><th class="num">Cover</th><th class="num">Exam duty</th><th class="num">Mark sheets</th><th class="num hide-sm">Gratuity due</th><th class="num hide-sm">Bonus (yr)</th></tr></thead><tbody>
    ${teachers.map(x => { const w = workload(x.id); const g = gratuityDue(x); return `<tr><td class="small">${esc(x.name)}</td><td class="num ${w.periods > w.norm ? 'bad' : ''}">${w.periods}/${w.norm}</td><td class="num">${w.subs}</td><td class="num">${w.duty}</td><td class="num">${w.sheets}</td><td class="num hide-sm small">${g.eligible ? rupee(g.amount) : `${g.years} yr`}</td><td class="num hide-sm small">${bonusEstimate(x) ? rupee(bonusEstimate(x)) : '—'}</td></tr>`; }).join('')}
  </tbody></table></div><p class="tiny faint" style="margin:8px 0 0">Shown as workload, never as a performance score.</p>`)}
  ${q.mismatches.length ? card(`${icon('alert', 16)} Subject–qualification mismatches`, `<div class="list">${q.mismatches.map(mm => `<div class="item"><div class="grow small">${esc(mm.staff)} teaches ${esc(mm.subject)} in ${esc(mm.sec)}</div></div>`).join('')}</div>`) : ''}`;
}
/** Admin portal: payroll reopen requests waiting for the super admin. */
export function reopenRequests() {
    const list = Object.entries(S.payroll).filter(([, p]) => p.reopenReq);
    return card(`${icon('lock', 16)} Payroll reopen requests`, list.length ? `<div class="list">${list.map(([m, p]) => `<div class="item"><div class="grow"><div class="t">${monthName(m)} · revision ${p.rev ?? 1}</div><div class="s">${esc(p.reopenReq.by)}: ${esc(p.reopenReq.reason)} · ${ago(p.reopenReq.at)}</div></div><button class="btn sm primary" data-act="pyReopenOk" data-m="${m}">Reopen</button><button class="btn sm ghost" data-act="pyReopenNo" data-m="${m}">Refuse</button></div>`).join('')}</div>` : empty('No requests', 'lock'));
}
export function hrSettingsTab() {
    const p = S.hrPolicy;
    const r = ratesOn(todayISO());
    const ed = can('hrms', 'approve');
    return `<div class="grid g-main">${card(`${icon('settings', 16)} Payroll settings`, `<form class="stack" data-form="pySettings"><div class="form-grid">
    <label class="field">Notice period (days)<input class="input" type="number" name="noticeDays" value="${p.noticeDays}" ${ed ? '' : 'disabled'}></label><label class="field">Substitution allowance (₹/period)<input class="input" type="number" name="substitutionRate" value="${p.substitutionRate}" ${ed ? '' : 'disabled'}></label>
    <label class="field">Exam duty allowance (₹/paper)<input class="input" type="number" name="examDutyRate" value="${p.examDutyRate}" ${ed ? '' : 'disabled'}></label><label class="field">Variance alert (%)<input class="input" type="number" name="varianceAlertPct" value="${p.varianceAlertPct}" ${ed ? '' : 'disabled'}></label>
    <label class="field">Periods per week (norm)<input class="input" type="number" name="periodNorm" value="${p.periodNorm}" ${ed ? '' : 'disabled'}></label><label class="field">Bank file<select class="input" name="bankFormat" ${ed ? '' : 'disabled'}>${Object.entries(BANK_FORMATS).map(([k, f]) => `<option value="${k}" ${k === p.bankFormat ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label></div>
    <label class="check-row"><input type="checkbox" class="check" name="sandwich" ${p.sandwich ? 'checked' : ''} ${ed ? '' : 'disabled'}> Sandwich rule for earned leave (holidays between leave days count)</label>
    <label class="check-row"><input type="checkbox" class="check" name="metro" ${p.metro ? 'checked' : ''} ${ed ? '' : 'disabled'}> Metro city for HRA exemption (50% of basic)</label>
    ${ed ? '<button class="btn primary" style="width:max-content">Save</button>' : ''}</form>`)}
    ${card(`${icon('lock', 16)} Statutory rates in force`, `<div class="table-wrap"><table class="table"><tbody>
      <tr><td class="small muted">PF</td><td class="small">${r.pf.ee * 100}% employee, ${r.pf.er * 100}% employer (EPS ${(r.pf.eps * 100).toFixed(2)}%), wage ceiling ${rupee(r.pf.ceiling)}, EDLI ${r.pf.edli * 100}%</td></tr>
      <tr><td class="small muted">ESI</td><td class="small">${r.esi.ee * 100}% + ${r.esi.er * 100}% up to ${rupee(r.esi.threshold)} gross; coverage fixed for each six-month period</td></tr>
      <tr><td class="small muted">Professional tax</td><td class="small">${esc(SCHOOL.state)}: ${r.pt[SCHOOL.state] ? r.pt[SCHOOL.state].slabs.map(s => `${s.upTo === Infinity ? 'above' : `up to ${rupee(s.upTo)}`} ${rupee(s.amt)}`).join(', ') : 'no slabs on file for this state'}</td></tr>
      <tr><td class="small muted">Income tax</td><td class="small">New regime standard deduction ${rupee(r.tax.new.std)}, no tax up to ${rupee(r.tax.new.rebateUpTo)} taxable; old regime standard deduction ${rupee(r.tax.old.std)}</td></tr>
      <tr><td class="small muted">Gratuity</td><td class="small">${r.gratuity.days}/${r.gratuity.divisor} × wages × years after ${r.gratuity.years} years (fixed-term: ${r.gratuity.fixedTermYears}); cap ${rupee(r.gratuity.cap)}</td></tr>
    </tbody></table></div><p class="tiny faint" style="margin:8px 0 0">From ${fdateY(r.from)}. ${esc(r.note)} Rates are maintained by the platform team; have them reviewed by a payroll consultant before go-live.</p>`)}</div>`;
}
// ---------- staff self-service ----------
export function selfTax() {
    const st = staff(me());
    const fy = fyNow();
    const d = S.taxDecl?.[me()]?.[fy];
    const reg = d?.regime ?? (st.regime === 'Old' ? 'old' : 'new');
    const items = ['80C', '80D', '80CCD(1B)', 'Home loan interest', 'Rent paid (yearly)'];
    const m = monthKey();
    const sl = S.payroll[m]?.slips[me()];
    const t = taxProjection(st, m, sl?.gross ?? st.basic + st.da + st.hra + st.special, sl?.earnings.Basic ?? st.basic, sl?.earnings.HRA ?? st.hra);
    return `<div class="grid g-main">${card(`${icon('file', 16)} Tax declaration · FY ${fy}`, `<form class="stack" data-form="pyDecl"><input type="hidden" name="fy" value="${fy}">
    <div class="row"><label class="check-row"><input type="radio" name="regime" value="new" ${reg === 'new' ? 'checked' : ''}> New regime</label><label class="check-row"><input type="radio" name="regime" value="old" ${reg === 'old' ? 'checked' : ''}> Old regime</label></div>
    <div class="form-grid">${items.map(k => `<label class="field">${esc(k)}<input class="input" type="number" min="0" name="i:${esc(k)}" value="${d?.items[k] ?? ''}"></label>`).join('')}</div>
    <p class="tiny faint" style="margin:0">Declarations count for TDS now. Under the old regime, upload proofs by ${esc(S.hrPolicy?.proofDeadline.split('-').reverse().join('/') ?? '15/01')}; after that only verified items count.</p>
    <button class="btn primary" style="width:max-content">Save declaration</button></form>
    ${d ? `<div class="list" style="margin-top:12px">${Object.entries(d.items).map(([k, v]) => { const p = d.proofs[k]; return `<div class="item"><div class="grow"><div class="t small">${esc(k)} ${rupee(v)}</div><div class="s">${p ? `${esc(p.doc)} · ${p.status}` : 'No proof yet'}</div></div>${!p || p.status === 'rejected' ? `<label class="btn sm">Upload proof<input type="file" hidden data-change="pyProofUp" data-k="${esc(k)}" data-v="${fy}"></label>` : chip(p.status, p.status === 'verified' ? 'ok' : 'warn')}</div>`; }).join('')}</div>` : ''}`)}
    ${card(`${icon('chart', 16)} Projected tax`, `<dl class="kv"><dt>Regime</dt><dd>${t.regime === 'old' ? 'Old' : 'New'}</dd><dt>Projected income</dt><dd>${rupee(t.annualGross)}</dd>${Object.entries(t.deductions).map(([k, v]) => `<dt>${esc(k)}</dt><dd>− ${rupee(v)}</dd>`).join('')}<dt>Taxable</dt><dd>${rupee(t.taxable)}</dd><dt>Tax for the year</dt><dd><b>${rupee(t.tax)}</b></dd><dt>Deducted so far</dt><dd>${rupee(t.paid)}</dd><dt>TDS per month now</dt><dd>${rupee(t.tds)}</dd></dl>`)}</div>`;
}
export function selfClaims() {
    const st = staff(me());
    const mine = (S.claims ?? []).filter(c => c.staffId === me());
    return `<div class="grid g-main">${card(`${icon('rupee', 16)} Reimbursements`, `<form class="stack" data-form="pyClaimNew"><div class="form-grid"><label class="field">For<select class="input" name="kind"><option>Travel</option><option>Medical</option><option>Training or conference</option><option>Teaching material</option><option>Mobile and internet</option></select></label><label class="field">Amount<input class="input" type="number" min="1" name="amount" required></label><label class="field full">Note<input class="input" name="note"></label><label class="field full">Bill<input class="input" type="file" name="doc" required></label></div><button class="btn primary" style="width:max-content">Claim</button></form>
    ${mine.length ? `<div class="list" style="margin-top:12px">${mine.map(c => `<div class="item"><div class="grow"><div class="t small">${esc(c.kind)} ${rupee(c.amount)}</div><div class="s">${ago(c.at)}${c.paidIn ? ` · paid with ${monthName(c.paidIn)} salary` : ''}</div></div>${chip(c.status, c.status === 'approved' ? 'ok' : c.status === 'rejected' ? 'bad' : 'warn')}</div>`).join('')}</div>` : ''}`)}
    ${card(`${icon('door', 16)} Resignation`, st.exit ? `<p class="small">Last day ${fdateY(st.exit.lastDay)} · ${st.exit.status === 'settled' ? 'settled' : 'serving notice'}</p>${st.exit.status === 'settled' ? `<button class="btn sm" data-act="pyLetters" data-id="${st.id}">${icon('print', 14)} Letters</button>` : ''}` : `<form class="stack" data-form="pyResign"><label class="field">Last working day<input class="input" type="date" name="lastDay" min="${todayISO()}" required></label><label class="field">Reason<input class="input" name="reason" required></label><p class="tiny faint" style="margin:0">Notice period is ${S.hrPolicy?.noticeDays} days. A shorter notice is recovered in the settlement.</p><button class="btn" style="width:max-content">Submit resignation</button></form>`)}</div>`;
}
/** Leave type options for the apply form, with balances. */
export const leaveOptions = (st) => leaveTypesFor(st).map(t => `<option value="${t}">${esc(LEAVE_RULES[t].name)}${st.leave[t] ? ` (${st.leave[t].bal} left)` : t === 'LOP' ? ' (unpaid)' : ''}</option>`).join('');
function letters(st) {
    const head = `<header class="doc-head">${schoolMark(SCHOOL, 48)}<div><h1>${esc(SCHOOL.name)}</h1><p>${esc(SCHOOL.city)}</p></div></header>`;
    const sign = `<footer class="doc-sign"><div><span></span>HR Manager</div><div><span></span>Principal</div></footer>`;
    const from = fdateY(st.joined);
    const to = fdateY(st.left ?? st.exit.lastDay);
    return [`<article class="doc">${head}<h2 class="doc-title">Relieving letter</h2><p>${fdateY(todayISO())}</p><p>This is to confirm that <b>${esc(st.name)}</b>, ${esc(st.desig)}, has been relieved from the services of ${esc(SCHOOL.name)} at the close of working hours on ${to}, after clearing all dues and handing over responsibilities.</p>${sign}</article>`,
        `<article class="doc">${head}<h2 class="doc-title">Experience certificate</h2><p>${fdateY(todayISO())}</p><p>This is to certify that <b>${esc(st.name)}</b> worked with ${esc(SCHOOL.name)} as ${esc(st.desig)} (${esc(st.dept)}) from ${from} to ${to}.${st.subjects.length ? ` They taught ${esc(st.subjects.join(', '))}.` : ''} We wish them well.</p>${sign}</article>`];
}
export const hrActions = {
    pyReview: (d) => done(PY.reviewPayroll(d.m || '')),
    pyVerify: (d) => done(PY.verifyPayroll(d.m || '')),
    pyBack: async (d) => { const r = await ask('Send the payroll back?', 'Say what needs fixing.', { ok: 'Send back', input: 'What to fix', required: true }); if (typeof r === 'string')
        done(PY.sendBack(d.m || '', r)); },
    pyReopen: async (d) => { const r = await ask('Request a reopen?', 'The school super admin decides. The current slips are kept as a revision and the journal is reversed.', { ok: 'Request', input: 'Reason', required: true }); if (typeof r === 'string')
        done(PY.requestReopen(d.m || '', r)); },
    pyReopenOk: (d) => done(PY.decideReopen(d.m || '', true)),
    pyReopenNo: (d) => done(PY.decideReopen(d.m || '', false)),
    pyBank: (d) => { const fmt = document.getElementById('pyBankFmt')?.value; const r = bankFile(d.m || '', fmt); if (r.problems.length) {
        toast(`${r.problems.length} problem(s): ${esc(r.problems.slice(0, 3).join('; '))}. Fix the staff bank details first.`, 'bad', 8000);
        return;
    } downloadCSV(`salary-${fmt}-${d.m}.csv`, r.rows); },
    pyPt: (d) => downloadCSV(`professional-tax-${d.m}.csv`, ptReturn(d.m || '')),
    py24q: (d) => { const m = d.m || monthKey(); const mm = Number(m.slice(5, 7)); const q = (mm >= 4 && mm <= 6 ? 1 : mm <= 9 && mm >= 7 ? 2 : mm >= 10 ? 3 : 4); const fy = mm >= 4 ? `${m.slice(0, 4)}-${String((Number(m.slice(0, 4)) + 1) % 100).padStart(2, '0')}` : `${Number(m.slice(0, 4)) - 1}-${m.slice(2, 4)}`; const r = form24Q(fy, q); if (r.problems.length)
        toast(esc(r.problems.slice(0, 3).join('; ')), 'bad', 7000); downloadCSV(`24Q-${fy}-Q${q}.csv`, r.rows); },
    pyF16: (d) => {
        const st = staff(d.id || '');
        const f = form16(st.id, fyNow());
        openModal(`${modalHead(`Form 16 Part B · ${esc(st.name)}`, `FY ${fyNow()} · ${f.months} month(s) locked · ${f.regime === 'old' ? 'old' : 'new'} regime`)}<dl class="kv"><dt>PAN</dt><dd>${esc(st.pan ?? 'not on record')}</dd><dt>Gross salary</dt><dd>${rupee(f.gross)}</dd>${Object.entries(f.deductions).map(([k, v]) => `<dt>${esc(k)}</dt><dd>− ${rupee(v)}</dd>`).join('')}<dt>Taxable (projected)</dt><dd>${rupee(f.taxable)}</dd><dt>Tax for the year</dt><dd>${rupee(f.tax)}</dd><dt>TDS deducted</dt><dd><b>${rupee(f.tds)}</b></dd></dl><p class="tiny faint">Part A comes from TRACES after the 24Q returns are filed.</p><div class="modal-foot"><button class="btn primary" data-act="close">Close</button></div>`);
    },
    pyClaim: (d) => done(PY.decideClaim(d.id || '', d.v === '1')),
    pyLoan: (fd) => done(PY.grantLoan(fd.staffId, fd.kind, Number(fd.amount), Number(fd.emi), fd.start)),
    pyProof: (d) => done(PY.verifyProof(d.id || '', fyNow(), d.k || '', d.v === '1')),
    pyClear: (d) => done(PY.clearExit(d.id || '', d.k || '')),
    pySettle: async (d) => { const st = staff(d.id || ''); const f = fnf(st); if (await ask(`Settle ${st.name}?`, `Full and final ${rupee(f.net)}. The login closes, timetable gaps are flagged and any staff-ward concession ends.`, { ok: 'Settle', danger: true }))
        done(PY.settleExit(st.id)); },
    pyLetters: (d) => { const st = staff(d.id || ''); if (st.exit?.status === 'settled')
        printDocs(`Letters · ${st.name}`, letters(st)); },
    pySettings: (fd) => {
        const n = (k) => Number(fd[k]);
        done(PY.saveHrPolicy({ noticeDays: n('noticeDays'), substitutionRate: n('substitutionRate'), examDutyRate: n('examDutyRate'), varianceAlertPct: n('varianceAlertPct'), periodNorm: n('periodNorm'), bankFormat: fd.bankFormat, sandwich: !!fd.sandwich, metro: !!fd.metro }));
    },
    pyDecl: (fd) => { const items = {}; Object.entries(fd).filter(([k]) => k.startsWith('i:')).forEach(([k, v]) => { items[k.slice(2)] = Number(v) || 0; }); done(PY.saveDeclaration(fd.fy, fd.regime === 'old' ? 'old' : 'new', items)); },
    pyProofUp: (d, el) => { const f = el.files?.[0]; if (f)
        done(PY.submitProof(d.v || fyNow(), d.k || '', f.name)); },
    pyClaimNew: (fd, f) => { const file = f.querySelector('input[name=doc]')?.files?.[0]; done(PY.claimReimbursement(fd.kind, Number(fd.amount), fd.note, file?.name ?? ''), () => f.reset()); },
    pyResign: async (fd) => { if (await ask('Submit your resignation?', 'HR and the principal are told and clearance starts.', { ok: 'Submit', danger: true }))
        done(PY.resign(me(), fd.lastDay, fd.reason)); },
    lockPay: async (d) => { if (await ask('Approve and lock payroll?', 'Payslips are published, the journal is posted to Finance, and the bank and statutory files are generated.', { ok: 'Approve and lock' }))
        tryEv(() => A.lockPayroll(d.m || '')); },
    runPay: (d) => tryEv(() => A.runPayroll(d.m || '')),
};
