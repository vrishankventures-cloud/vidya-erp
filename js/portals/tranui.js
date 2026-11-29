import { S, me, student, todayISO, can } from '../store.js';
import { TR, ridersOf, runList, tripLog, vehicleOf, fareFor, routeOf } from '../transport.js';
import { LB, isbnValid, memberRule, loansOf, memberName } from '../library.js';
import { ui, icon, esc, chip, kpi, card, pageHead, tabs, empty, toast, toastEvent, rerender, openModal, closeModal, modalHead, ask, fdate, fdateY, ago, progress } from '../ui.js';
const done = (r, after) => { if (r.error && !r.ev) {
    toast(esc(r.error), 'bad', 6000);
    return;
} if (r.ev)
    toastEvent(r.ev); after?.(); rerender(); };
const days = (d) => Math.round((Date.parse(d) - Date.parse(todayISO())) / 86400000);
const expChip = (label, d) => chip(`${label} ${fdate(d)}`, days(d) < 0 ? 'bad' : days(d) <= 30 ? 'warn' : 'ok');
const rs = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
// ---------- School → Transport ----------
export function transportView() {
    const t = ui.trTab || 'today';
    const head = pageHead('Transport', `${S.routes.length} routes · ${S.students.filter(s => s.route && !s.left).length} riders`, tabs('trTab', [['today', 'Today'], ['routes', 'Routes'], ['fleet', 'Fleet & crew'], ['allocate', 'Allocation'], ['logs', 'Fuel & service']], t));
    if (t === 'routes')
        return head + routesTab();
    if (t === 'fleet')
        return head + fleetTab();
    if (t === 'allocate')
        return head + allocateTab();
    if (t === 'logs')
        return head + logsTab();
    return head + todayTab();
}
function todayTab() {
    return `<div class="grid g3">${S.routes.map(r => {
        const am = tripLog(todayISO(), r.id, 'am');
        const pm = tripLog(todayISO(), r.id, 'pm');
        const riders = ridersOf(r.id);
        const pos = S.busPos?.[r.id];
        const n = (l, k) => l ? Object.values(l.marks).filter(m => m.s === k).length : 0;
        const flags = riders.filter(s => am?.marks[s.id]?.s === 'boarded' && S.att[todayISO()]?.[s.sec]?.submitted && S.att[todayISO()][s.sec].marks[s.id] === 'A');
        return `<article class="card stack"><div class="row between"><b>${r.id} · ${esc(r.name)}</b>${chip(`${riders.length}/${r.capacity}`)}</div>
      <div class="small">Morning: ${am ? `${n(am, 'boarded')} boarded, ${n(am, 'absent')} absent${am.end ? ` · ended ${am.end}` : ' · running'}` : '<span class="faint">not started</span>'}</div>
      <div class="small">Afternoon: ${pm ? `${n(pm, 'dropped')} dropped of ${n(pm, 'boarded') + n(pm, 'dropped')}${pm.end ? ` · ended ${pm.end}` : ' · running'}` : '<span class="faint">not started</span>'}</div>
      <div class="tiny faint">${pos ? `Last position ${ago(pos.at)} · ${pos.src === 'gps' ? 'GPS tracker' : 'attendant’s phone'}` : 'No position yet'}</div>
      ${flags.length ? `<div class="notice" style="margin:0">${icon('alert', 14)}<div class="small"><b>Boarded but absent in class:</b> ${flags.map(s => esc(s.name)).join(', ')}</div></div>` : ''}</article>`;
    }).join('') || card('', empty('No routes', 'bus'))}</div>`;
}
function routesTab() {
    return `<div class="row" style="margin-bottom:12px">${can('transport', 'edit') ? `<button class="btn primary" data-act="trRoute">${icon('plus', 14)} New route</button>` : ''}</div><div class="grid g3">${S.routes.map(r => {
        const riders = ridersOf(r.id);
        const v = vehicleOf(r);
        return `<article class="card stack"><div class="row between"><div><b>${r.id} · ${esc(r.name)}</b><div class="tiny faint">${esc(r.vehicle)} · driver ${esc(r.driver)} · attendant ${esc(r.attendant)}</div></div>${can('transport', 'edit') ? `<button class="btn sm ghost" data-act="trRoute" data-id="${r.id}">${icon('pen', 12)}</button>` : ''}</div>
      ${progress(riders.length / r.capacity * 100)}
      <div class="list">${r.stops.map(([n, tm]) => `<div class="item" style="padding:6px 0"><span class="mono tiny faint" style="width:44px">${tm}</span><span class="small grow">${esc(n)}</span><span class="tiny faint">${riders.filter(s => s.stop === n).length} · ${rs(fareFor(r, n))}</span></div>`).join('')}</div>
      ${v ? `<div class="row wrap">${expChip('Fitness', v.fitness)}${expChip('Permit', v.permit)}${expChip('Insurance', v.insurance)}${expChip('PUC', v.puc)}</div>` : ''}
      <button class="btn sm ghost" data-act="trRoster" data-id="${r.id}">${icon('print', 12)} Roster</button></article>`;
    }).join('')}</div>`;
}
function routeModal(r) {
    const stops = r ? r.stops.map(([n, t], i) => ({ n, t, f: r.fares?.[n] ?? '', p: r.points?.[i] })) : [{ n: '', t: '07:00', f: '', p: undefined }, { n: 'School gate', t: '08:00', f: '', p: undefined }];
    const row = (s, i) => `<tr><td><input class="input sm" name="sn${i}" value="${esc(s.n)}"></td><td><input class="input sm" type="time" name="st${i}" value="${s.t}"></td><td><input class="input sm" type="number" min="0" name="sf${i}" value="${s.f}" placeholder="${rs(fareFor(r ?? {}, ''))}"></td><td><input class="input sm" name="sp${i}" value="${s.p ? s.p.join(', ') : ''}" placeholder="lat, lng"></td></tr>`;
    openModal(`${modalHead(r ? `Route ${r.id}` : 'New route', 'Vehicle, crew, stops, times and the fare per instalment by stop')}<form class="stack" data-form="trRouteSave"><input type="hidden" name="id" value="${r?.id ?? ''}">
    <div class="form-grid"><label class="field full">Name<input class="input" name="name" value="${esc(r?.name ?? '')}" required></label>
    <label class="field">Vehicle<select class="input" name="vehicleId">${(S.vehicles ?? []).map(v => `<option value="${v.id}" ${v.id === r?.vehicleId ? 'selected' : ''}>${esc(v.reg)} (${v.capacity})</option>`).join('')}</select></label>
    <label class="field">Driver<select class="input" name="driverId">${(S.crew ?? []).filter(c => c.role === 'driver').map(c => `<option value="${c.id}" ${c.id === r?.driverId ? 'selected' : ''}>${esc(c.name)}${c.police !== 'Verified' ? ' (verification pending)' : ''}</option>`).join('')}</select></label>
    <label class="field">Attendant<select class="input" name="attendantId">${(S.crew ?? []).filter(c => c.role === 'attendant').map(c => `<option value="${c.id}" ${c.id === r?.attendantId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Stop</th><th>Time</th><th>Fare</th><th>Map point</th></tr></thead><tbody>${[...stops, ...Array.from({ length: 2 }, () => ({ n: '', t: '', f: '', p: undefined }))].map(row).join('')}</tbody></table></div>
    <p class="tiny faint" style="margin:0">Leave the fare blank to use the fee structure’s transport head. Map points place the live bus on the parent’s map.</p>
    <div class="modal-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Save route</button></div></form>`, 'wide');
}
function fleetTab() {
    const ed = can('transport', 'edit');
    return `<div class="grid g-main">${card(`${icon('bus', 16)} Vehicles`, `<div class="table-wrap"><table class="table"><thead><tr><th>Vehicle</th><th>Seats</th><th>Certificates</th><th></th></tr></thead><tbody>${(S.vehicles ?? []).map(v => `<tr><td><b class="small">${esc(v.reg)}</b><div class="tiny faint">${esc(v.gps ?? 'no tracker')}${v.gpsDevice ? ` · device ${esc(v.gpsDevice)}` : ''}</div></td><td class="num">${v.capacity}</td><td><div class="row wrap" style="gap:4px">${expChip('Fitness', v.fitness)}${expChip('Permit', v.permit)}${expChip('Insurance', v.insurance)}${expChip('PUC', v.puc)}</div></td><td class="right">${ed ? `<button class="btn sm ghost" data-act="trVeh" data-id="${v.id}">${icon('pen', 12)}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>${ed ? `<button class="btn sm" style="margin-top:10px" data-act="trVeh">${icon('plus', 12)} Add vehicle</button>` : ''}`)}
    ${card(`${icon('users', 16)} Drivers and attendants`, `<div class="list">${(S.crew ?? []).map(c => `<div class="item"><div class="grow"><div class="t small">${esc(c.name)} · ${c.role}</div><div class="s">${esc(c.phone || 'no phone')}${c.licence ? ` · licence ${esc(c.licence)} to ${fdate(c.licenceExpiry)}` : ''}</div></div>${chip(c.police, c.police === 'Verified' ? 'ok' : 'warn')}${ed ? `<button class="btn sm ghost" data-act="trCrew" data-id="${c.id}">${icon('pen', 12)}</button>` : ''}</div>`).join('')}</div>${ed ? `<button class="btn sm" style="margin-top:10px" data-act="trCrew">${icon('plus', 12)} Add crew</button>` : ''}`)}</div>`;
}
function allocateTab() {
    const q = String(ui.trQ || '').toLowerCase();
    const list = S.students.filter(s => !s.left && (!q || `${s.name} ${s.adm} ${s.sec}`.toLowerCase().includes(q))).slice(0, 30);
    return card(`${icon('users', 16)} Allocation`, `<div class="search" style="margin-bottom:12px">${icon('search', 18)}<input class="input" placeholder="Search student" value="${esc(String(ui.trQ || ''))}" data-change="trSearch"></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Route and stop</th><th></th></tr></thead><tbody>${list.map(s => `<tr><td class="small"><b>${esc(s.name)}</b><div class="tiny faint">${s.sec} · ${esc(s.adm)}</div></td>
      <td><select class="input sm" style="width:auto" id="al-${s.id}"><option value="">No bus</option>${S.routes.map(r => r.stops.slice(0, -1).map(([n]) => `<option value="${r.id}|${esc(n)}" ${s.route === r.id && s.stop === n ? 'selected' : ''}>${r.id} · ${esc(n)} (${rs(fareFor(r, n))})</option>`).join('')).join('')}</select></td>
      <td class="right">${can('transport', 'edit') ? `<button class="btn sm" data-act="trAlloc" data-id="${s.id}">Save</button>` : ''}</td></tr>`).join('')}</tbody></table></div><p class="tiny faint" style="margin:8px 0 0">Changing a route cancels the future unpaid transport instalments and raises new ones at the stop’s fare.</p>`);
}
function logsTab() {
    const log = (S.vehicleLog ?? []).slice().sort((a, b) => b.date.localeCompare(a.date));
    return `<div class="grid g-main">${card(`${icon('file', 16)} Fuel, service and repairs`, log.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Vehicle</th><th>Kind</th><th class="num">Odometer</th><th class="num">Amount</th></tr></thead><tbody>${log.map(l => `<tr><td class="small">${fdate(l.date)}</td><td class="small">${esc(S.vehicles?.find(v => v.id === l.vehicleId)?.reg ?? '')}</td><td class="small">${l.kind}${l.litres ? ` · ${l.litres} L` : ''}</td><td class="num">${l.odometer}</td><td class="num">${rs(l.amount)}</td></tr>`).join('')}</tbody></table></div>` : empty('Nothing logged', 'file'))}
    ${can('transport', 'edit') ? card(`${icon('plus', 16)} Log`, `<form class="stack" data-form="trLog"><div class="form-grid"><label class="field">Vehicle<select class="input" name="vehicleId">${(S.vehicles ?? []).map(v => `<option value="${v.id}">${esc(v.reg)}</option>`).join('')}</select></label><label class="field">Kind<select class="input" name="kind"><option value="fuel">Fuel</option><option value="service">Service</option><option value="repair">Repair</option></select></label><label class="field">Date<input class="input" type="date" name="date" value="${todayISO()}" max="${todayISO()}"></label><label class="field">Odometer (km)<input class="input" type="number" name="odometer" required></label><label class="field">Litres<input class="input" type="number" step="0.1" name="litres"></label><label class="field">Amount<input class="input" type="number" name="amount" required></label><label class="field full">Note<input class="input" name="note"></label></div><button class="btn primary" style="width:max-content">Save</button></form>`) : ''}</div>`;
}
// ---------- School → Bus run (attendant) ----------
export function busRun() {
    const mine = S.routes.filter(r => S.crew?.find(c => c.id === r.attendantId)?.staffId === me());
    const list = mine.length ? mine : can('transport', 'edit') ? S.routes : [];
    const r = list.find(x => x.id === ui.brRoute) ?? list[0];
    if (!r)
        return `${pageHead('Bus run')}${card('', empty('You are not the attendant on any route.', 'bus'))}`;
    const trip = ui.brTrip === 'pm' ? 'pm' : new Date().getHours() >= 12 ? 'pm' : ui.brTrip || 'am';
    const rows = runList(r.id, trip);
    const log = tripLog(todayISO(), r.id, trip);
    return `${pageHead(`Bus run · ${r.id}`, `${esc(r.name)} · ${esc(r.vehicle)}`, `${list.length > 1 ? `<select class="input sm" style="width:auto" data-change="brPick">${list.map(x => `<option ${x === r ? 'selected' : ''}>${x.id}</option>`).join('')}</select>` : ''}${tabs('brTrip', [['am', 'Morning'], ['pm', 'Afternoon']], trip)}`)}
  <div class="grid g3">${kpi('On the list', rows.length, '', 'users')}${kpi(trip === 'am' ? 'Boarded' : 'Dropped', rows.filter(x => x.mark === (trip === 'am' ? 'boarded' : 'dropped')).length, '', 'checkCircle', 'ok')}${kpi('Not marked', rows.filter(x => !x.mark).length, log?.end ? `Ended ${log.end}` : 'Mark each rider', 'clock', 'warn')}</div>
  ${card(`${icon('bus', 16)} Riders by stop`, `<div class="list">${rows.map(x => `<div class="item"><div class="grow"><div class="t small">${esc(x.s.name)} <span class="tiny faint">${x.s.sec}</span></div><div class="s">${esc(x.stop)} · ${x.time}${x.onLeave ? ' · on leave today' : ''}${x.inClass === 'A' ? ' · absent in class' : ''}</div></div>
    ${x.mark ? chip(x.mark, x.mark === 'absent' ? 'bad' : 'ok') : ''}
    <div class="row">${trip === 'am' || !x.mark ? `<button class="btn sm ${x.mark === 'boarded' ? 'primary' : ''}" data-act="brMark" data-k="${r.id}" data-v="${trip}" data-id="${x.s.id}" data-m="boarded">On</button><button class="btn sm ghost" data-act="brMark" data-k="${r.id}" data-v="${trip}" data-id="${x.s.id}" data-m="absent">Absent</button>` : ''}${trip === 'pm' && x.mark === 'boarded' ? `<button class="btn sm primary" data-act="brMark" data-k="${r.id}" data-v="${trip}" data-id="${x.s.id}" data-m="dropped">Dropped</button>` : ''}</div></div>`).join('') || empty('No riders', 'users')}</div>
    <div class="row wrap" style="margin-top:12px"><button class="btn" data-act="brPos" data-k="${r.id}">${icon('pin', 14)} Send location</button><button class="btn primary" data-act="brEnd" data-k="${r.id}" data-v="${trip}">End trip</button><span class="tiny faint">Each mark carries your phone’s location; parents are told at once.</span></div>`)}`;
}
// ---------- School → Library ----------
export function libraryView() {
    const t = ui.lbTab || 'desk';
    const out = S.loans.filter(l => !l.returned);
    const over = out.filter(l => l.due < todayISO());
    const head = pageHead('Library', `${S.books.reduce((a, b) => a + b.copies, 0)} copies · ${out.length} on loan · ${over.length} overdue`, tabs('lbTab', [['desk', 'Issue & return'], ['catalogue', 'Catalogue'], ['loans', 'Loans'], ['stock', 'Stock check'], ['rules', 'Rules']], t));
    if (t === 'catalogue')
        return head + catalogueTab();
    if (t === 'loans')
        return head + loansTab();
    if (t === 'stock')
        return head + stockTab();
    if (t === 'rules')
        return head + rulesTab();
    const mid = ui.lbMember;
    const ml = mid ? loansOf(mid) : [];
    const rule = mid ? memberRule(mid) : null;
    const members = [...S.students.filter(s => !s.left).map(s => ({ id: s.id, label: `${s.name} · ${s.sec}` })), ...S.staff.filter(x => !x.left).map(x => ({ id: x.id, label: `${x.name} · staff` }))];
    return head + `<div class="grid g-main">
    ${card(`${icon('send', 16)} Issue`, `<form class="stack" data-form="lbIssue"><label class="field">Member<select class="input" name="member" data-change="lbMemberPick"><option value="">Choose…</option>${members.map(m => `<option value="${m.id}" ${m.id === mid ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></label>
      ${rule ? `<p class="tiny faint" style="margin:0">${ml.length}/${rule.max} held · ${rule.days}-day loans${ml.some(l => l.due < todayISO()) ? ' · <b style="color:var(--bad)">has an overdue book</b>' : ''}</p>` : ''}
      <label class="field">Accession number (scan)<input class="input mono" name="acc" placeholder="ACC-00001" autocomplete="off" required></label><button class="btn primary" style="width:max-content">Issue</button></form>`)}
    ${card(`${icon('download', 16)} Return`, `<form class="stack" data-form="lbReturn"><label class="field">Accession number (scan)<input class="input mono" name="acc" placeholder="ACC-00001" autocomplete="off" required></label><button class="btn primary" style="width:max-content">Return</button></form>
      <p class="tiny faint" style="margin:8px 0 0">Late returns add ₹${S.libraryPolicy?.finePerDay}/day to the student’s fee dues. A reserved title is held for the next person for ${S.libraryPolicy?.holdDays} days.</p>`)}</div>`;
}
function catalogueTab() {
    const q = String(ui.lbQ || '').toLowerCase();
    const list = S.books.filter(b => !q || `${b.title} ${b.author} ${b.isbn} ${b.cat}`.toLowerCase().includes(q));
    return `<div class="grid g-main">${card(`${icon('library', 16)} Catalogue`, `<div class="search" style="margin-bottom:12px">${icon('search', 18)}<input class="input" placeholder="Search title, author or ISBN" value="${esc(String(ui.lbQ || ''))}" data-change="lbSearch"></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Title</th><th class="hide-sm">ISBN</th><th class="num">Copies</th><th class="num">In</th><th class="num">Waiting</th></tr></thead><tbody>${list.map(b => `<tr><td class="small"><b>${esc(b.title)}</b><div class="tiny faint">${esc(b.author)} · ${esc(b.cat)}${b.digitalUrl ? ` · <a href="${esc(b.digitalUrl)}" target="_blank" rel="noopener noreferrer">digital</a>` : ''}</div></td><td class="small mono hide-sm">${esc(b.isbn || '—')}</td><td class="num">${b.copies}</td><td class="num">${b.available}</td><td class="num">${b.reservations.length || ''}</td></tr>`).join('')}</tbody></table></div>`)}
    ${can('library', 'edit') ? card(`${icon('plus', 16)} Add books`, `<form class="stack" data-form="lbAdd"><div class="row"><label class="field grow">ISBN<input class="input mono" name="isbn" id="lbIsbn"></label><button type="button" class="btn sm" style="align-self:end" data-act="lbLookup">Look up</button></div>
      <label class="field">Title<input class="input" name="title" id="lbTitle" required></label><label class="field">Author<input class="input" name="author" id="lbAuthor" required></label>
      <div class="form-grid"><label class="field">Category<input class="input" name="cat" placeholder="Fiction, Science…"></label><label class="field">Copies<input class="input" type="number" min="1" name="copies" value="1"></label><label class="field">Price (for lost books)<input class="input" type="number" min="0" name="price"></label><label class="field">Digital link<input class="input" type="url" name="digitalUrl" placeholder="https://…"></label></div>
      <p class="tiny faint" style="margin:0">Look up asks Open Library for the title and author by ISBN; only the ISBN is sent.</p><button class="btn primary" style="width:max-content">Accession and add</button></form>`) : ''}</div>`;
}
function loansTab() {
    const out = S.loans.filter(l => !l.returned).sort((a, b) => a.due.localeCompare(b.due));
    const ed = can('library', 'edit');
    return card(`${icon('book', 16)} On loan`, out.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Book</th><th>Member</th><th>Due</th><th></th></tr></thead><tbody>${out.map(l => {
        const b = S.books.find(x => x.id === l.bookId);
        const od = l.due < todayISO();
        return `<tr><td class="small"><b>${esc(b?.title ?? '')}</b><div class="tiny faint mono">${esc(l.acc ?? '')}</div></td><td class="small">${esc(memberName(l.sid))}</td><td>${chip(fdate(l.due), od ? 'bad' : '')}${l.renewals ? `<div class="tiny faint">renewed ${l.renewals}×</div>` : ''}</td><td class="right">${ed ? `<button class="btn sm" data-act="lbRenew" data-id="${l.id}">Renew</button><button class="btn sm ghost" data-act="lbLost" data-id="${l.id}">Lost</button>` : ''}</td></tr>`;
    }).join('')}</tbody></table></div>` : empty('Nothing on loan', 'book'));
}
function stockTab() {
    const last = S.libraryStock;
    return card(`${icon('checkCircle', 16)} Stock verification`, `${last ? `<p class="small">Last check ${fdateY(new Date(last.at).toISOString().slice(0, 10))} by ${esc(last.by)}: ${last.scanned} scanned, ${last.missing.length} missing${last.missing.length ? ` (${esc(last.missing.slice(0, 8).join(', '))}${last.missing.length > 8 ? '…' : ''})` : ''}.</p>` : ''}
    <form class="stack" data-form="lbStock"><label class="field">Scanned accession numbers<textarea class="input mono" name="accs" rows="8" placeholder="Scan each copy on the shelf; one per line"></textarea></label><p class="tiny faint" style="margin:0">Copies recorded as on the shelf but not scanned are marked missing. Books on loan aren’t affected.</p>${can('library', 'edit') ? '<button class="btn primary" style="width:max-content">Verify</button>' : ''}</form>`);
}
function rulesTab() {
    const p = S.libraryPolicy;
    const ed = can('library', 'approve') || can('library', 'edit');
    const f = (n, l, v) => `<label class="field">${l}<input class="input" type="number" min="0" name="${n}" value="${v}" ${ed ? '' : 'disabled'}></label>`;
    return card(`${icon('settings', 16)} Member rules`, `<form class="stack" data-form="lbRules"><div class="form-grid">${f('sd', 'Student loan (days)', p.loanDays.student)}${f('td', 'Staff loan (days)', p.loanDays.staff)}${f('mp', 'Books: Classes 1–5', p.maxBooks.primary)}${f('mm', 'Books: Classes 6–8', p.maxBooks.middle)}${f('ms', 'Books: Classes 9–12', p.maxBooks.secondary)}${f('mt', 'Books: staff', p.maxBooks.staff)}${f('fine', 'Fine per day (₹)', p.finePerDay)}${f('ren', 'Renewals allowed', p.maxRenewals)}${f('lost', 'Lost book (₹, when no price)', p.lostFlat)}${f('hold', 'Reservation hold (days)', p.holdDays)}</div>${ed ? '<button class="btn primary" style="width:max-content">Save</button>' : ''}</form>`);
}
// ---------- Parent → Bus helpers ----------
export function busStatus(sid) {
    const s = student(sid);
    const r = routeOf(s.route);
    if (!r)
        return { stopIdx: 0, live: '' };
    const stopIdx = Math.max(0, r.stops.findIndex(x => x[0] === s.stop));
    const am = tripLog(todayISO(), r.id, 'am')?.marks[sid];
    const pm = tripLog(todayISO(), r.id, 'pm')?.marks[sid];
    const board = pm?.s === 'dropped' ? `Dropped at ${pm.at}` : pm?.s === 'boarded' ? `On the way home since ${pm.at}` : am?.s === 'boarded' ? `Boarded at ${am.at}` : am?.s === 'absent' ? 'Not on the bus this morning' : undefined;
    const pos = S.busPos?.[r.id];
    return { stopIdx, board, live: pos && Date.now() - pos.at < 5 * 60000 ? `Live · ${pos.src === 'gps' ? 'GPS tracker' : 'attendant’s phone'} · ${ago(pos.at)}` : '' };
}
const getLoc = () => new Promise(res => {
    if (!navigator.geolocation)
        return res(undefined);
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }), () => res(undefined), { enableHighAccuracy: true, timeout: 5000, maximumAge: 30000 });
});
export const tranActions = {
    trSearch: (_d, el) => { ui.trQ = el.value; rerender(); },
    trRoute: (d) => routeModal(d.id ? routeOf(d.id) : undefined),
    trRouteSave: (fd) => {
        const stops = Object.keys(fd).filter(k => /^sn\d+$/.test(k)).map(k => { const i = k.slice(2); const [lat, lng] = String(fd[`sp${i}`] || '').split(',').map(x => Number(x.trim())); return { name: fd[k], time: fd[`st${i}`], fare: Number(fd[`sf${i}`]) || undefined, lat: lat || undefined, lng: lng || undefined }; }).filter(s => s.name?.trim());
        done(TR.saveRoute({ id: fd.id || undefined, name: fd.name, vehicleId: fd.vehicleId, driverId: fd.driverId, attendantId: fd.attendantId, stops }), closeModal);
    },
    trRoster: (d) => { const r = routeOf(d.id); if (!r)
        return; openModal(`${modalHead(`Roster · ${r.id}`, esc(r.name))}${r.stops.map(([n, t]) => { const k = ridersOf(r.id).filter(s => s.stop === n); return k.length ? `<h3 class="section-title">${t} · ${esc(n)}</h3><div class="list">${k.map(s => `<div class="item small">${esc(s.name)} · ${s.sec} · ${esc(s.guardian.name)} ${esc(s.guardian.phone)}</div>`).join('')}</div>` : ''; }).join('')}<div class="modal-foot"><button class="btn" data-act="close">Close</button><button class="btn primary" onclick="window.print()">Print</button></div>`, 'wide'); },
    trVeh: (d) => {
        const v = S.vehicles?.find(x => x.id === d.id);
        openModal(`${modalHead(v ? esc(v.reg) : 'Add vehicle', 'Certificates are reminded 30 days before they expire')}<form class="stack" data-form="trVehSave"><input type="hidden" name="id" value="${v?.id ?? ''}"><div class="form-grid"><label class="field">Registration<input class="input" name="reg" value="${esc(v?.reg ?? '')}" required></label><label class="field">Seats<input class="input" type="number" name="capacity" value="${v?.capacity ?? 40}"></label>${['fitness', 'permit', 'insurance', 'puc'].map(k => `<label class="field">${k === 'puc' ? 'Pollution certificate' : k[0].toUpperCase() + k.slice(1)} expiry<input class="input" type="date" name="${k}" value="${v?.[k] ?? ''}" required></label>`).join('')}<label class="field">GPS vendor<input class="input" name="gps" value="${esc(v?.gps ?? '')}" placeholder="AIS-140 vendor"></label><label class="field">Tracker device ID<input class="input" name="gpsDevice" value="${esc(v?.gpsDevice ?? '')}"></label></div><div class="modal-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Save</button></div></form>`);
    },
    trVehSave: (fd) => done(TR.saveVehicle({ id: fd.id || undefined, reg: fd.reg, capacity: Number(fd.capacity), fitness: fd.fitness, permit: fd.permit, insurance: fd.insurance, puc: fd.puc, gps: fd.gps, gpsDevice: fd.gpsDevice }), closeModal),
    trCrew: (d) => {
        const c = S.crew?.find(x => x.id === d.id);
        openModal(`${modalHead(c ? esc(c.name) : 'Add crew', 'Police verification is needed before a route')}<form class="stack" data-form="trCrewSave"><input type="hidden" name="id" value="${c?.id ?? ''}"><div class="form-grid"><label class="field">Name<input class="input" name="name" value="${esc(c?.name ?? '')}" required></label><label class="field">Role<select class="input" name="role"><option value="driver" ${c?.role === 'driver' ? 'selected' : ''}>Driver</option><option value="attendant" ${c?.role === 'attendant' ? 'selected' : ''}>Attendant</option></select></label><label class="field">Mobile<input class="input" name="phone" value="${esc(c?.phone ?? '')}"></label><label class="field">Police verification<select class="input" name="police"><option ${c?.police === 'Verified' ? 'selected' : ''}>Verified</option><option ${c?.police === 'Pending' ? 'selected' : ''}>Pending</option></select></label><label class="field">Licence no. (drivers)<input class="input" name="licence" value="${esc(c?.licence ?? '')}"></label><label class="field">Licence expiry<input class="input" type="date" name="licenceExpiry" value="${c?.licenceExpiry ?? ''}"></label><label class="field full">Staff login (attendant)<select class="input" name="staffId"><option value="">None</option>${S.staff.filter(x => !x.left).map(x => `<option value="${x.id}" ${x.id === c?.staffId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div><div class="modal-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Save</button></div></form>`);
    },
    trCrewSave: (fd) => done(TR.saveCrew({ id: fd.id || undefined, name: fd.name, role: fd.role === 'attendant' ? 'attendant' : 'driver', phone: fd.phone, police: fd.police === 'Verified' ? 'Verified' : 'Pending', licence: fd.licence, licenceExpiry: fd.licenceExpiry || undefined, staffId: fd.staffId || undefined }), closeModal),
    trAlloc: (d) => { const v = document.getElementById(`al-${d.id}`)?.value ?? ''; const [route, stop] = v.split('|'); done(TR.allocateBus(d.id || '', route || null, stop)); },
    trLog: (fd, f) => done(TR.logVehicle({ vehicleId: fd.vehicleId, kind: fd.kind, date: fd.date, odometer: Number(fd.odometer), litres: fd.litres ? Number(fd.litres) : undefined, amount: Number(fd.amount), note: fd.note }), () => f.reset()),
    brPick: (_d, el) => { ui.brRoute = el.value; rerender(); },
    brMark: async (d) => { const loc = await getLoc(); done(TR.markBoarding(d.k || '', d.v || 'am', d.id || '', d.m, loc)); },
    brPos: async (d) => { const loc = await getLoc(); if (!loc)
        return toast('Location is off on this phone.', 'bad'); done(TR.updatePosition(d.k || '', loc.lat, loc.lng, 'phone')); },
    brEnd: async (d) => { if (await ask('End the trip?', 'Every rider must be marked.', { ok: 'End trip' }))
        done(TR.endTrip(d.k || '', d.v || 'am')); },
    lbMemberPick: (_d, el) => { ui.lbMember = el.value || undefined; rerender(); },
    lbSearch: (_d, el) => { ui.lbQ = el.value; rerender(); },
    lbIssue: (fd, f) => { if (!fd.member)
        return toast('Choose the member.', 'bad'); done(LB.issue(fd.acc, fd.member), () => { f.querySelector('input[name=acc]').value = ''; }); },
    lbReturn: (fd, f) => done(LB.returnCopy(fd.acc), () => f.reset()),
    lbRenew: (d) => done(LB.renew(d.id || '')),
    lbLost: async (d) => { if (await ask('Mark the book lost?', 'The book’s price (or the flat charge) and any late fine are added to the student’s dues.', { ok: 'Mark lost', danger: true }))
        done(LB.markLost(d.id || '')); },
    lbStock: (fd) => done(LB.verifyStock(String(fd.accs || '').split(/\s+/))),
    lbRules: (fd) => { const n = (k) => Number(fd[k]); done(LB.saveLibraryRules({ loanDays: { student: n('sd'), staff: n('td') }, maxBooks: { primary: n('mp'), middle: n('mm'), secondary: n('ms'), staff: n('mt') }, finePerDay: n('fine'), maxRenewals: n('ren'), lostFlat: n('lost'), holdDays: n('hold') })); },
    lbAdd: (fd, f) => done(LB.addBook({ isbn: fd.isbn, title: fd.title, author: fd.author, cat: fd.cat, copies: Number(fd.copies), price: Number(fd.price) || undefined, digitalUrl: fd.digitalUrl || undefined }), () => f.reset()),
    lbLookup: async () => {
        const isbn = document.getElementById('lbIsbn')?.value.replace(/[-\s]/g, '') ?? '';
        if (!isbnValid(isbn))
            return toast('That ISBN has a wrong check digit.', 'bad');
        try {
            const r = await fetch(`https://openlibrary.org/isbn/${encodeURIComponent(isbn)}.json`);
            if (!r.ok)
                return toast('Not found on Open Library. Type the details.', 'info');
            const j = await r.json();
            let author = '';
            if (j.authors?.[0]) {
                const a = await fetch(`https://openlibrary.org${j.authors[0].key}.json`);
                if (a.ok)
                    author = (await a.json()).name ?? '';
            }
            const t = document.getElementById('lbTitle');
            const au = document.getElementById('lbAuthor');
            if (t && j.title)
                t.value = j.title;
            if (au && author)
                au.value = author;
            toast('Filled from Open Library. Check before saving.', 'ok');
        }
        catch {
            toast('Couldn’t reach Open Library. Type the details.', 'info');
        }
    },
};
