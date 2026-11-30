// Approvals inbox (School and Teacher portals) and the Workflow centre editor (Admin).
import '../inbox.js';
import { S, me, staff, todayISO, addDays, otherRequests, moduleOf } from '../store.js';
import { W, KIND_LABEL, KIND_MODULE, approversOf, canDecide, myQueue, stepWho } from '../workflow.js';
import { ui, icon, esc, fdate, ago, chip, card, pageHead, empty, toast, toastEvent, rerender, ask, avatar, inr } from '../ui.js';
const done = (r) => { if (r.error)
    toast(esc(r.error), 'bad', 6000);
else
    toastEvent(r.ev); };
const all = () => S.approvals ?? [];
const hoursLeft = (a) => Math.round((a.dueAt - Date.now()) / 3600_000);
function trailHtml(a) {
    const steps = a.steps.map((s, i) => {
        const t = [...a.trail].reverse().find(x => x.step === i && x.ok !== null);
        const skipped = a.trail.find(x => x.step === i && x.ok === null && /Skipped/.test(x.note));
        const state = t ? (t.ok ? 'ok' : 'bad') : skipped ? '' : i === a.step && a.status === 'pending' ? 'warn' : '';
        return `${i ? `<span class="faint">${icon('chev', 12)}</span>` : ''}${chip(`${s.label}${t ? ` · ${t.ok ? '✓' : '✗'} ${t.byName.split(' ')[0]}` : skipped ? ' · skipped' : ''}`, state)}`;
    }).join('');
    const notes = a.trail.filter(t => t.note && !/Skipped/.test(t.note)).map(t => `<div class="tiny faint">${esc(t.byName)}${t.onBehalfOf ? ` (for ${esc(t.onBehalfOf)})` : ''}: ${esc(t.note)}</div>`).join('');
    return `<div class="row wrap" style="gap:4px;margin-top:6px">${steps}</div>${notes}`;
}
function row(a, mode) {
    const due = a.status === 'pending' && a.dueAt ? (hoursLeft(a) < 0 ? chip(`Overdue ${-hoursLeft(a)} h`, 'bad') : chip(`${hoursLeft(a)} h left`, hoursLeft(a) < 4 ? 'warn' : '')) : '';
    const st = a.status === 'approved' ? chip('Approved', 'ok') : a.status === 'rejected' ? chip('Not approved', 'bad') : a.status === 'cancelled' ? chip('Withdrawn') : chip(`At ${a.steps[a.step]?.label ?? ''}`, 'warn');
    const who = mode === 'watch' && a.status === 'pending' ? `<div class="tiny faint">Waiting for ${approversOf(a).map(id => esc(staff(id).name)).join(', ') || 'the school admin'}</div>` : '';
    const acts = mode === 'act' && canDecide(a) ? `<button class="btn sm primary" data-act="apOk" data-id="${a.id}">Approve</button><button class="btn sm ghost" data-act="apNo" data-id="${a.id}">Reject</button>`
        : mode === 'mine' && (a.status === 'pending' || (a.status === 'approved' && (a.kind === 'staffLeave' || a.kind === 'studentLeave'))) ? `<button class="btn sm ghost" data-act="apCancel" data-id="${a.id}">${a.status === 'pending' ? 'Withdraw' : 'Cancel leave'}</button>` : '';
    return `<div class="item ap" style="align-items:flex-start">${avatar(a.byName, 34)}<div class="grow"><div class="row wrap" style="gap:6px">${chip(KIND_LABEL[a.kind], 'accent')}${st}${due}</div>
    <div class="t small" style="margin-top:4px">${esc(a.title)}</div><div class="s">${esc(a.byName)} · ${ago(a.at)}</div>${who}${trailHtml(a)}</div>${acts ? `<div class="row ap-acts" style="gap:4px">${acts}</div>` : ''}</div>`;
}
/** The inbox: waiting for you, everything in progress (approvers), your own requests, delegation. */
export function approvalsInbox(sub = 'Requests that need your decision move through the chains set in Admin → Workflow centre. The last approval makes the request take effect.') {
    const mine = myQueue();
    const isAdmin = S.session?.portal === 'admin';
    const m = ui.apMod || '';
    const byMod = (a) => !m || KIND_MODULE[a.kind] === m;
    const queue = (isAdmin ? all().filter(a => a.status === 'pending') : mine).filter(byMod);
    // the wider pipeline is for school-office approvers and the admin; teachers see their own queue and requests
    const watch = (S.session?.portal === 'teacher' ? [] : all().filter(a => a.status === 'pending' && !queue.includes(a))).filter(byMod);
    const own = all().filter(a => a.by === me()).filter(byMod).slice(0, 15);
    const decided = all().filter(a => a.status !== 'pending' && a.trail.some(t => t.by === me())).filter(byMod).slice(0, 10);
    const dels = (S.delegations ?? []).filter(d => d.from === me() || d.to === me());
    const modSel = `<select class="input sm" style="width:auto" data-change="apMod"><option value="">All modules</option>${Object.entries(S.modules).map(([k, mo]) => `<option value="${esc(k)}" ${k === m ? 'selected' : ''}>${esc(mo.label)}</option>`).join('')}</select>`;
    return `${pageHead('Approvals', sub, modSel)}
  <div class="grid g-main"><div class="stack-lg">
    ${card(`${icon('inbox', 16)} Waiting for you (${queue.length})`, queue.length ? `<div class="list">${queue.map(a => row(a, 'act')).join('')}</div>` : empty('Nothing waiting for you', 'check'))}
    ${(() => { const other = otherRequests().filter(x => !m || moduleOf(((x.kind || '') + ' ' + (x.title || ''))) === m); return other.length ? card(`${icon('layers', 16)} Other requests waiting for you (${other.length})`, `<div class="list">${other.slice(0, 40).map(x => `<a class="item" href="${x.link}" style="text-decoration:none;color:inherit"><span class="item-ic info">${icon('inbox', 16)}</span><div class="grow"><div class="t small">${esc(x.title)}</div><div class="s">${esc(x.kind)} · ${esc(x.sub)}</div></div>${icon('chev', 14)}</a>`).join('')}</div>`) : ''; })()}
    ${watch.length ? card(`${icon('clock', 16)} In progress elsewhere (${watch.length})`, `<div class="list">${watch.slice(0, 20).map(a => row(a, 'watch')).join('')}</div>`) : ''}
    ${decided.length ? card(`${icon('check', 16)} You decided recently`, `<div class="list">${decided.map(a => row(a, 'watch')).join('')}</div>`) : ''}
  </div><div class="stack-lg">
    ${own.length ? card(`${icon('send', 16)} Your requests`, `<div class="list">${own.map(a => row(a, 'mine')).join('')}</div>`) : ''}
    ${isAdmin ? '' : card(`${icon('users', 16)} Delegate while away`, `${dels.length ? `<div class="list" style="margin-bottom:12px">${dels.map(d => `<div class="item"><div class="grow small">${d.from === me() ? `To <b>${esc(staff(d.to).name)}</b>` : `From <b>${esc(staff(d.from).name)}</b>`} · ${fdate(d.fromDate)}–${fdate(d.toDate)}</div>${d.from === me() ? `<button class="btn sm ghost" data-act="apEndDel" data-id="${d.id}">End</button>` : ''}</div>`).join('')}</div>` : ''}
      <form class="stack" data-form="apDelegate"><label class="field">Colleague<select class="input" name="to" required><option value="">Choose…</option>${S.staff.filter(x => x.id !== me() && x.role).map(x => `<option value="${x.id}">${esc(x.name)} · ${esc(x.desig)}</option>`).join('')}</select></label>
        <div class="form-grid"><label class="field">From<input class="input" type="date" name="from" value="${todayISO()}" required></label><label class="field">To<input class="input" type="date" name="to2" value="${addDays(todayISO(), 6)}" required></label></div>
        <button class="btn sm primary" style="width:max-content">Delegate my approvals</button><p class="tiny faint" style="margin:0">They decide on your behalf in those dates; each decision records that it was for you.</p></form>`)}
  </div></div>`;
}
/** Decide whatever chain is open for a record (used by older screens that list records, not requests). */
export function decideRef(ref, ok) {
    const a = all().find(x => x.ref === ref && x.status === 'pending');
    if (!a)
        return toast('This request is no longer pending.', 'bad');
    if (!canDecide(a))
        return toast(`This is waiting for ${esc(a.steps[a.step]?.label ?? 'another approver')} (${approversOf(a).map(id => esc(staff(id).name)).join(', ')}).`, 'info', 6000);
    if (ok)
        return done(W.decideApproval(a.id, true));
    void ask('Reject this request?', esc(a.title), { ok: 'Reject', danger: true, input: 'Reason', required: true }).then(r => { if (typeof r === 'string')
        done(W.decideApproval(a.id, false, r)); });
}
/** Where a record stands in its chain, for screens that show records. */
export function chainChip(ref) {
    const a = all().find(x => x.ref === ref);
    if (!a)
        return '';
    return a.status === 'pending' ? chip(`At ${a.steps[a.step]?.label ?? '—'}`, 'warn') : '';
}
// ---------- Admin → Workflow centre ----------
export function workflowCentre() {
    const roles = S.roles.filter(r => r.portal !== 'Parent' && r.portal !== 'Student');
    const depts = [...new Set(S.staff.map(x => x.dept))].sort();
    const lp = S.policy.leave ?? { notice: {}, maxDays: {}, blackout: [] };
    const edit = ui.wfEdit;
    const flows = S.workflows.filter(w => w.kind);
    return `${pageHead('Workflow centre', 'Who approves what, in which order, and how long each step may take. Changes apply to new requests; requests already in flight keep their chain.')}
  <div class="grid g3">${flows.map(w => `<article class="card stack">
    <div class="row between"><b>${esc(w.name)}</b>${chip(`SLA ${w.sla} h`, 'accent')}</div>
    ${edit === w.id ? chainForm(w.id) : `<div class="stack" style="gap:6px">${(w.steps ?? []).map((s, i) => `<div class="small">${i + 1}. <b>${esc(s.label)}</b> <span class="faint">— ${esc(stepWho(s))}${s.onlyIf?.daysOver ? `, only above ${s.onlyIf.daysOver} day(s)` : ''}${s.onlyIf?.amountOver ? `, only above ${inr(s.onlyIf.amountOver)}` : ''}</span></div>`).join('')}</div>
      <p class="tiny muted" style="margin:0">Overdue steps escalate to ${esc(S.roles.find(r => r.id === (w.escalateTo ?? 'principal'))?.name ?? 'Principal')}. ${all().filter(a => a.kind === w.kind && a.status === 'pending').length} in progress.</p>
      <button class="btn sm" data-act="wfEditOpen" data-id="${w.id}">${icon('pen', 14)} Edit chain</button>`}
  </article>`).join('')}</div>
  <div class="grid g2">
    ${card(`${icon('users', 16)} Heads of department`, `<p class="small muted" style="margin:0 0 12px">“Head of department” steps go to the head of the requester's department. A department without a head skips that step.</p>
      <div class="list">${depts.map(dp => { const h = S.staff.find(x => x.hodOf === dp); return `<div class="item"><div class="grow small"><b>${esc(dp)}</b></div><select class="input sm" style="width:auto" data-change="wfHod" data-d="${esc(dp)}"><option value="">No head</option>${S.staff.filter(x => x.dept === dp || x.id === h?.id).map(x => `<option value="${x.id}" ${x.id === h?.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>`; }).join('')}</div>`)}
    ${card(`${icon('calendar', 16)} Leave rules`, `<form class="stack" data-form="wfLeave">
      <div class="table-wrap"><table class="table"><thead><tr><th>Type</th><th class="num">Notice (days)</th><th class="num">Most at a time</th></tr></thead><tbody>
      ${['CL', 'SL', 'EL'].map(t => `<tr><td class="small"><b>${t}</b></td><td class="num"><input class="input sm" type="number" min="0" max="60" name="n_${t}" value="${lp.notice[t] ?? 0}" style="width:80px"></td><td class="num"><input class="input sm" type="number" min="1" max="90" name="m_${t}" value="${lp.maxDays[t] ?? ''}" style="width:80px"></td></tr>`).join('')}
      </tbody></table></div>
      <label class="field">No casual or earned leave between (one per line: from, to, reason)<textarea class="input mono" name="blackout" rows="3" placeholder="2027-02-15, 2027-03-10, Board exams">${lp.blackout.map(b => `${b.from}, ${b.to}, ${b.reason}`).join('\n')}</textarea></label>
      <p class="tiny faint" style="margin:0">Sick leave is always allowed and can be back-dated up to 3 days. Leave beyond the balance becomes loss of pay.</p>
      <button class="btn sm primary" style="width:max-content">Save leave rules</button></form>`)}
  </div>`;
}
function chainForm(id) {
    const w = S.workflows.find(x => x.id === id);
    const roles = S.roles.filter(r => r.portal !== 'Parent' && r.portal !== 'Student');
    const steps = [...(w.steps ?? []), undefined, undefined].slice(0, Math.max(3, (w.steps?.length ?? 0) + 1));
    const sel = (i, s) => `<select class="input sm" name="who${i}"><option value="">— no step —</option><option value="hod" ${s?.who === 'hod' ? 'selected' : ''}>Head of department</option><option value="classTeacher" ${s?.who === 'classTeacher' ? 'selected' : ''}>Class teacher</option>${roles.map(r => `<option value="role:${r.id}" ${s?.who === 'role' && s.role === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>`;
    return `<form class="stack" data-form="wfSave"><input type="hidden" name="id" value="${id}"><input type="hidden" name="n" value="${steps.length}">
    ${steps.map((s, i) => `<div class="stack" style="gap:4px;padding:8px;border:1px dashed var(--line-2)"><span class="tiny faint">Step ${i + 1}</span>${sel(i, s)}<div class="row" style="gap:4px"><input class="input sm" type="number" min="0" name="days${i}" placeholder="Only above N days" value="${s?.onlyIf?.daysOver ?? ''}"><input class="input sm" type="number" min="0" name="amt${i}" placeholder="Only above ₹" value="${s?.onlyIf?.amountOver ?? ''}"></div></div>`).join('')}
    <div class="form-grid"><label class="field">SLA per step (h)<input class="input sm" type="number" min="1" max="240" name="sla" value="${w.sla}"></label><label class="field">Escalate to<select class="input sm" name="esc">${roles.map(r => `<option value="${r.id}" ${r.id === (w.escalateTo ?? 'principal') ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label></div>
    <div class="row"><button class="btn sm primary">Save</button><button type="button" class="btn sm ghost" data-act="wfEditOpen" data-id="">Cancel</button></div></form>`;
}
export const approvalActions = {
    apMod: (_d, el) => { ui.apMod = el.value; rerender(); },
    apOk: (d) => done(W.decideApproval(d.id || '', true)),
    apNo: async (d) => { const r = await ask('Reject this request?', 'The requester sees your reason.', { ok: 'Reject', danger: true, input: 'Reason', required: true }); if (typeof r === 'string')
        done(W.decideApproval(d.id || '', false, r)); },
    apCancel: async (d) => { const a = all().find(x => x.id === d.id); const r = await ask(a?.status === 'approved' ? 'Cancel this approved leave?' : 'Withdraw this request?', a?.status === 'approved' ? 'Your balance is restored and the cover for your periods is removed.' : 'It leaves the approvers’ queue.', { ok: a?.status === 'approved' ? 'Cancel leave' : 'Withdraw', danger: true, input: 'Reason (optional)' }); if (r !== null)
        done(W.cancelApproval(d.id || '', typeof r === 'string' ? r : '')); },
    apDelegate: (fd) => done(W.delegate(fd.to, fd.from, fd.to2)),
    apEndDel: (d) => done(W.endDelegation(d.id || '')),
    wfEditOpen: (d) => { ui.wfEdit = d.id || undefined; rerender(); },
    wfSave: (fd) => {
        const steps = [];
        for (let i = 0; i < Number(fd.n); i++) {
            const v = fd['who' + i];
            if (!v)
                continue;
            const days = Number(fd['days' + i]) || 0, amt = Number(fd['amt' + i]) || 0;
            steps.push({ who: v.startsWith('role:') ? 'role' : v, role: v.startsWith('role:') ? v.slice(5) : undefined, label: '', onlyIf: days || amt ? { daysOver: days || undefined, amountOver: amt || undefined } : undefined });
        }
        const r = W.saveChain(fd.id, steps, Number(fd.sla), fd.esc);
        done(r);
        if (!r.error) {
            ui.wfEdit = undefined;
            rerender();
        }
    },
    wfHod: (d, el) => done(W.setHod(el.value, d.d || '')),
    wfLeave: (fd) => {
        const num = (k) => fd[k] === '' ? undefined : Number(fd[k]);
        const blackout = (fd.blackout || '').split('\n').map(l => l.split(',').map(x => x.trim())).filter(p => p[0]).map(([from, to, ...r]) => ({ from, to, reason: r.join(', ') }));
        done(W.saveLeavePolicy({ notice: { CL: num('n_CL'), SL: num('n_SL'), EL: num('n_EL') }, maxDays: { CL: num('m_CL'), SL: num('m_SL'), EL: num('m_EL') }, blackout }));
    },
};
