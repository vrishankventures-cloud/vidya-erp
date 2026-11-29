import { S, AY, student, classOfSection, can, me, duesOf, rupee } from '../store.js';
import { PR, DECISION_LABEL, nextAyOf, alumni, yearResult } from '../promotion.js';
import { CERT_LABEL } from '../ops.js';
import { ui, icon, esc, chip, kpi, card, pageHead, tabs, empty, toast, toastEvent, rerender, openModal, modalHead, ask, fdateY, ago, avatar } from '../ui.js';
const done = (r, after) => { if (r.error && !r.ev) {
    toast(esc(r.error), 'bad');
    return;
} if (r.ev)
    toastEvent(r.ev); after?.(); rerender(); };
const TONE = { promote: 'ok', detain: 'bad', conditional: 'warn', graduate: 'accent' };
const dec = (p, sid) => p.rows[sid].final ?? p.rows[sid].proposal;
const secsOf = (p) => [...new Set(Object.keys(p.rows).map(id => student(id)?.sec).filter(Boolean))].sort((a, b) => (classOfSection(a)?.level ?? 0) - (classOfSection(b)?.level ?? 0) || a.localeCompare(b));
// ---------- School portal → Year-end & alumni ----------
export function yearEndView() {
    const t = ui.yeTab || 'promotion';
    const openRefunds = (S.refunds || []).filter(r => r.status === 'open').length;
    return `${pageHead('Year-end & alumni', `Promotion to ${nextAyOf(AY)}, students who have left, and deposit refunds.`, tabs('yeTab', [['promotion', 'Promotion'], ['alumni', `Alumni (${alumni().length})`], ['refunds', `Refunds${openRefunds ? ` (${openRefunds})` : ''}`]], t))}
  ${t === 'promotion' ? promotionTab() : t === 'alumni' ? alumniTab() : refundsTab()}`;
}
function promotionTab() {
    const p = S.promotion;
    const approve = can('academics', 'approve');
    if (!p) {
        const d = S.detention;
        const last = S.promotionHistory?.[0];
        return `<div class="grid g-main">
      ${card(`${icon('award', 16)} Year-end promotion · ${AY} → ${nextAyOf(AY)}`, `<p class="small muted" style="margin:0 0 12px">The system proposes a result for every student from locked marks, the board pack’s pass rules and attendance. Class teachers confirm their sections, then the principal runs it: new sections and roll numbers, arrears carried forward, next year’s fee plans, the timetable and marks archived, and UDISE+ progression recorded. Pending fees never hold back a promotion.</p>
        ${approve ? `<button class="btn primary" data-act="yeStart">${icon('zap', 16)} Start the year-end run</button>` : '<p class="tiny faint">The principal or coordinator starts the run.</p>'}`)}
      ${card(`${icon('settings', 16)} Detention rule`, `<form class="stack" data-form="yeDetention"><p class="small muted" style="margin:0">Under the RTE Act (s.16, amended 2019) no child is held back in Classes 1–8, except that a state may allow detention in Class 5 and Class 8 after a re-exam within two months. Set this to your state’s notification.</p>
        <label class="check-row"><input type="checkbox" class="check" name="on" ${d.on ? 'checked' : ''} ${approve ? '' : 'disabled'}> Detention allowed after a re-exam</label>
        <div class="row">${[5, 8].map(n => `<label class="check-row"><input type="checkbox" class="check" name="classes" value="${n}" ${d.classes.includes(n) ? 'checked' : ''} ${approve ? '' : 'disabled'}> Class ${n}</label>`).join('')}</div>
        ${approve ? `<button class="btn sm">${icon('check', 14)} Save</button>` : ''}</form>`)}
    </div>
    ${last?.done ? card(`${icon('clock', 16)} Last run · ${last.from} → ${last.to}`, `<div class="row wrap">${chip(`${last.done.promoted} promoted`, 'ok')}${chip(`${last.done.detained} detained`, last.done.detained ? 'bad' : '')}${chip(`${last.done.graduated} passed out`, 'accent')}${chip(`${rupee(last.done.arrears)} arrears carried`, 'warn')}${last.done.sectionsAdded.length ? chip(`New: ${last.done.sectionsAdded.join(', ')}`, 'info') : ''}</div><p class="tiny faint" style="margin:8px 0 0">Run by ${esc(last.done.by)} ${ago(last.done.at)}.</p>`) : ''}`;
    }
    const secs = secsOf(p);
    const confirmed = secs.filter(x => p.confirmed[x]).length;
    const n = (d) => Object.keys(p.rows).filter(id => dec(p, id) === d).length;
    const pick = secs.includes(ui.yeSec) ? ui.yeSec : secs.find(x => !p.confirmed[x]) || secs[0];
    return `<div class="grid g4">${kpi('Promote', n('promote'), `to ${p.to}`, 'checkCircle', 'ok')}${kpi('Re-exam', n('conditional'), 'Decide after the re-exam', 'clock', n('conditional') ? 'warn' : 'ok')}${kpi('Detain', n('detain'), 'Repeat the class', 'alert', n('detain') ? 'bad' : '')}${kpi('Passed out', n('graduate'), 'Move to alumni', 'award', 'accent')}</div>
  <div class="grid g-main">
    ${card(`${icon('layers', 16)} Sections · ${confirmed}/${secs.length} confirmed`, `<div class="list">${secs.map(sec => {
        const ids = Object.keys(p.rows).filter(id => student(id).sec === sec);
        const c = p.confirmed[sec];
        return `<button class="item ${sec === pick ? 'sel' : ''}" data-act="ui" data-k="yeSec" data-v="${sec}" style="text-align:left"><span class="item-ic ${c ? 'ok' : 'warn'}">${icon(c ? 'check' : 'clock', 16)}</span><div class="grow"><div class="t">${sec} · ${ids.length} students</div><div class="s">${['promote', 'conditional', 'detain', 'graduate'].map(d => { const k = ids.filter(id => dec(p, id) === d).length; return k ? `${k} ${DECISION_LABEL[d].toLowerCase()}` : ''; }).filter(Boolean).join(' · ')}${c ? ` · confirmed by ${esc(c.by)}` : ''}</div></div></button>`;
    }).join('')}</div>
      <div class="row wrap" style="margin-top:12px">${approve ? `<button class="btn primary" data-act="yeRun" ${confirmed === secs.length ? '' : 'disabled'}>${icon('zap', 16)} Run promotion to ${p.to}</button><button class="btn ghost" data-act="yeDiscard">Discard run</button>` : ''}</div>`)}
    ${pick ? sectionCard(p, pick) : ''}
  </div>`;
}
/** One section's promotion list; the class teacher (or principal) sets decisions and confirms. */
export function sectionCard(p, sec) {
    const ids = Object.keys(p.rows).filter(id => student(id).sec === sec).sort((a, b) => student(a).roll - student(b).roll);
    const c = p.confirmed[sec];
    const mine = can('academics', 'approve') || (classOfSection(sec) && S.staff.find(x => x.id === me())?.classTeacher === sec);
    const opts = (sid) => ['promote', 'conditional', 'detain', 'graduate'].map(d => `<option value="${d}" ${dec(p, sid) === d ? 'selected' : ''}>${DECISION_LABEL[d]}</option>`).join('');
    return card(`${icon('users', 16)} ${sec} → ${p.to}`, `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th class="num">Result</th><th class="num">Attendance</th><th>Decision</th></tr></thead><tbody>
    ${ids.map(id => {
        const r = p.rows[id];
        const s = student(id);
        const dues = duesOf(id).reduce((a, d) => a + d.amount, 0);
        return `<tr><td><b>${esc(s.name)}</b><div class="tiny faint">${esc(r.reasons.join(' · '))}${r.note ? ` · <i>${esc(r.note)}</i>` : ''}${dues ? ` · ${rupee(dues)} due (carries forward)` : ''}</div></td><td class="num">${r.pct ?? '—'}${r.pct != null ? '%' : ''}</td><td class="num">${r.att}%</td>
      <td>${mine && !c ? `<select class="input sm" style="width:auto" data-change="yeDecide" data-id="${id}" aria-label="Decision for ${esc(s.name)}">${opts(id)}</select>` : chip(DECISION_LABEL[dec(p, id)], TONE[dec(p, id)])}${r.final && r.final !== r.proposal ? `<div class="tiny faint">proposed: ${DECISION_LABEL[r.proposal]}</div>` : ''}</td></tr>`;
    }).join('')}
  </tbody></table></div>
  <div class="row wrap" style="margin-top:10px">${c ? `${chip(`Confirmed by ${c.by}`, 'ok')}${can('academics', 'approve') ? `<button class="btn sm ghost" data-act="yeReopen" data-k="${sec}">Reopen</button>` : ''}` : mine ? `<button class="btn primary" data-act="yeConfirm" data-k="${sec}">${icon('check', 16)} Confirm ${sec}</button>` : ''}</div>`);
}
function alumniTab() {
    const q = String(ui.alQ || '').toLowerCase();
    const list = alumni().filter(s => !q || `${s.name} ${s.adm} ${s.exit?.lastClass ?? ''}`.toLowerCase().includes(q));
    return card(`${icon('award', 16)} Alumni · read-only records`, `<div class="search" style="margin-bottom:12px">${icon('search', 18)}<input class="input" placeholder="Search by name, admission no. or class" value="${esc(String(ui.alQ || ''))}" data-change="alFilter" aria-label="Search alumni"></div>
    ${list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Left</th><th class="hide-sm">Last class</th><th class="hide-sm">TC</th><th></th></tr></thead><tbody>
    ${list.map(s => `<tr class="click" data-act="alOpen" data-id="${s.id}"><td><div class="row">${avatar(s.name, 28)}<div><b class="small">${esc(s.name)}</b><div class="tiny faint">${esc(s.adm)}</div></div></div></td><td class="small">${chip(s.exit?.kind === 'passed out' ? 'Passed out' : 'Transferred', s.exit?.kind === 'passed out' ? 'accent' : '')} ${s.left ? fdateY(s.left) : ''}</td><td class="small hide-sm">${esc(s.exit?.lastClass ?? s.sec)}</td><td class="small mono hide-sm">${esc(s.exit?.certNo ?? '—')}</td><td class="right">${icon('chev', 14)}</td></tr>`).join('')}
    </tbody></table></div>` : empty('No alumni yet', 'award')}`);
}
function alumniModal(s) {
    const years = Object.entries(S.results || {}).filter(([, m]) => m[s.id]).sort((a, b) => a[0].localeCompare(b[0]));
    const certs = (S.certificates || []).filter(c => c.sid === s.id && c.status === 'issued');
    const dues = duesOf(s.id).reduce((a, d) => a + d.amount, 0);
    openModal(`${modalHead(esc(s.name), `${esc(s.adm)} · ${s.exit?.kind === 'passed out' ? 'Passed out' : 'Transferred'} ${s.left ? fdateY(s.left) : ''} · read-only`)}
    <div class="table-wrap"><table class="table"><tbody>
      <tr><td class="small muted">Last class</td><td class="small">${esc(s.exit?.lastClass ?? s.sec)}</td></tr>
      <tr><td class="small muted">Date of birth</td><td class="small">${s.dob ? fdateY(s.dob) : '—'}</td></tr>
      <tr><td class="small muted">Guardian</td><td class="small">${esc(s.guardian.name)}</td></tr>
      <tr><td class="small muted">APAAR / PEN</td><td class="small">${esc(s.apaar || '—')} / ${esc(s.pen || '—')}</td></tr>
      ${s.exit?.reason ? `<tr><td class="small muted">Reason for leaving</td><td class="small">${esc(s.exit.reason)}</td></tr>` : ''}
      <tr><td class="small muted">Outstanding</td><td class="small">${dues ? `${rupee(dues)} unpaid` : 'Nothing due'}</td></tr>
    </tbody></table></div>
    <h3 class="section-title">Years at school</h3>
    ${years.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Year</th><th>Class</th><th class="num">Result</th><th class="num">Attendance</th><th>Outcome</th></tr></thead><tbody>${years.map(([ay, m]) => { const r = m[s.id]; return `<tr><td class="small">${esc(ay)}</td><td class="small">${esc(r.cls)} (${esc(r.sec)})</td><td class="num">${r.pct ?? '—'}${r.pct != null ? '%' : ''}</td><td class="num">${r.att}%</td><td>${chip(DECISION_LABEL[r.decision], TONE[r.decision])}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="tiny faint">No year-end results recorded.</p>'}
    <h3 class="section-title">Certificates</h3>
    ${certs.length ? `<div class="list">${certs.map(c => `<div class="item"><span class="item-ic">${icon('file', 16)}</span><div class="grow"><div class="t">${esc(CERT_LABEL[c.kind])}</div><div class="s mono">${esc(c.no)} · ${esc(c.code)}</div></div></div>`).join('')}</div>` : '<p class="tiny faint">None issued.</p>'}
    <div class="modal-foot"><button class="btn primary" data-act="close">Close</button></div>`, 'wide');
}
function refundsTab() {
    const list = (S.refunds || []).slice().sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || b.at - a.at);
    const pay = can('fees', 'edit');
    return card(`${icon('rupee', 16)} Deposit refunds`, list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map(r => `<tr><td><b class="small">${esc(student(r.sid)?.name ?? r.sid)}</b><div class="tiny faint">opened ${ago(r.at)}</div></td><td class="num">${rupee(r.amount)}</td><td>${r.status === 'paid' ? `${chip('Paid', 'ok')}<div class="tiny faint">${esc(r.voucher ?? '')} · ${esc(r.by ?? '')}</div>` : chip('To refund', 'warn')}</td>
      <td class="right">${r.status === 'open' && pay ? `<div class="row" style="justify-content:flex-end"><select class="input sm" style="width:auto" id="rfm-${r.id}" aria-label="Mode"><option>Bank</option><option>UPI</option><option>Cheque</option><option>Cash</option></select><button class="btn sm primary" data-act="yeRefund" data-id="${r.id}">Pay</button></div>` : ''}</td></tr>`).join('')}
  </tbody></table></div>` : empty('No deposits to refund', 'rupee'));
}
// ---------- Teacher portal → Promotion (class teacher) ----------
export function teacherPromotion() {
    const sec = S.staff.find(x => x.id === me())?.classTeacher;
    const p = S.promotion;
    if (!sec)
        return `${pageHead('Promotion')}${card('', empty('You are not a class teacher.', 'users'))}`;
    if (!p || !Object.keys(p.rows).some(id => student(id).sec === sec))
        return `${pageHead('Promotion', `${sec}`)}${card('', empty('No year-end run is open. The principal starts it after the final exams.', 'award'))}`;
    return `${pageHead(`Promotion · ${sec}`, `Check each proposal for ${p.to}. Change a decision only with a reason, then confirm the section.`)}${sectionCard(p, sec)}`;
}
/** Shown on the student profile: the proposal for the open run, or the year's result so far. */
export function promotionLine(sid) {
    const p = S.promotion?.rows[sid];
    if (p)
        return `${chip(DECISION_LABEL[p.final ?? p.proposal], TONE[p.final ?? p.proposal])} <span class="tiny faint">${esc(p.reasons.join(' · '))}</span>`;
    const r = yearResult(sid);
    return r.pct != null ? `<span class="small">${r.pct}% so far${r.fails.length ? ` · below pass in ${esc(r.fails.join(', '))}` : ''}</span>` : '';
}
export const promoActions = {
    yeStart: async () => { if (await ask(`Start the year-end run for ${AY}?`, 'Every student gets a proposal from locked marks and attendance. Nothing moves until the principal runs it.', { ok: 'Start' }))
        done(PR.proposePromotion()); },
    yeDetention: (fd) => { const c = Array.isArray(fd.classes) ? fd.classes : fd.classes ? [fd.classes] : []; done(PR.saveDetention(c.map(Number), !!fd.on)); },
    yeDecide: async (d, el) => {
        const p = S.promotion;
        const row = p?.rows[d.id || ''];
        if (!row)
            return;
        let note = '';
        if (el.value !== row.proposal) {
            const r = await ask('Reason for the change', `Proposed: ${DECISION_LABEL[row.proposal]}. The reason is kept with the promotion list.`, { ok: 'Save', input: 'Reason', required: true });
            if (typeof r !== 'string') {
                rerender();
                return;
            }
            note = r;
        }
        done(PR.setDecision(d.id || '', el.value, note));
    },
    yeConfirm: (d) => done(PR.confirmSection(d.k || '')),
    yeReopen: (d) => done(PR.reopenSection(d.k || '')),
    yeDiscard: async () => { if (await ask('Discard the promotion run?', 'Proposals and decisions are dropped. Nothing has moved yet.', { ok: 'Discard', danger: true }))
        done(PR.discardPromotion()); },
    yeRun: async () => {
        const p = S.promotion;
        if (!p)
            return;
        if (await ask(`Run the promotion to ${p.to}?`, `Students move to their new classes and roll numbers, ${p.to} becomes the current year, unpaid fees carry forward as arrears and next year's fees are raised. This can't be undone.`, { ok: 'Run promotion', danger: true }))
            done(PR.confirmPromotion());
    },
    alFilter: (_d, el) => { ui.alQ = el.value; rerender(); },
    alOpen: (d) => { const s = S.students.find(x => x.id === d.id); if (s)
        alumniModal(s); },
    yeRefund: (d) => { const mode = document.getElementById(`rfm-${d.id}`)?.value || 'Bank'; done(PR.payRefund(d.id || '', mode)); },
};
export const promoPerms = {
    yeStart: ['academics', 'approve'], yeDetention: ['academics', 'approve'], yeRun: ['academics', 'approve'], yeDiscard: ['academics', 'approve'], yeReopen: ['academics', 'approve'], yeRefund: ['fees', 'edit'],
};
