import { S, SCHOOL, can, student, studentsOf, enrolledSections, todayISO, classOfSection } from '../store.js';
import { FN } from '../finance.js';
import { decideRef } from './approvals.js';
import { F, FREQ_LABEL, APPLIES_LABEL, JOIN_LABEL, headAmount, yearPlan, studentPlan, ruleName, feeQuote } from '../fees.js';
import { ui, icon, esc, inr, fdate, ago, chip, card, pageHead, tabs, empty, toast, toastEvent, rerender, openModal, closeModal, modalHead, toggle, avatar } from '../ui.js';
const done = (r, ok) => { if (r.error)
    toast(esc(r.error), 'bad', 6000);
else {
    ok?.();
    toastEvent(r.ev);
} };
const fs = () => S.fees;
const classesInOrder = () => S.classes.slice().sort((a, b) => a.level - b.level);
function amountText(h) {
    if (h.basis === 'tuition') {
        const v = classesInOrder().map(c => c.tuition);
        return v.length ? `${inr(Math.min(...v))}–${inr(Math.max(...v))} by class <a class="tiny" href="#/admin/classes">edit in Classes</a>` : '—';
    }
    if (h.basis === 'class') {
        const v = classesInOrder().map(c => h.byClass?.[c.id] ?? 0);
        return `${inr(Math.min(...v))}–${inr(Math.max(...v))} by class`;
    }
    return inr(h.flat ?? 0);
}
const per = (h) => h.freq === 'instalment' ? ' each instalment' : h.freq === 'annual' ? ' a year' : ' once';
// ---------- Admin → Fee structure ----------
export function feeStructureView() {
    const t = ui.fsTab || 'heads';
    const f = fs();
    const head = pageHead('Fee structure', 'What each class pays, when it is due, and who gets a concession. Changes apply to fees raised from now on; fees already raised are not changed.', tabs('fsTab', [['heads', `Fee heads (${f.heads.filter(h => h.active).length})`], ['schedule', `Instalments (${f.instalments.length})`], ['concessions', 'Concessions'], ['rules', 'Caps & rules'], ['preview', 'Year preview'], ['calc', 'Fee calculator']], t));
    if (t === 'schedule')
        return head + scheduleTab();
    if (t === 'concessions')
        return head + rulesTab();
    if (t === 'preview')
        return head + previewTab();
    if (t === 'rules')
        return head + rulesPolicyTab();
    if (t === 'calc')
        return head + calcTab();
    return `${head}${card(`${icon('rupee', 16)} Fee heads`, `<div class="table-wrap"><table class="table"><thead><tr><th>Fee head</th><th>Charged</th><th class="hide-sm">Who pays</th><th>Amount</th><th>On</th><th></th></tr></thead><tbody>
    ${f.heads.map(h => `<tr><td><b>${esc(h.name)}</b><div class="row wrap" style="gap:4px;margin-top:2px">${h.lateFee ? chip('Late fee', 'warn') : ''}${h.refundable ? chip('Refundable', 'info') : ''}${h.system ? chip('Built in') : ''}</div></td>
      <td class="small">${FREQ_LABEL[h.freq]}${h.freq === 'annual' ? `<div class="tiny faint">billed with ${esc(f.instalments.find(i => i.id === h.billIn)?.name ?? f.instalments[0]?.name ?? '—')}</div>` : ''}</td>
      <td class="small hide-sm">${APPLIES_LABEL[h.appliesTo]}</td><td class="small">${amountText(h)}<span class="faint">${h.basis === 'tuition' ? '' : per(h)}</span></td>
      <td>${toggle(h.active, `data-change="fsActive" data-id="${h.id}" aria-label="${esc(h.name)} on" ${h.system ? 'disabled' : ''}`)}</td>
      <td><button class="btn sm ghost" data-act="fsHead" data-id="${h.id}">Edit</button></td></tr>`).join('')}
  </tbody></table></div>`, `<button class="btn sm primary" data-act="fsHead">${icon('plus', 14)} Add fee head</button>`)}
  <div class="notice" style="margin-top:16px">${icon('info', 16)}<div class="small">Tuition per instalment is set for each class in <a href="#/admin/classes">Classes & sections</a>. Hostel fees are set in the Hostel module. Late fees (${inr(S.policy.fee.lateFeePerDay)} a day, up to ${inr(S.policy.fee.lateFeeCap)}, set under Instalments) apply only to heads marked “Late fee”.</div></div>`;
}
function headModal(id) {
    const f = fs();
    const h = id ? f.heads.find(x => x.id === id) : undefined;
    const v = h ?? { id: '', name: '', freq: 'instalment', appliesTo: 'all', basis: 'flat', flat: 0, active: true };
    const sys = !!h?.system;
    const opts = (map, cur) => Object.keys(map).map(k => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(map[k])}</option>`).join('');
    openModal(`${modalHead(h ? `Edit ${h.name}` : 'Add a fee head', sys ? 'Tuition amounts are set per class in Classes & sections' : 'For example: Books & stationery, Exam fee, Lab fee, Caution deposit')}
  <form class="stack" data-form="fsHeadSave"><input type="hidden" name="id" value="${v.id}">
    <div class="form-grid">
      <label class="field full">Name<input class="input" name="name" value="${esc(v.name)}" required maxlength="60" placeholder="e.g. Books & stationery"></label>
      ${sys ? '' : `<label class="field">Charged<select class="input" name="freq" data-change="fsFreq">${opts(FREQ_LABEL, v.freq)}</select></label>
      <label class="field">Who pays<select class="input" name="appliesTo">${opts(APPLIES_LABEL, v.appliesTo)}</select></label>
      <label class="field full" id="fsBill" ${v.freq === 'annual' ? '' : 'hidden'}>Bill it with<select class="input" name="billIn">${f.instalments.map(i => `<option value="${i.id}" ${i.id === v.billIn ? 'selected' : ''}>${esc(i.name)} · due ${fdate(i.due)}</option>`).join('')}</select></label>
      <label class="field">Amount<select class="input" name="basis" data-change="fsBasis"><option value="flat" ${v.basis !== 'class' ? 'selected' : ''}>Same for every class</option><option value="class" ${v.basis === 'class' ? 'selected' : ''}>Different for each class</option></select></label>
      <label class="field" id="fsFlat" ${v.basis === 'class' ? 'hidden' : ''}>Amount (₹)<input class="input" type="number" name="flat" min="0" step="50" value="${v.flat ?? 0}"></label>`}
    </div>
    ${sys ? '' : `<div id="fsByClass" ${v.basis === 'class' ? '' : 'hidden'}><div class="tiny faint" style="margin-bottom:8px">Amount per class (₹). Leave ₹0 where it doesn’t apply.</div><div class="form-grid">${classesInOrder().map(c => `<label class="field">${esc(c.name)}<input class="input" type="number" min="0" step="50" name="c_${c.id}" value="${v.byClass?.[c.id] ?? 0}"></label>`).join('')}</div></div>`}
    <div class="form-grid">
      <label class="field">Ledger account<select class="input" name="account"><option value="">Automatic (by name)</option>${(S.fin?.accounts ?? []).filter(a => a.group === 'income' || a.group === 'liability').map(a => `<option value="${a.code}" ${v.account === a.code ? 'selected' : ''}>${a.code} ${esc(a.name)}</option>`).join('')}</select></label>
      ${sys ? '' : `<label class="field">GST (%)<input class="input" type="number" min="0" max="28" step="0.5" name="gst" value="${v.gst ?? 0}"><span class="tiny faint">0 for exempt education services. The amount includes GST.</span></label>`}
    </div>
    <label class="check-row"><input type="checkbox" class="check" name="lateFee" value="1" ${v.lateFee ? 'checked' : ''}> Charge a late fee when it is overdue</label>
    ${sys ? '' : `<label class="check-row"><input type="checkbox" class="check" name="refundable" value="1" ${v.refundable ? 'checked' : ''}> Refundable (e.g. a deposit returned when the student leaves)</label>`}
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('check', 16)} Save</button></div>
  </form>`, sys ? '' : 'wide');
}
function scheduleTab() {
    const f = fs();
    const draft = ui.fsInst ?? f.instalments.map(i => ({ ...i }));
    const today = todayISO();
    const pending = (id) => f.raised.includes(id);
    return `<div class="grid g-main">
  ${card(`${icon('calendar', 16)} Instalments`, `<form class="stack" data-form="fsInstSave">
    <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Due date</th><th></th></tr></thead><tbody>
    ${draft.map((i, n) => `<tr><td><input type="hidden" name="id_${n}" value="${i.id ?? ''}"><input class="input sm" name="name_${n}" value="${esc(i.name)}" required maxlength="30" ${i.id && pending(i.id) ? 'readonly title="Already raised"' : ''}></td>
      <td><input class="input sm" type="date" name="due_${n}" value="${i.due}" required></td>
      <td>${i.id && pending(i.id) ? chip('Raised', 'ok') : `<button type="button" class="btn sm ghost" data-act="fsInstDel" data-n="${n}" ${draft.length < 2 ? 'disabled' : ''}>Remove</button>`}</td></tr>`).join('')}
    </tbody></table></div>
    <input type="hidden" name="count" value="${draft.length}">
    <button type="button" class="btn sm" data-act="fsInstAdd" style="width:max-content" ${draft.length >= 12 ? 'disabled' : ''}>${icon('plus', 14)} Add instalment</button>
    <h4 class="small muted" style="margin:8px 0 0">STUDENTS WHO JOIN MID-YEAR</h4>
    ${Object.keys(JOIN_LABEL).map(k => `<label class="check-row"><input type="radio" name="joinRule" value="${k}" ${f.joinRule === k ? 'checked' : ''}> ${esc(JOIN_LABEL[k])}</label>`).join('')}
    <h4 class="small muted" style="margin:8px 0 0">LATE FEE</h4>
    <div class="form-grid"><label class="field">Per day overdue (₹)<input class="input" type="number" name="lateDay" min="0" max="1000" value="${S.policy.fee.lateFeePerDay}"></label><label class="field">Most per instalment (₹)<input class="input" type="number" name="lateCap" min="0" max="100000" value="${S.policy.fee.lateFeeCap}"></label></div>
    <p class="tiny faint" style="margin:0">Charged only on fee heads marked “Late fee”. Set ₹0 for no late fee.</p>
    <p class="tiny faint" style="margin:0">Students imported from a spreadsheet are treated as existing students: they pay only the instalments still to come and no admission fee.</p>
    <div class="row"><button class="btn primary">${icon('check', 16)} Save schedule</button>${ui.fsInst ? `<button type="button" class="btn ghost" data-act="fsInstReset">Discard changes</button>` : ''}</div>
  </form>`)}
  ${raiseCard(today)}</div>`;
}
/** Raise an instalment for every student (Admin and the accounts office). */
function raiseCard(today = todayISO()) {
    const f = fs();
    const active = S.students.filter(s => !s.left).length;
    return card(`${icon('send', 16)} Raise fees for all students`, `<p class="small muted" style="margin:0 0 12px">Creates each instalment’s fee lines for all ${active} students, with approved concessions applied. Safe to repeat — nobody is charged twice.</p>
    <div class="list">${f.instalments.map(i => `<div class="item"><div class="grow"><div class="t small">${esc(i.name)} · due ${fdate(i.due)}</div><div class="s">${f.raised.includes(i.id) ? 'Raised' : i.due < today ? 'Due date passed — not raised yet' : 'Not raised yet'}</div></div>
      <button class="btn sm ${f.raised.includes(i.id) ? 'ghost' : 'primary'}" data-act="fsRaise" data-id="${i.id}">${f.raised.includes(i.id) ? 'Raise for new students' : 'Raise'}</button></div>`).join('')}</div>`);
}
function rulesTab() {
    const f = fs();
    return `${card(`${icon('heart', 16)} Concession types`, `<div class="table-wrap"><table class="table"><thead><tr><th>Concession</th><th class="num">Off</th><th>On</th><th class="hide-sm">Proof needed</th><th class="num">Students</th><th></th></tr></thead><tbody>
    ${f.rules.map(r => `<tr><td><b>${esc(r.name)}</b>${r.active ? '' : ' ' + chip('Off')}</td><td class="num">${r.amount ? inr(r.amount) : `${r.pct}%`}</td><td class="small">${r.heads.map(id => esc(f.heads.find(h => h.id === id)?.name ?? '—')).join(', ')}</td><td class="small hide-sm">${esc(r.proof || '—')}</td>
      <td class="num">${f.concessions.filter(c => c.ruleId === r.id && c.status === 'approved').length}</td><td><button class="btn sm ghost" data-act="fsRule" data-id="${r.id}">Edit</button></td></tr>`).join('')}
  </tbody></table></div>`, `<button class="btn sm primary" data-act="fsRule">${icon('plus', 14)} Add concession type</button>`)}
  <p class="tiny faint">The accounts office requests a concession for a student in School → Fees → Concessions, and the principal approves it. Approval lowers that student’s unpaid fees; paid receipts never change. Concessions on the same head add up, to at most 100%.</p>`;
}
function ruleModal(id) {
    const f = fs();
    const r = id ? f.rules.find(x => x.id === id) : undefined;
    openModal(`${modalHead(r ? `Edit ${r.name}` : 'Add a concession type', 'A percentage off the fee heads you pick')}
  <form class="stack" data-form="fsRuleSave"><input type="hidden" name="id" value="${r?.id ?? ''}">
    <div class="form-grid"><label class="field">Name<input class="input" name="name" value="${esc(r?.name ?? '')}" required maxlength="50" placeholder="e.g. Single parent"></label>
      <label class="field">Percentage off<input class="input" type="number" name="pct" min="0" max="100" value="${r?.amount ? 0 : r?.pct ?? 10}"></label>
      <label class="field">…or a fixed ₹ off each charge<input class="input" type="number" name="amount" min="0" step="100" value="${r?.amount ?? 0}"><span class="tiny faint">Leave 0 to use the percentage.</span></label>
      <label class="field full">Proof needed<input class="input" name="proof" value="${esc(r?.proof ?? '')}" maxlength="120" placeholder="e.g. Death certificate or court order"></label></div>
    <div class="field">Applies to<div class="check-grid">${f.heads.map(h => `<label class="check-row"><input type="checkbox" class="check" name="heads" value="${h.id}" ${r?.heads.includes(h.id) ? 'checked' : ''}> ${esc(h.name)}</label>`).join('')}</div></div>
    <label class="check-row"><input type="checkbox" class="check" name="active" value="1" ${r?.active ?? true ? 'checked' : ''}> Available to grant</label>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('check', 16)} Save</button></div>
  </form>`);
}
/** Approved fee caps per class, the state RTE rate, report-card holds and the cheque bounce charge. */
function rulesPolicyTab() {
    const caps = fs().caps ?? {};
    const h = S.policy.fee.holds ?? { reportCard: false, overdueDays: 45 };
    return `<div class="grid g-main">
  ${card(`${icon('shield', 16)} Approved fee caps`, `<p class="small muted" style="margin:0 0 12px">Where a fee regulation committee or the state approves a ceiling, record it here. Any fee change that would make a class's full-year charge (new admission, with bus) exceed it is refused.</p>
    <div class="table-wrap"><table class="table"><thead><tr><th>Class</th><th class="num">Charged a year</th><th class="num">Approved cap</th><th class="hide-sm">Order</th></tr></thead><tbody>
    ${classesInOrder().map(c => {
        const total = yearPlan(c.id, { isNew: true, transport: true }).reduce((a, r) => a + r.total, 0);
        const cap = caps[c.id];
        return `<tr><td class="small">${esc(c.name)}</td><td class="num">${inr(total)}</td><td class="num">${cap ? inr(cap.annual) : '—'}</td><td class="small hide-sm">${cap ? `${esc(cap.order)} · ${fdate(cap.date)}` : ''}</td></tr>`;
    }).join('')}
    </tbody></table></div>
    <form class="row wrap" data-form="capSave" style="margin-top:12px"><select class="input" name="cls" style="width:auto">${classesInOrder().map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select><input class="input" type="number" name="annual" min="0" placeholder="Annual cap ₹ (0 removes)" style="width:180px" required><input class="input grow" name="order" placeholder="Approval order no."><input class="input" type="date" name="date" style="width:auto"><button class="btn sm primary">Save cap</button></form>`)}
  <div class="stack-lg">
  ${card(`${icon('lock', 16)} Report-card hold and cheque bounces`, `<form class="stack" data-form="finPolSave">
    <label class="check-row">${toggle(h.reportCard, 'name="holdOn"')} Hold report cards when fees are long overdue</label>
    <label class="field">Overdue for more than (days)<input class="input" type="number" name="overdueDays" min="1" max="365" value="${h.overdueDays}"></label>
    <label class="field">Cheque bounce charge (₹)<input class="input" type="number" name="bounce" min="0" max="5000" value="${S.policy.fee.bounceCharge ?? 500}"></label>
    <p class="tiny faint" style="margin:0">The principal can release any held report card. Students and parents see why it is held and how to pay.</p>
    <button class="btn primary sm" style="width:max-content">Save</button></form>`)}
  ${card(`${icon('heart', 16)} RTE reimbursement rate`, `<form class="row wrap" data-form="rteRate"><input class="input grow" type="number" name="rate" min="0" value="${fs().rteRate ?? ''}" placeholder="₹ per child per year (state notified)"><button class="btn sm primary">Save</button></form><p class="tiny faint" style="margin:8px 0 0">Used to file the yearly claim under School → Fees → Collections.</p>`)}
  </div></div>`;
}
function previewTab() {
    const cls = classesInOrder();
    const cid = ui.fsPrevClass || cls[0]?.id || '';
    const isNew = ui.fsPrevNew !== false;
    const transport = !!ui.fsPrevBus;
    const plan = yearPlan(cid, { isNew, transport });
    const total = plan.reduce((a, r) => a + r.total, 0);
    return card(`${icon('chart', 16)} What a student pays in a year`, `<div class="row wrap" style="margin-bottom:12px">
      <select class="input" style="width:auto" data-change="fsPrev" data-k="fsPrevClass" aria-label="Class">${cls.map(c => `<option value="${c.id}" ${c.id === cid ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <label class="check-row">${toggle(isNew, 'data-change="fsPrev" data-k="fsPrevNew"')} New admission</label><label class="check-row">${toggle(transport, 'data-change="fsPrev" data-k="fsPrevBus"')} Uses the school bus</label></div>
    ${plan.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Fee heads</th><th class="num">Amount</th></tr></thead><tbody>
      ${plan.map(r => `<tr><td class="small"><b>${esc(r.inst.replace(/due (\d{4}-\d{2}-\d{2})/, (_m, d) => `due ${fdate(d)}`))}</b></td><td class="small">${r.lines.map(l => `${esc(l.head)} ${inr(l.amount)}`).join(' · ')}</td><td class="num"><b>${inr(r.total)}</b></td></tr>`).join('')}
      <tr><td colspan="2"><b>Total for the year</b></td><td class="num"><b>${inr(total)}</b></td></tr></tbody></table></div>
      <p class="tiny faint" style="margin:8px 0 0">Before concessions and late fees. A student joining mid-year pays less: ${esc(JOIN_LABEL[fs().joinRule].toLowerCase())}.</p>` : empty('Nothing is charged for this class yet', 'rupee')}`);
}
/** Fee calculator: a pro-rated quote for a new admission by programme, admission date and concession. */
function calcTab() {
    const cls = classesInOrder();
    const cid = ui.calcClass || cls[0]?.id || '';
    const join = ui.calcDate || todayISO();
    const bus = !!ui.calcBus;
    const concId = ui.calcConc || '';
    const rules = fs().rules.filter(r => r.active);
    const q = feeQuote(cid, { joinDate: join, transport: bus, concessionId: concId || undefined });
    const cname = cls.find(c => c.id === cid)?.name ?? '';
    return card(`${icon('rupee', 16)} Fee calculator`, `
    <p class="small muted" style="margin:0 0 14px">A quote for a new admission. Pick the programme, the admission date and any concession — mid-year admissions are pro-rated automatically (${esc(JOIN_LABEL[fs().joinRule].toLowerCase())}).</p>
    <div class="form-grid" style="margin-bottom:14px">
      <label class="field">Programme / class<select class="input" data-change="calcSet" data-k="calcClass">${cls.map(c => `<option value="${c.id}" ${c.id === cid ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="field">Admission date<input class="input" type="date" data-change="calcSet" data-k="calcDate" value="${esc(join)}"></label>
      <label class="field">Concession<select class="input" data-change="calcSet" data-k="calcConc"><option value="">None</option>${rules.map(r => `<option value="${r.id}" ${r.id === concId ? 'selected' : ''}>${esc(r.name)} — ${r.amount ? inr(r.amount) : r.pct + '%'}</option>`).join('')}</select></label>
      <label class="check-row" style="align-self:end">${toggle(bus, 'data-change="calcSet" data-k="calcBus"')} Uses the school bus</label>
    </div>
    ${q.rows.length ? `<div class="print-area"><div style="margin-bottom:8px"><b>${esc(SCHOOL.name)}</b> · fee quote — ${esc(cname)}, admission ${fdate(join)}${bus ? ' · with bus' : ''}</div>
      <div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Fee heads</th><th class="num">Amount</th></tr></thead><tbody>
      ${q.rows.map(r => `<tr><td class="small"><b>${esc(r.label)}</b>${r.due ? `<div class="tiny faint">due ${fdate(r.due)}</div>` : ''}</td>
        <td class="small">${r.lines.map(l => `${esc(l.head)} ${inr(l.net)}${l.off ? ` <span class="tiny faint">(−${inr(l.off)})</span>` : ''}`).join(' · ')}</td>
        <td class="num"><b>${inr(r.total)}</b></td></tr>`).join('')}
      <tr><td colspan="2"><b>Total payable for the year</b>${q.saved ? `<div class="tiny faint">${inr(q.gross)} before ${esc(q.concession || 'concession')} · ${inr(q.saved)} off</div>` : ''}</td><td class="num"><b>${inr(q.total)}</b></td></tr>
      </tbody></table></div><p class="tiny faint" style="margin:8px 0 0">Indicative quote before late fees. Issued ${fdate(todayISO())}.</p></div>
      <div class="row" style="margin-top:12px"><button class="btn sm" data-act="print">${icon('print', 16)} Print / share quote</button></div>`
        : empty('Nothing is charged for this programme yet', 'rupee')}`);
}
// ---------- per-student breakup ----------
export function feeBreakup(sid) {
    const plan = studentPlan(sid);
    if (!plan.length)
        return empty('No fees raised yet', 'rupee');
    const total = plan.reduce((a, g) => a + g.total, 0);
    const paid = plan.reduce((a, g) => a + g.paid, 0);
    const saved = S.demands.filter(d => d.sid === sid).reduce((a, d) => a + (d.concession ?? 0), 0);
    const conc = (S.fees?.concessions ?? []).filter(c => c.sid === sid && c.status === 'approved');
    return `${conc.length ? `<div class="row wrap" style="margin-bottom:10px">${conc.map(c => chip(`${esc(ruleName(c.ruleId))} concession`, 'ok')).join('')}</div>` : ''}
  <div class="table-wrap"><table class="table"><thead><tr><th>Instalment</th><th>Fee head</th><th class="hide-sm">Due</th><th class="num">Amount</th><th>Status</th></tr></thead><tbody>
  ${plan.map(g => g.lines.map((d, i) => `<tr><td class="small">${i === 0 ? `<b>${esc(g.q)}</b>` : ''}</td><td class="small">${esc(d.head)}${d.concession ? `<div class="tiny faint">${inr(d.gross ?? 0)} less ${inr(d.concession)} concession</div>` : ''}</td><td class="small hide-sm">${fdate(d.due)}</td><td class="num">${inr(d.amount)}</td><td>${d.status === 'paid' ? chip('Paid', 'ok') : d.due < todayISO() ? chip('Overdue', 'bad') : chip('Due')}</td></tr>`).join('')).join('')}
  <tr><td colspan="3"><b>Year total</b><div class="tiny faint">${inr(paid)} paid · ${inr(total - paid)} to pay${saved ? ` · includes ${inr(saved)} off in concessions` : ''}</div></td><td class="num"><b>${inr(total)}</b></td><td></td></tr></tbody></table></div>`;
}
export const breakupModal = (sid) => openModal(`${modalHead('Fee breakup', `${esc(student(sid).name)} · ${esc(student(sid).sec)}`)}${feeBreakup(sid)}<div class="modal-foot"><button class="btn" data-act="close">Close</button></div>`, 'wide');
// ---------- School → Fees: concessions & instalments ----------
export function concessionsTab() {
    const f = fs();
    const rules = f.rules.filter(r => r.active);
    const canReq = can('fees', 'create');
    const canApprove = can('fees', 'approve');
    const pending = f.concessions.filter(c => c.status === 'requested');
    const granted = f.concessions.filter(c => c.status === 'approved');
    const sib = (sid) => { const s = student(sid); return S.students.some(x => x.id !== sid && x.parentId === s.parentId && !x.left); };
    const row = (c, actions) => { const s = student(c.sid); const r = f.rules.find(x => x.id === c.ruleId); return `<div class="item">${avatar(s.name, 32)}<div class="grow"><div class="t small">${esc(s.name)} · ${esc(s.sec)} — <b>${esc(r?.name ?? '')} ${r?.pct ?? ''}%</b></div><div class="s">${esc(c.note || r?.proof || '')} · ${esc(c.requestedBy)} · ${ago(c.at)}${c.saved ? ` · saved ${inr(c.saved)}` : ''}</div></div>${actions}</div>`; };
    return `<div class="grid g-main">
    <div class="stack-lg">
    ${card(`${icon('clock', 16)} Waiting for approval (${pending.length})`, pending.length ? `<div class="list">${pending.map(c => row(c, canApprove ? `<button class="btn sm primary" data-act="fsDecide" data-id="${c.id}" data-ok="1">Approve</button><button class="btn sm ghost" data-act="fsDecide" data-id="${c.id}" data-ok="0">Reject</button>` : chip('Pending', 'warn'))).join('')}</div>` : empty('No requests waiting', 'check'))}
    ${card(`${icon('check', 16)} Granted (${granted.length})`, granted.length ? `<div class="list">${granted.map(c => row(c, canApprove ? `<button class="btn sm ghost" data-act="fsRevoke" data-id="${c.id}">Withdraw</button>` : '')).join('')}</div>` : empty('No concessions granted yet', 'heart'))}
    </div>
    ${canReq ? card(`${icon('plus', 16)} Request a concession`, rules.length ? `<form class="stack" data-form="fsConcReq">
      <label class="field">Student<select class="input" name="sid" required><option value="">Choose…</option>${enrolledSections().map(sec => `<optgroup label="${sec}">${studentsOf(sec).map(s => `<option value="${s.id}">${esc(s.name)}${sib(s.id) ? ' · has a sibling here' : ''}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <label class="field">Concession<select class="input" name="ruleId">${rules.map(r => `<option value="${r.id}">${esc(r.name)} — ${r.pct}% off</option>`).join('')}</select></label>
      <label class="field">Note and proof seen<input class="input" name="note" maxlength="200" placeholder="e.g. Elder sister Diya in 6A"></label>
      <div class="form-grid"><label class="field">Valid from<input class="input" type="date" name="from"></label><label class="field">Valid until<input class="input" type="date" name="to"></label></div>
      <button class="btn primary" style="width:max-content">${icon('send', 16)} Send for approval</button>
      <p class="tiny faint" style="margin:0">The principal approves. The person who requests can’t approve their own request.</p></form>` : empty('No concession types are switched on. The school admin sets them up in Admin → Fee structure.', 'heart')) : ''}
  </div>
  ${canReq ? raiseCard() : ''}`;
}
/** Estimate shown on the enrolment form as the class is chosen. */
export function enrolEstimate(secValue) {
    const classId = secValue.startsWith('new:') ? secValue.split(':')[1] : classOfSection(secValue)?.id;
    if (!classId)
        return 'Choose a class to see the fees.';
    const plan = yearPlan(classId, { isNew: true, transport: false });
    const join = plan.find(r => r.inst === 'At joining')?.total ?? 0;
    const year = plan.reduce((a, r) => a + r.total, 0);
    return `Full year for a new admission: <b>${inr(year)}</b>${join ? ` (incl. ${inr(join)} at joining)` : ''}. Mid-year joiners pay less — the actual amounts are shown after enrolment.`;
}
export const feeActions = {
    fsHead: (d) => headModal(d.id || undefined),
    fsFreq: (_d, el) => { el.form?.querySelector('#fsBill')?.toggleAttribute('hidden', el.value !== 'annual'); },
    fsBasis: (_d, el) => { const f = el.form; f?.querySelector('#fsFlat')?.toggleAttribute('hidden', el.value === 'class'); f?.querySelector('#fsByClass')?.toggleAttribute('hidden', el.value !== 'class'); },
    fsHeadSave: (fd) => {
        const byClass = {};
        S.classes.forEach(c => { if (fd['c_' + c.id] !== undefined)
            byClass[c.id] = Number(fd['c_' + c.id]) || 0; });
        done(F.saveFeeHead({ id: fd.id || undefined, name: fd.name, freq: fd.freq, appliesTo: fd.appliesTo, billIn: fd.billIn, basis: fd.basis, flat: Number(fd.flat) || 0, byClass, lateFee: fd.lateFee === '1', refundable: fd.refundable === '1', account: fd.account || undefined, gst: Number(fd.gst) || 0 }), closeModal);
    },
    fsActive: (d, el) => done(F.setFeeHeadActive(d.id || '', el.checked)),
    fsInstAdd: () => { const cur = ui.fsInst ?? fs().instalments.map(i => ({ ...i })); readDraft(cur); cur.push({ name: `Instalment ${cur.length + 1}`, due: cur.at(-1)?.due ?? todayISO() }); ui.fsInst = cur; rerender(); },
    fsInstDel: (d) => { const cur = ui.fsInst ?? fs().instalments.map(i => ({ ...i })); readDraft(cur); cur.splice(Number(d.n), 1); ui.fsInst = cur; rerender(); },
    fsInstReset: () => { ui.fsInst = undefined; rerender(); },
    fsInstSave: (fd) => {
        const n = Number(fd.count) || 0;
        const list = Array.from({ length: n }, (_, i) => ({ id: fd['id_' + i] || undefined, name: fd['name_' + i], due: fd['due_' + i] }));
        done(F.saveInstalments(list, fd.joinRule, { perDay: Number(fd.lateDay) || 0, cap: Number(fd.lateCap) || 0 }), () => { ui.fsInst = undefined; });
    },
    fsRaise: (d) => done(F.raiseInstalment(d.id || '')),
    fsRule: (d) => ruleModal(d.id || undefined),
    fsRuleSave: (fd) => done(F.saveConcessionRule({ id: fd.id || undefined, name: fd.name, pct: Number(fd.pct), amount: Number(fd.amount) || undefined, heads: [].concat(fd.heads || []), proof: fd.proof, active: fd.active === '1' }), closeModal),
    fsPrev: (d, el) => { if (d.k)
        ui[d.k] = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value; rerender(); },
    calcSet: (d, el) => { if (d.k)
        ui[d.k] = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value; rerender(); },
    fsConcReq: (fd, f) => { if (!fd.sid)
        return toast('Choose a student.', 'bad'); done(F.requestConcession(fd.sid, fd.ruleId, fd.note || '', fd.from || undefined, fd.to || undefined), () => f.reset()); },
    fsDecide: (d) => decideRef(d.id || '', d.ok === '1'),
    fsRevoke: (d) => done(F.revokeConcession(d.id || '')),
    fsBreakup: (d) => breakupModal(d.id || ''),
    capSave: (fd) => done(F.setFeeCap(fd.cls, Number(fd.annual) || 0, fd.order, fd.date)),
    finPolSave: (fd) => done(FN.setFinancePolicy({ holds: { reportCard: fd.holdOn === 'on', overdueDays: Number(fd.overdueDays) || 45 }, bounceCharge: Number(fd.bounce) || 0 })),
    rteRate: (fd) => done(F.setRteRate(Number(fd.rate))),
};
/** Keeps what was typed in the instalment rows when one is added or removed. */
function readDraft(cur) {
    const f = document.querySelector('form[data-form=fsInstSave]');
    if (!f)
        return;
    cur.forEach((x, i) => { const n = f.querySelector(`[name=name_${i}]`); const d = f.querySelector(`[name=due_${i}]`); if (n)
        x.name = n.value; if (d)
        x.due = d.value; });
}
export { headAmount };
