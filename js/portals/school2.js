import { exitClearance, PR } from '../promotion.js';
import { S, SECTIONS, todayISO, studentsOf, can } from '../store.js';
import { B, CERT_LABEL, bookValue, activeStudents } from '../ops.js';
import { decideRef } from './approvals.js';
import { ask, ui, icon, esc, inr, inrK, fdate, fdateY, ago, chip, kpi, card, pageHead, tabs, empty, progress, toast, toastEvent, rerender, openModal, closeModal, modalHead, avatar } from '../ui.js';
import { printCertificate, printReportCards } from './docs.js';
const done = (r, ok) => { if (r.error)
    toast(esc(r.error), 'bad', 6000);
else {
    ok?.();
    toastEvent(r.ev);
} };
const nameOf = (sid) => S.students.find(s => s.id === sid)?.name ?? sid;
const studentOptions = (sel = '') => SECTIONS.map(sec => { const list = studentsOf(sec); return list.length ? `<optgroup label="${sec}">${list.map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)} · Roll ${s.roll}</option>`).join('')}</optgroup>` : ''; }).join('');
// ---------- certificates ----------
export function certificates() {
    const all = S.certificates || [];
    const t = ui.certTab || 'requests';
    const req = all.filter(c => c.status === 'requested');
    const list = t === 'requests' ? req : all.filter(c => c.status !== 'requested');
    const approve = can('certificates', 'approve');
    return `${pageHead('Certificates & TC', 'Bonafide, character, study and fee certificates, and transfer certificates with dues clearance. Every issued document has a public verification code.', `${tabs('certTab', [['requests', `Requests (${req.length})`], ['issued', 'Issued & rejected']], t)}${can('certificates', 'create') ? `<button class="btn primary" data-act="certNew">${icon('plus', 16)} New certificate</button>` : ''}`)}
  ${card('', list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Certificate</th><th class="hide-sm">Purpose</th><th>${t === 'requests' ? 'Requested' : 'Number'}</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map(c => {
        const s = S.students.find(x => x.id === c.sid);
        const cl = c.kind === 'tc' && c.status === 'requested' ? exitClearance(c.sid) : [];
        return `<tr><td><div class="row">${avatar(nameOf(c.sid), 28)}<div><b class="small">${esc(nameOf(c.sid))}</b><div class="tiny faint">${esc(s?.sec ?? '')}${s?.left ? ' · left' : ''}</div></div></div></td>
      <td class="small">${esc(CERT_LABEL[c.kind])}${cl.length ? `<div class="row wrap" style="gap:4px;margin-top:4px">${cl.map(x => c.clear?.[x.dept] ? chip(`${x.dept}: cleared`, 'ok') : x.ok && can(x.perm[0], x.perm[1]) ? `<button class="btn sm" data-act="tcClear" data-id="${c.id}" data-k="${x.dept}" title="${esc(x.detail)}">${icon('check', 12)} ${x.dept}: sign off</button>` : chip(`${x.dept}: ${x.ok ? 'awaiting sign-off' : x.detail}`, x.ok ? 'warn' : 'bad')).join('')}</div>` : ''}</td>
      <td class="hide-sm small muted">${esc(c.purpose)}</td><td class="small mono">${t === 'requests' ? ago(c.requestedAt) : esc(c.no || '—')}</td>
      <td>${c.status === 'issued' ? chip('Issued', 'ok') : c.status === 'rejected' ? chip('Rejected', 'bad') : chip('Requested', 'warn')}</td>
      <td class="right"><div class="row" style="justify-content:flex-end">${c.status === 'issued' ? `<button class="btn sm" data-act="certPrint" data-id="${c.id}">${icon('print', 14)} Print</button>` : c.status === 'requested' && approve ? `<button class="btn sm primary" data-act="certIssue" data-id="${c.id}">Issue</button><button class="btn sm ghost" data-act="certReject" data-id="${c.id}">Reject</button>` : ''}</div></td></tr>`;
    }).join('')}
  </tbody></table></div>` : empty(t === 'requests' ? 'No pending requests' : 'Nothing issued yet', 'file'))}`;
}
function certModal() {
    openModal(`${modalHead('New certificate', 'Raise a request on behalf of a student')}<form class="stack" data-form="certCreate">
    <label class="field">Student<select class="input" name="sid" required>${studentOptions()}</select></label>
    <div class="form-grid"><label class="field">Certificate<select class="input" name="kind">${Object.keys(CERT_LABEL).map(k => `<option value="${k}">${CERT_LABEL[k]}</option>`).join('')}</select></label>
    <label class="field">Purpose<input class="input" name="purpose" placeholder="e.g. Passport application"></label></div>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Create request</button></div></form>`);
}
function tcModal(c) {
    openModal(`${modalHead('Issue transfer certificate', `${esc(nameOf(c.sid))} · every department has cleared`)}<form class="stack" data-form="certIssueTc"><input type="hidden" name="id" value="${c.id}">
    <div class="form-grid"><label class="field">Date of leaving<input class="input" type="date" name="leavingDate" value="${todayISO()}" required></label>
      <label class="field">Qualified for promotion<select class="input" name="promoted"><option>Yes</option><option>No</option><option>Not applicable</option></select></label>
      <label class="field full">Reason for leaving<input class="input" name="reason" required placeholder="e.g. Family relocating to Pune"></label>
      <label class="field full">General conduct<select class="input" name="conduct"><option>Good</option><option>Very good</option><option>Satisfactory</option></select></label></div>
    <div class="notice warn">${icon('alert', 16)}<div class="small">Issuing a TC ends transport and hostel, cancels future fees, closes the student’s login, opens any deposit refund and moves the record to alumni. It can’t be undone here.</div></div>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Issue TC</button></div></form>`);
}
// ---------- report cards ----------
export function reportCardsTab() {
    const sec = ui.rcSec && SECTIONS.includes(ui.rcSec) ? ui.rcSec : SECTIONS.find(s => studentsOf(s).length) || SECTIONS[0];
    const list = sec ? studentsOf(sec) : [];
    return card(`${icon('award', 18)} Report cards · ${sec ?? ''}`, list.length ? `<div class="row between wrap" style="margin-bottom:12px"><span class="small muted">${list.length} students · marks, attendance, Holistic Progress Card and remarks</span><button class="btn sm primary" data-act="rcPrintAll" data-sec="${sec}">${icon('print', 14)} Print all (${list.length})</button></div>
    <div class="list">${list.map(s => `<div class="item">${avatar(s.name, 28)}<div class="grow"><div class="t small">${esc(s.name)}</div><div class="s">Roll ${s.roll}${S.hpc?.[s.id] ? ' · HPC done' : ' · HPC pending'}</div></div><button class="btn sm" data-act="rcPrint" data-id="${s.id}">${icon('print', 14)} Print</button></div>`).join('')}</div>` : empty('No students in this section', 'users'), `<select class="input sm" style="width:auto" data-change="rcSec">${SECTIONS.map(s => `<option ${s === sec ? 'selected' : ''}>${s}</option>`).join('')}</select>`);
}
// ---------- hostel ----------
export function hostel() {
    const h = S.hostel;
    const t = ui.hTab || 'rooms';
    const occupied = h.beds.length, capacity = h.rooms.reduce((a, r) => a + r.beds, 0);
    const pending = h.outpasses.filter(o => o.status === 'parent-approved');
    const out = h.outpasses.filter(o => o.status === 'out' || o.status === 'approved');
    let body = '';
    if (t === 'rooms') {
        const blocks = [...new Set(h.rooms.map(r => r.block))];
        body = blocks.length ? blocks.map(b => card(`${icon('home', 16)} ${esc(b)}`, `<div class="grid g3">${h.rooms.filter(r => r.block === b).map(r => {
            const beds = h.beds.filter(x => x.roomId === r.id);
            return `<div class="glass-inset" style="padding:12px;display:grid;gap:8px"><div class="row between"><b>${esc(r.room)}</b>${chip(`${beds.length}/${r.beds}`, beds.length >= r.beds ? 'warn' : '')}</div>
      ${Array.from({ length: r.beds }, (_, i) => { const bd = beds.find(x => x.bed === i + 1); return `<div class="row between small"><span class="muted">Bed ${i + 1}</span>${bd ? `<span class="row" style="gap:6px">${esc(nameOf(bd.sid))}${can('hostel', 'edit') ? `<button class="btn sm ghost" data-act="hVacate" data-id="${bd.sid}" aria-label="Vacate">${icon('x', 12)}</button>` : ''}</span>` : '<span class="faint">Free</span>'}</div>`; }).join('')}
      ${beds.length < r.beds && can('hostel', 'edit') ? `<button class="btn sm" data-act="hAllot" data-id="${r.id}">${icon('plus', 12)} Allot bed</button>` : ''}</div>`;
        }).join('')}</div>`)).join('') : card('', empty('No rooms yet', 'home'));
    }
    if (t === 'outpass') {
        const list = h.outpasses.filter(o => !['returned', 'rejected'].includes(o.status));
        body = card(`${icon('door', 16)} Outpasses`, list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Dates</th><th class="hide-sm">Reason</th><th>Status</th><th></th></tr></thead><tbody>${list.map(o => `<tr><td class="small"><b>${esc(nameOf(o.sid))}</b></td><td class="small">${fdate(o.from)}–${fdate(o.to)}</td><td class="hide-sm small muted">${esc(o.reason)}</td>
      <td>${chip(o.status.replace('-', ' '), o.status === 'approved' || o.status === 'out' ? 'info' : 'warn')}</td><td class="right"><div class="row" style="justify-content:flex-end">
      ${o.status === 'parent-approved' && can('hostel', 'approve') ? `<button class="btn sm primary" data-act="hOp" data-id="${o.id}" data-ok="1">Approve</button><button class="btn sm ghost" data-act="hOp" data-id="${o.id}" data-ok="0">Reject</button>` : ''}
      ${o.status === 'approved' && can('hostel', 'edit') ? `<button class="btn sm" data-act="hGate" data-id="${o.id}" data-dir="out">Mark out</button>` : ''}${o.status === 'out' && can('hostel', 'edit') ? `<button class="btn sm" data-act="hGate" data-id="${o.id}" data-dir="in">Mark returned</button>` : ''}
      ${o.status === 'requested' ? '<span class="tiny faint">Waiting for parent</span>' : ''}</div></td></tr>`).join('')}</tbody></table></div>` : empty('No open outpasses', 'door'));
    }
    if (t === 'roll') {
        const day = todayISO();
        const done = h.rollCalls[day];
        body = card(`${icon('checkCircle', 16)} Night roll call · ${fdateY(day)}`, h.beds.length ? `<form data-form="hRoll" class="stack"><div class="roll">${h.beds.map(b => { const away = h.outpasses.some(o => o.sid === b.sid && o.status === 'out'); return `<label class="stu" style="cursor:pointer"><input type="checkbox" class="check" name="p" value="${b.sid}" ${away ? 'disabled' : (!done || done.includes(b.sid)) ? 'checked' : ''}><div style="min-width:0"><div class="nm">${esc(nameOf(b.sid))}</div><div class="rl">${esc(b.roomId)} · bed ${b.bed}${away ? ' · on outpass' : ''}</div></div></label>`; }).join('')}</div>
      <div class="row wrap">${can('hostel', 'edit') ? `<button class="btn primary">${icon('check', 16)} ${done ? 'Update' : 'Save'} roll call</button>` : ''}<span class="tiny faint">Untick anyone missing; their parents are alerted.${done ? ` Saved: ${done.length} present.` : ''}</span></div></form>` : empty('No boarders', 'users'));
    }
    return `${pageHead('Hostel', `${occupied}/${capacity} beds occupied · ${inr(h.feePerQuarter)} per quarter`, `${tabs('hTab', [['rooms', 'Rooms'], ['outpass', `Outpasses${pending.length ? ` (${pending.length})` : ''}`], ['roll', 'Roll call']], t)}${can('hostel', 'create') ? `<button class="btn" data-act="hRoom">${icon('plus', 16)} Room</button>` : ''}`)}
  <div class="grid g4">${kpi('Boarders', occupied, `${capacity - occupied} beds free`, 'home')}${kpi('Awaiting warden', pending.length, 'Parent-approved outpasses', 'clock', pending.length ? 'warn' : '')}${kpi('Out / approved', out.length, 'Outpasses in progress', 'door')}${kpi('Roll call', h.rollCalls[todayISO()] ? 'Done' : 'Pending', 'Tonight', 'checkCircle', h.rollCalls[todayISO()] ? 'ok' : 'warn')}</div>
  ${body}`;
}
// ---------- inventory & assets ----------
export function inventory() {
    const inv = S.inventory;
    const t = ui.iTab || 'stock';
    const low = inv.items.filter(i => i.stock < i.reorder);
    const value = inv.items.reduce((a, i) => a + i.stock * i.price, 0);
    const assetValue = inv.assets.filter(a => a.condition !== 'Disposed').reduce((a, x) => a + bookValue(x), 0);
    let body = '';
    if (t === 'stock')
        body = card(`${icon('layers', 16)} Stock`, inv.items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Item</th><th class="hide-sm">Category</th><th class="num">In stock</th><th class="num hide-sm">Reorder at</th><th style="width:18%"></th><th></th></tr></thead><tbody>${inv.items.map(i => `<tr><td><b class="small">${esc(i.name)}</b><div class="tiny faint">${inr(i.price)} / ${esc(i.unit)}</div></td><td class="hide-sm small">${esc(i.category)}</td>
    <td class="num ${i.stock < i.reorder ? 'bad-t' : ''}">${i.stock} ${esc(i.unit)}</td><td class="num hide-sm">${i.reorder}</td><td>${progress(Math.min(100, i.stock / Math.max(1, i.reorder * 2) * 100), i.stock < i.reorder ? 'bad' : '')}</td>
    <td class="right"><div class="row" style="justify-content:flex-end">${can('inventory', 'edit') ? `<button class="btn sm" data-act="iIssue" data-id="${i.id}">Issue</button>` : ''}${can('inventory', 'create') ? `<button class="btn sm ghost" data-act="iBuy" data-id="${i.id}">Order</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : empty('No items yet', 'layers'));
    if (t === 'purchases')
        body = card(`${icon('briefcase', 16)} Purchase requests`, inv.purchases.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Item</th><th class="num">Qty</th><th class="hide-sm">Vendor</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead><tbody>${inv.purchases.map(p => {
            const it = inv.items.find(i => i.id === p.itemId);
            return `<tr><td class="small"><b>${esc(it?.name ?? '')}</b><div class="tiny faint">${esc(p.by)} · ${ago(p.at)}</div></td><td class="num">${p.qty}</td><td class="hide-sm small">${esc(p.vendor)}</td><td class="num">${inr(p.amount)}</td>
    <td>${chip(p.status, p.status === 'received' ? 'ok' : p.status === 'rejected' ? 'bad' : p.status === 'approved' ? 'info' : 'warn')}</td>
    <td class="right"><div class="row" style="justify-content:flex-end">${p.status === 'requested' && can('inventory', 'approve') ? `<button class="btn sm primary" data-act="iDecide" data-id="${p.id}" data-ok="1">Approve</button><button class="btn sm ghost" data-act="iDecide" data-id="${p.id}" data-ok="0">Reject</button>` : ''}${p.status === 'approved' && can('inventory', 'edit') ? `<button class="btn sm" data-act="iReceive" data-id="${p.id}">Mark received</button>` : ''}</div></td></tr>`;
        }).join('')}</tbody></table></div>` : empty('No purchase requests', 'briefcase'));
    if (t === 'assets')
        body = card(`${icon('award', 16)} Asset register`, inv.assets.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Tag</th><th>Asset</th><th class="hide-sm">Location</th><th class="num hide-sm">Cost</th><th class="num">Book value</th><th>Condition</th></tr></thead><tbody>${inv.assets.map(a => `<tr><td class="mono small">${esc(a.tag)}</td><td class="small"><b>${esc(a.name)}</b><div class="tiny faint">Bought ${fdateY(a.purchased)} · ${a.lifeYears}-year life</div></td><td class="hide-sm small">${esc(a.location)}</td><td class="num hide-sm">${inr(a.cost)}</td><td class="num">${a.condition === 'Disposed' ? '—' : inr(bookValue(a))}</td>
    <td>${can('inventory', 'edit') ? `<select class="input sm" style="width:auto" data-change="iCond" data-id="${a.id}">${['Good', 'Needs repair', 'Disposed'].map(c => `<option ${c === a.condition ? 'selected' : ''}>${c}</option>`).join('')}</select>` : chip(a.condition, a.condition === 'Good' ? 'ok' : 'warn')}</td></tr>`).join('')}</tbody></table></div>` : empty('No assets registered', 'award'));
    return `${pageHead('Inventory & assets', 'Stores, purchase approvals and the fixed-asset register.', `${tabs('iTab', [['stock', 'Stock'], ['purchases', 'Purchases'], ['assets', 'Assets']], t)}${can('inventory', 'create') ? `<button class="btn" data-act="${t === 'assets' ? 'iAsset' : 'iItem'}">${icon('plus', 16)} ${t === 'assets' ? 'Asset' : 'Item'}</button>` : ''}`)}
  <div class="grid g4">${kpi('Items', inv.items.length, `${inrK(value)} in stock`, 'layers')}${kpi('Below reorder', low.length, low.map(i => i.name).slice(0, 2).join(', ') || 'All stocked', 'alert', low.length ? 'bad' : 'ok')}${kpi('Pending approval', inv.purchases.filter(p => p.status === 'requested').length, 'Purchase requests', 'briefcase')}${kpi('Asset book value', inrK(assetValue), `${inv.assets.length} assets`, 'award')}</div>
  ${body}`;
}
const formModal = (title, form, fields, submit) => openModal(`${modalHead(title)}<form class="stack" data-form="${form}">${fields}<div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${submit}</button></div></form>`);
export const school2Actions = {
    certNew: () => certModal(),
    certCreate: (fd) => done(B.requestCertificate({ sid: fd.sid, kind: fd.kind, purpose: fd.purpose || '' }), closeModal),
    tcClear: (d) => done(PR.clearTc(d.id || '', d.k || '')),
    certIssue: (d) => { const c = S.certificates?.find(x => x.id === d.id); if (!c)
        return; if (c.kind === 'tc') {
        const wait = exitClearance(c.sid).filter(x => !c.clear?.[x.dept]);
        if (wait.length)
            return toast(`<strong>Not cleared yet</strong><div class="tiny muted">${wait.map(b => esc(`${b.dept}: ${b.ok ? 'awaiting sign-off' : b.detail}`)).join(' · ')}</div>`, 'bad', 7000);
        tcModal(c);
        return;
    } done(B.issueCertificate(c.id), () => { const n = S.certificates.find(x => x.id === c.id); if (n?.status === 'issued')
        setTimeout(() => printCertificate(n), 50); }); },
    certIssueTc: (fd) => done(B.issueCertificate(fd.id, { leavingDate: fd.leavingDate, reason: fd.reason, conduct: fd.conduct, promoted: fd.promoted, lastClass: '' }), closeModal),
    certReject: async (d) => { const reason = await ask('Reject this request?', 'The requester sees the reason.', { ok: 'Reject', danger: true, input: 'Reason, e.g. dues pending', required: true }); if (typeof reason === 'string')
        done(B.rejectCertificate(d.id || '', reason)); },
    certPrint: (d) => { const c = S.certificates?.find(x => x.id === d.id); if (c)
        printCertificate(c); },
    rcSec: (_d, el) => { ui.rcSec = el.value; rerender(); },
    rcPrint: (d) => { const s = S.students.find(x => x.id === d.id); if (s)
        printReportCards([s]); },
    rcPrintAll: (d) => { const l = studentsOf(d.sec || ''); if (l.length)
        printReportCards(l); },
    // hostel
    hRoom: () => formModal('Add room', 'hRoomSave', `<div class="form-grid"><label class="field">Block<input class="input" name="block" placeholder="e.g. Boys block" required></label><label class="field">Room number<input class="input" name="room" required></label><label class="field">Beds<input class="input" type="number" name="beds" min="1" max="12" value="4"></label><label class="field">For<select class="input" name="gender"><option value="M">Boys</option><option value="F">Girls</option></select></label></div>`, 'Add room'),
    hRoomSave: (fd) => done(B.addRoom({ block: fd.block, room: fd.room, beds: Number(fd.beds), gender: fd.gender }), closeModal),
    hAllot: (d) => { const r = S.hostel.rooms.find(x => x.id === d.id); if (!r)
        return; const taken = new Set(S.hostel.beds.map(b => b.sid)); const opts = activeStudents().filter(s => s.gender === r.gender && !taken.has(s.id)).map(s => `<option value="${s.id}">${esc(s.name)} · ${s.sec}</option>`).join(''); formModal(`Allot a bed in ${r.room}`, 'hAllotSave', `<input type="hidden" name="room" value="${r.id}"><label class="field">Student<select class="input" name="sid" required>${opts}</select></label><p class="tiny faint" style="margin:0">The hostel fee (${inr(S.hostel.feePerQuarter)} a quarter) is raised for the remaining quarters.</p>`, 'Allot'); },
    hAllotSave: (fd) => done(B.allocateBed(fd.sid, fd.room), closeModal),
    hVacate: async (d) => { if (await ask(`Vacate ${nameOf(d.id || '')}'s bed?`, 'The bed becomes free and later hostel fees are not raised.', { ok: 'Vacate', danger: true }))
        done(B.vacateBed(d.id || '')); },
    hOp: (d) => done(B.decideOutpass(d.id || '', d.ok === '1')),
    hGate: (d) => done(B.gateOutpass(d.id || '', d.dir)),
    hRoll: (fd) => done(B.saveRollCall(todayISO(), [].concat(fd.p || []))),
    // inventory
    iItem: () => formModal('Add stock item', 'iItemSave', `<div class="form-grid"><label class="field full">Name<input class="input" name="name" required></label><label class="field">Category<input class="input" name="category" placeholder="Stationery"></label><label class="field">Unit<input class="input" name="unit" value="pcs"></label><label class="field">Opening stock<input class="input" type="number" name="stock" min="0" value="0"></label><label class="field">Reorder at<input class="input" type="number" name="reorder" min="0" value="10"></label><label class="field">Unit price (₹)<input class="input" type="number" name="price" min="0" value="0"></label></div>`, 'Add item'),
    iItemSave: (fd) => done(B.addItem({ name: fd.name, category: fd.category, unit: fd.unit, stock: Number(fd.stock), reorder: Number(fd.reorder), price: Number(fd.price) }), closeModal),
    iBuy: (d) => { const it = S.inventory.items.find(i => i.id === d.id); if (!it)
        return; formModal(`Order ${it.name}`, 'iBuySave', `<input type="hidden" name="item" value="${it.id}"><div class="form-grid"><label class="field">Quantity (${esc(it.unit)})<input class="input" type="number" name="qty" min="1" value="${Math.max(1, it.reorder * 2 - it.stock)}" required></label><label class="field">Vendor<input class="input" name="vendor" placeholder="Supplier name"></label></div><p class="tiny faint" style="margin:0">At ${inr(it.price)} per ${esc(it.unit)}. Needs approval before ordering.</p>`, 'Request purchase'); },
    iBuySave: (fd) => done(B.requestPurchase({ itemId: fd.item, qty: Number(fd.qty), vendor: fd.vendor }), closeModal),
    iDecide: (d) => decideRef(d.id || '', d.ok === '1'),
    iReceive: (d) => done(B.receivePurchase(d.id || '')),
    iIssue: (d) => { const it = S.inventory.items.find(i => i.id === d.id); if (!it)
        return; formModal(`Issue ${it.name}`, 'iIssueSave', `<input type="hidden" name="item" value="${it.id}"><div class="form-grid"><label class="field">Quantity (${it.stock} in stock)<input class="input" type="number" name="qty" min="1" max="${it.stock}" value="1" required></label><label class="field">To<input class="input" name="to" placeholder="e.g. Class 8A, Science lab" required></label></div>`, 'Issue'); },
    iIssueSave: (fd) => done(B.issueStock({ itemId: fd.item, qty: Number(fd.qty), to: fd.to }), closeModal),
    iAsset: () => formModal('Register asset', 'iAssetSave', `<div class="form-grid"><label class="field full">Asset<input class="input" name="name" required></label><label class="field">Location<input class="input" name="location"></label><label class="field">Purchased on<input class="input" type="date" name="purchased" value="${todayISO()}"></label><label class="field">Cost (₹)<input class="input" type="number" name="cost" min="1" required></label><label class="field">Useful life (years)<input class="input" type="number" name="life" min="1" max="50" value="5" required></label></div>`, 'Register'),
    iAssetSave: (fd) => done(B.addAsset({ name: fd.name, location: fd.location, purchased: fd.purchased, cost: Number(fd.cost), lifeYears: Number(fd.life) }), closeModal),
    iCond: (d, el) => done(B.setAssetCondition(d.id || '', el.value)),
};
