// Parent portal — one login, many children: safety alerts, fees, academics, requests, live bus, PTM.
import { busStatus } from './tranui.js';
import { livePos, vehicleOf } from '../transport.js';
import { approvedRemark } from '../exams.js';
import { syllabusCard } from './lessonui.js';
import { holidayNotice, calendarView } from './acadui.js';
import { recordBlock, admActions } from './admui.js';
import { me, attendanceMin } from '../store.js';
import { server, createOrder, confirmPayment, razorpayCheckout, errMsg } from '../api.js';
import { S, A, SCHOOL, todayISO, addDays, student, childrenOf, classTeacherOf, studentAttPct, demandsOf, duesOf, lateFee, outstanding, markOf, SUBJECTS } from '../store.js';
import { ask, ui, icon, esc, inr, fdate, fdateY, fwd, ago, ftime, chip, statusChip, kpi, card, pageHead, tabs, empty, toast, toastEvent, openModal, closeModal, modalHead, avatar, donut } from '../ui.js';
import { noticesView, receiptModal, feeStatus, feeSummary, timetable, idCardPanel } from './shared.js';
import { reportCard, attCalendar, myHomework, hwStatus, examPct } from './student.js';
import { feeBreakup, feeActions } from './feeui.js';
import { T } from '../attn.js';
import { parentConnect, ptmBookingCard, comActions } from './comui.js';
import { heldCard, printCardButton, hpcInputCard, certificatesCard, hostelCard, familyActions } from './family.js';
const kids = () => childrenOf(me());
const cur = () => { const k = kids(); return k.find(s => s.id === ui.child) || k[0]; };
const childSwitch = () => `<div class="child-switch">${kids().map(s => `<button class="child-btn ${s.id === cur().id ? 'active' : ''}" data-act="ui" data-k="child" data-v="${s.id}">${avatar(s.name, 36)}<div><b>${esc(s.name.split(' ')[0])}</b><span>Class ${s.sec} · Roll ${s.roll}</span></div></button>`).join('')}</div>`;
// bus geometry
function busRoute(r) {
    const n = r.stops.length, W = 640, pts = r.stops.map((_, i) => [40 + i * (W - 80) / (n - 1), i % 2 ? 90 : 180]);
    return { pts, d: 'M' + pts.map(p => p.join(',')).join(' L') };
}
function busProgress(r) {
    const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const start = toMin(r.stops[0][1]), end = toMin(r.stops[r.stops.length - 1][1]);
    const d = new Date();
    const now = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
    if (now >= start && now <= end && new Date().getDay() !== 0)
        return { p: (now - start) / (end - start), live: true, mins: now };
    const loop = 180;
    const p = (Date.now() / 1000 % loop) / loop;
    return { p, live: false, mins: start + p * (end - start) };
}
let busTimer = null;
function busTick() {
    const svg = document.getElementById('busSvg');
    if (!svg) {
        if (busTimer)
            clearInterval(busTimer);
        busTimer = null;
        return;
    }
    const r = S.routes.find(x => x.id === svg.dataset.r);
    const path = svg.querySelector('#busPath');
    const dot = svg.querySelector('#busDot');
    if (!r || !path || !dot)
        return;
    const lp = livePos(r.id);
    const sched = busProgress(r);
    const toM = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const { p, live, mins } = lp ? { p: lp.p, live: true, mins: toM(r.stops[0][1]) + lp.p * (toM(r.stops[r.stops.length - 1][1]) - toM(r.stops[0][1])) } : { ...sched, live: false };
    const L = path.getTotalLength();
    const pt = path.getPointAtLength(L * p);
    dot.setAttribute('transform', `translate(${pt.x},${pt.y})`);
    const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const myStop = Number(svg.dataset.stop);
    const eta = Math.round(toMin(r.stops[myStop][1]) - mins);
    const nextIdx = r.stops.findIndex(s => toMin(s[1]) > mins);
    const el = document.getElementById('busEta');
    if (el)
        el.textContent = eta > 0 ? `${eta} min` : 'Passed';
    const nx = document.getElementById('busNext');
    if (nx)
        nx.textContent = nextIdx >= 0 ? r.stops[nextIdx][0] : 'Arrived at school';
    const md = document.getElementById('busMode');
    if (md)
        md.textContent = live && lp ? `Live · ${lp.src === 'gps' ? 'GPS tracker' : 'attendant’s phone'} · updated ${Math.max(0, Math.round((Date.now() - lp.at) / 60000))} min ago` : 'Timetable view: no live position in the last 5 minutes';
}
function home() {
    const s = cur();
    const t = todayISO();
    const att = S.att[t]?.[s.sec]?.submitted ? S.att[t][s.sec].marks[s.id] : null;
    const f = feeSummary(s.id);
    const due = outstanding(s.id);
    const alerts = S.notifications.filter(n => n.to === me()).slice(0, 5);
    const hw = myHomework(s.id).filter(h => h.due >= t);
    const route = S.routes.find(r => r.id === s.route);
    return `${childSwitch()}${holidayNotice('students')}
  <section class="card hero"><div class="row" style="gap:16px">${avatar(s.name, 58)}<div><h2>${esc(s.name)}</h2><p>Class ${s.sec} · Roll ${s.roll} · Class teacher ${esc(classTeacherOf(s.sec)?.name || '')}</p></div></div>
    <div class="row wrap">${att ? statusChip(att) : chip('Attendance not marked yet')}${route ? chip(`${route.id} bus`, 'accent') : ''}</div></section>
  ${att === 'A' ? (() => { const fix = S.attFixes?.find(c => c.date === t && c.changes[s.id] && c.byKind === 'parent'); return `<div class="notice">${icon('alert', 18)}<div class="grow small">${esc(s.name.split(' ')[0])} was marked absent today.${fix ? ` You reported an error — ${fix.status === 'pending' ? 'the school is checking' : fix.status === 'approved' ? 'corrected' : 'the school kept the mark'}.` : ' If that’s wrong, tell the school.'}</div>${fix ? '' : `<button class="btn sm" data-act="reportAtt" data-id="${s.id}">Report an error</button>`}<a class="btn sm ghost" href="#/parent/requests">Apply leave</a></div>`; })() : ''}
  <div class="quick">
    <a href="#/parent/fees">${icon('rupee', 22)}Pay fees</a><a href="#/parent/requests">${icon('calendar', 22)}Apply leave</a><a href="#/parent/bus">${icon('bus', 22)}Track bus</a><a href="#/parent/academics">${icon('award', 22)}Report card</a>
  </div>
  <div class="grid g4">
    ${kpi('Today', att ? { P: 'In school', A: 'Absent', T: 'Arrived late', L: 'On leave', H: 'Half day', OD: 'On school duty', M: 'Medical leave' }[att] : 'Not marked', att ? `Marked ${ftime(S.att[t][s.sec].at)}` : `Teachers mark by ${S.policy.attendance.cutoff}`, 'checkCircle', att === 'A' ? 'bad' : att ? 'ok' : '')}
    ${kpi('Attendance', studentAttPct(s.id) + '%', 'This term', 'calendar', studentAttPct(s.id) >= attendanceMin(s.sec) ? 'ok' : 'bad')}
    ${kpi('Fees due', due ? inr(due) : 'Nil', f.overdue.length ? `${f.overdue.length} overdue · late fee applies` : f.next ? `Next ${fdate(f.next.due)}` : 'All paid', 'rupee', f.overdue.length ? 'bad' : 'ok')}
    ${kpi('Homework', hw.filter(h => !h.subs[s.id]).length + ' pending', hw[0] ? `${esc(hw[0].subject)} · ${fdate(hw[0].due)}` : 'Nothing due', 'book', 'info')}
  </div>
  ${f.overdue.length ? `<div class="notice bad">${icon('alert', 18)}<div class="grow">${f.overdue.length} fee instalment(s) for ${esc(s.name.split(' ')[0])} are overdue (${inr(f.overdueAmt)} incl. late fee).</div><a class="btn sm primary" href="#/parent/fees">Pay now</a></div>` : ''}
  <div class="grid g-main">
    ${card(`${icon('bell', 18)} Recent alerts`, alerts.length ? `<div class="list">${alerts.map(n => `<a class="item" ${n.link ? `href="#/${n.link}"` : ''} style="text-decoration:none"><span class="item-ic ${n.icon === 'alert' ? 'bad' : n.icon === 'check' ? 'ok' : ''}">${icon(n.icon || 'bell', 18)}</span><div class="grow"><div class="t small">${esc(n.title)}</div><div class="s">${esc(n.body)}</div></div><span class="tiny faint">${ago(n.at)}</span></a>`).join('')}</div>` : empty('No alerts'))}
    ${card(`${icon('award', 18)} Latest marks`, (() => { const rows = SUBJECTS.map(sub => ({ sub, v: markOf('pt2', s.sec, sub, s.id) })).filter(x => x.v != null); return rows.length ? `<div class="list">${rows.map(x => `<div class="item"><span class="grow small">${x.sub}</span><b class="mono">${x.v}${x.v === 'AB' ? '' : '/40'}</b></div>`).join('')}</div>` : empty('No marks yet'); })(), `<span class="tiny faint">Periodic Test 2</span>`)}
  </div>`;
}
function fees() {
    const s = cur();
    const ds = demandsOf(s.id);
    const f = feeSummary(s.id);
    const dues = duesOf(s.id);
    const recs = S.receipts.filter(r => r.sid === s.id).sort((a, b) => b.at - a.at);
    return `${childSwitch()}
  ${pageHead('Fees', `${esc(s.name)} · AY 2026-27 · pay by UPI, card or net banking`)}
  <div class="grid g-main">
    ${card(`${icon('rupee', 18)} Dues`, dues.length ? `<form data-form="pay" class="stack"><input type="hidden" name="sid" value="${s.id}"><div class="list">${dues.map(d => `<label class="item" style="cursor:pointer"><input type="checkbox" class="check" name="d" value="${d.id}" ${feeStatus(d) === 'overdue' || d.due <= addDays(todayISO(), 45) ? 'checked' : ''}><div class="grow"><div class="t small">${esc(d.title)}</div><div class="s">Due ${fdateY(d.due)}${lateFee(d) ? ` · late fee ${inr(lateFee(d))}` : ''}</div></div>${statusChip(feeStatus(d))}<b class="mono">${inr(d.amount)}</b></label>`).join('')}</div>
      <button class="btn primary lg block" type="submit">${icon('phone', 18)} Pay selected</button><p class="tiny faint center" style="margin:0">Payments go to the school's own merchant account. A receipt is issued instantly.</p></form>` : `<div class="notice ok">${icon('checkCircle', 18)}<div>All fees are paid. Thank you!</div></div>`)}
    ${card(`${icon('chart', 18)} Summary`, `<div class="row" style="justify-content:center;margin-bottom:12px">${donut(f.total ? Math.round(f.paid / f.total * 100) : 100, { label: Math.round(f.paid / f.total * 100) + '%', sub: 'of annual fee paid' })}</div><dl class="kv"><dt>Annual fee</dt><dd>${inr(f.total)}</dd><dt>Paid</dt><dd class="ok-t">${inr(f.paid)}</dd><dt>Balance</dt><dd>${inr(f.total - f.paid)}</dd></dl>
      <button class="btn block" style="margin-top:14px" data-act="feeCert" data-id="${s.id}">${icon('file', 16)} Annual fee certificate (tax)</button>`)}
  </div>
  ${card(`${icon('chart', 18)} Fee breakup for the year`, feeBreakup(s.id))}
  ${card(`${icon('file', 18)} Receipts`, recs.length ? `<div class="list">${recs.map(r => `<div class="item"><span class="item-ic ok">${icon('check', 16)}</span><div class="grow"><div class="t small mono">${esc(r.no)}</div><div class="s">${fdateY(r.date)} · ${esc(r.mode)}</div></div><b class="mono">${inr(r.amount)}</b><button class="btn sm" data-act="receipt" data-id="${r.id}">View</button></div>`).join('')}</div>` : empty('No receipts yet'))}`;
}
function payModal(ids, sid) {
    const ds = S.demands.filter(d => ids.includes(d.id));
    const total = ds.reduce((a, d) => a + d.amount + lateFee(d), 0);
    openModal(`${modalHead('Pay fees', `${esc(student(sid).name)} · ${ds.length} item(s)`)}
  <div class="glass-inset" style="padding:14px;margin-bottom:14px"><div class="row between"><span class="muted">Amount payable</span><b style="font-size:24px">${inr(total)}</b></div>${ds.some(d => lateFee(d)) ? `<div class="tiny faint">Includes late fee ${inr(ds.reduce((a, d) => a + lateFee(d), 0))}</div>` : ''}</div>
  <form class="stack" data-form="doPay"><input type="hidden" name="ids" value="${ids.join(',')}">
    <div class="list">${[['UPI', 'UPI — any UPI app', 'phone'], ['UPI AutoPay', 'UPI AutoPay mandate (monthly)', 'refresh'], ['Card', 'Debit / credit card', 'rupee'], ['Net banking', 'Net banking', 'briefcase']].map(([v, l, ic], i) => `<label class="item" style="cursor:pointer"><input type="radio" name="mode" value="${v}" ${i ? '' : 'checked'} class="check"><span class="item-ic">${icon(ic, 18)}</span><span class="grow small t">${l}</span></label>`).join('')}</div>
    <div class="notice">${icon('info', 18)}<div class="tiny">${server.on ? (server.providers.payments === 'razorpay' ? 'You’ll complete the payment on Razorpay’s secure page.' : 'Test mode: the simulated gateway confirms the payment without charging anyone.') : 'Demo checkout — no real payment is made.'}</div></div>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" id="payBtn">${icon('lock', 16)} Pay ${inr(total)}</button></div></form>`);
}
function academics() {
    const s = cur();
    const t = ui.pac || 'report';
    let body = '';
    if (t === 'report')
        body = heldCard(s.id) ?? `<div class="grid g-main">${card(`${icon('award', 18)} Report card`, reportCard(s.id))}<div class="stack-lg">${approvedRemark(s.id) ? card(`${icon('sparkle', 18)} Class teacher's remark`, `<p class="small" style="margin:0">${esc(approvedRemark(s.id))}</p>`) : ''}${syllabusCard(s.id)}${card(`${icon('chart', 18)} Overall`, `<dl class="kv">${S.exams.map(e => `<dt>${e.name}</dt><dd>${examPct(s.id, e.id) ?? '—'}${examPct(s.id, e.id) != null ? '%' : ''}</dd>`).join('')}</dl>`)}${hpcInputCard(s.id, 'parent')}</div></div>`;
    if (t === 'homework') {
        const list = myHomework(s.id);
        body = card(`${icon('book', 18)} Homework`, list.length ? `<div class="list">${list.map(h => `<div class="item"><span class="item-ic">${icon('book', 16)}</span><div class="grow"><div class="t small">${esc(h.title)}</div><div class="s">${esc(h.subject)} · due ${fwd(h.due)}</div></div>${hwStatus(h, s.id)}</div>`).join('')}</div>` : empty('No homework'));
    }
    if (t === 'attendance')
        body = `<div class="grid g-main">${card(`${icon('calendar', 18)} This month`, attCalendar(s.id))}${card(`${icon('checkCircle', 18)} Term`, `<div class="row" style="justify-content:center">${donut(studentAttPct(s.id), { label: studentAttPct(s.id) + '%', sub: 'attendance' })}</div>`)}</div>`;
    return `${childSwitch()}${pageHead('Academics', `${esc(s.name)} · Class ${s.sec}`, `<div class="row wrap">${t === 'report' ? printCardButton(s.id) : ''}${tabs('pac', [['report', 'Report card'], ['homework', 'Homework'], ['attendance', 'Attendance']], t)}</div>`)}${body}`;
}
function requests() {
    const s = cur();
    const ct = classTeacherOf(s.sec);
    const mine = S.studentLeaves.filter(l => kids().some(k => k.id === l.sid)).sort((a, b) => b.at - a.at);
    return `${childSwitch()}${pageHead('Requests', 'Leave applications and parent–teacher meeting booking')}
  <div class="grid g-main">
    ${card(`${icon('calendar', 18)} Apply leave for ${esc(s.name.split(' ')[0])}`, `<form class="stack" data-form="leave"><input type="hidden" name="sid" value="${s.id}"><div class="form-grid"><label class="field">From<input class="input" type="date" name="from" value="${todayISO()}" min="${addDays(todayISO(), -3)}" required></label><label class="field">To<input class="input" type="date" name="to" value="${todayISO()}" min="${addDays(todayISO(), -3)}" required></label></div><label class="field">Reason<input class="input" name="reason" required placeholder="e.g. Fever, family function"></label><button class="btn primary" type="submit">${icon('send', 16)} Send to ${esc(ct?.name || 'class teacher')}</button></form>`)}
    ${card(`${icon('clock', 18)} Status`, mine.length ? `<div class="list">${mine.map(l => `<div class="item"><div class="grow"><div class="t small">${esc(student(l.sid).name.split(' ')[0])} · ${fdate(l.from)}${l.to !== l.from ? '–' + fdate(l.to) : ''}</div><div class="s">${esc(l.reason)} · ${ago(l.at)}</div></div>${statusChip(l.status)}</div>`).join('')}</div>` : empty('No requests yet'))}
  </div>
  ${S.modules.ptm.on ? ptmBookingCard(s.id) : ''}`;
}
function bus() {
    const s = cur();
    const r = S.routes.find(x => x.id === s.route);
    if (!r)
        return `${childSwitch()}${pageHead('Bus', esc(s.name))}${card('', empty(`${esc(s.name.split(' ')[0])} does not use school transport.`, 'bus'))}`;
    const { pts, d } = busRoute(r);
    const st = busStatus(s.id);
    const myStop = Math.min(st.stopIdx, r.stops.length - 1);
    const board = st.board;
    return `${childSwitch()}${pageHead(`Bus · ${r.id} ${esc(r.name)}`, `${esc(r.vehicle)} · driver ${esc(r.driver)} · attendant ${esc(r.attendant)}`)}
  <div class="grid g4">${kpi('ETA to your stop', '<span id="busEta">—</span>', esc(r.stops[myStop][0]), 'clock', 'info')}${kpi('Next stop', '<span id="busNext" style="font-size:18px">—</span>', '', 'pin')}${kpi('Today', board ? esc(board.split(' at ')[0].split(' since ')[0]) : 'Not marked yet', board ? esc(board) : `${esc(r.attendant)} marks boarding on the route app`, 'checkCircle', board ? (/Not on/.test(board) ? 'warn' : 'ok') : '')}${(() => { const v = vehicleOf(r); const bad = v ? ['fitness', 'permit', 'insurance', 'puc'].filter(k => v[k] < todayISO()) : []; return kpi('Vehicle', bad.length ? 'Check' : 'Compliant', bad.length ? `Expired: ${bad.join(', ')}` : 'Fitness, permit, insurance and PUC valid', 'shield', bad.length ? 'bad' : 'ok'); })()}</div>
  ${card(`${icon('bus', 18)} Live route`, `<svg class="bus-map" id="busSvg" data-r="${r.id}" data-stop="${myStop}" viewBox="0 0 640 270" role="img" aria-label="Bus route map">
      <path d="${d}" class="road"/><path id="busPath" d="${d}" class="route"/>
      ${pts.map((p, i) => { const anc = i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'; const tx = i === 0 ? p[0] - 14 : i === pts.length - 1 ? p[0] + 14 : p[0]; return `<circle cx="${p[0]}" cy="${p[1]}" r="10" class="stop ${i === myStop ? 'mine' : ''}"/><text x="${tx}" y="${p[1] + (i % 2 ? -22 : 38)}" text-anchor="${anc}">${esc(r.stops[i][0])}${i === myStop ? ' ★' : ''}</text><text x="${tx}" y="${p[1] + (i % 2 ? -44 : 60)}" text-anchor="${anc}" class="tm">${r.stops[i][1]}</text>`; }).join('')}
      <g id="busDot"><circle r="9" class="busdot"/></g>
    </svg><div class="row between wrap" style="margin-top:8px"><span class="tiny faint" id="busMode"></span><span class="tiny faint">Alerts: 2 stops away · boarded · dropped</span></div>`)}`;
}
const portal = {
    id: 'parent', label: 'Parent', icon: 'heart',
    counts: () => ({ fees: kids().reduce((a, s) => a + feeSummary(s.id).overdue.length, 0) }),
    after: () => { if (document.getElementById('busSvg')) {
        busTick();
        if (!busTimer)
            busTimer = setInterval(busTick, 1000);
    } },
    nav: [
        { id: 'home', label: 'Home', icon: 'home', view: home },
        { id: 'fees', label: 'Fees', icon: 'rupee', view: fees, module: 'fees' },
        { id: 'academics', label: 'Academics', icon: 'award', view: academics, module: 'exams' },
        { id: 'bus', label: 'Bus tracking', short: 'Bus', icon: 'bus', view: bus, module: 'transport' },
        { id: 'requests', label: 'Leave & PTM', icon: 'calendar', view: requests },
        { id: 'timetable', label: 'Timetable', icon: 'calendar', view: () => `${childSwitch()}${pageHead('Timetable', `${esc(cur().name)} · Class ${cur().sec}`)}${card('', timetable(cur().sec))}`, module: 'academics' },
        { id: 'calendar', label: 'Calendar', icon: 'calendar', view: () => `${childSwitch()}${calendarView('students')}` },
        { id: 'connect', label: 'Messages', icon: 'send', view: () => `${childSwitch()}${parentConnect(cur().id)}`, module: 'communication' },
        { id: 'certificates', label: 'Certificates', icon: 'file', view: () => `${childSwitch()}${pageHead('Certificates', `${esc(cur().name)} · bonafide, study, fee, character, transfer`)}${certificatesCard(cur().id, true)}`, module: 'certificates' },
        { id: 'hostel', label: 'Hostel', icon: 'home', view: () => `${childSwitch()}${pageHead('Hostel', `${esc(cur().name)} · room and outpasses`)}${hostelCard(cur().id, true)}`, module: 'hostel' },
        { id: 'notices', label: 'Notices', icon: 'megaphone', view: () => `${pageHead('Notices', 'Circulars from school')}${noticesView('parent')}`, module: 'communication' },
        { id: 'idcard', label: 'ID card', icon: 'file', view: () => `${childSwitch()}${pageHead('ID card', `${esc(cur().name)} · school identity card`)}${idCardPanel('student', cur().id, cur().name + '’s identity card')}` },
        { id: 'profile', label: 'Child’s record', icon: 'users', view: () => `${childSwitch()}${pageHead('Child’s record', `${esc(cur().name)} · documents, pickup, health and APAAR consent`)}${card('', recordBlock(cur().id, true))}` },
    ],
    actions: {
        ...familyActions, ...feeActions, ...comActions,
        docUp: admActions.docUp, apaarSet: admActions.apaarSet, recChange: admActions.recChange, recReq: admActions.recReq,
        reportAtt: async (d) => {
            const s = student(d.id || '');
            const reason = await ask(`Report an error for ${s.name.split(' ')[0]}`, 'The class teacher and coordinator check the register. You are told the outcome.', { ok: 'Send', input: 'e.g. She was in school — dropped at 7:50 by the bus', required: true });
            if (typeof reason !== 'string')
                return;
            const r = T.requestCorrection(todayISO(), s.sec, { [s.id]: 'P' }, reason);
            if (r.error)
                toast(esc(r.error), 'bad');
            else
                toastEvent(r.ev);
        },
        pay: fd => { const ids = [].concat(fd.d || []); if (!ids.length)
            return toast('Select at least one item.', 'bad'); payModal(ids, fd.sid); },
        doPay: async (fd, f) => {
            const btn = f.querySelector('#payBtn');
            btn.disabled = true;
            btn.innerHTML = 'Processing…';
            const ids = String(fd.ids).split(',');
            if (!server.on) { // on-device demo
                setTimeout(() => { const res = A.payDemands(ids, fd.mode); closeModal(); if (res && 'error' in res)
                    toast(esc(res.error), 'bad');
                else if (res) {
                    toastEvent(res.ev, `Paid ${inr(res.rec.amount)} · ${res.rec.no}`);
                    receiptModal(res.rec);
                } }, 1100);
                return;
            }
            try {
                // the server prices the order from its own records; the browser never sets the amount
                const order = await createOrder(ids);
                let conf;
                if (order.gateway === 'razorpay') {
                    closeModal();
                    const kid = cur();
                    const r = await razorpayCheckout(order, { name: kid.guardian.name, contact: kid.guardian.phone.replace(/\s+/g, '') });
                    conf = await confirmPayment(order.orderId, r.razorpay_payment_id, r.razorpay_signature);
                }
                else {
                    conf = await confirmPayment(order.orderId);
                    closeModal();
                }
                const rec = conf.result?.rec;
                toast(`<strong>Paid ${inr(order.amount / 100)}</strong><div class="tiny muted">Receipt ${esc(conf.receiptNo)}${order.gateway === 'simulated' ? ' · simulated gateway' : ''}</div>`);
                if (rec)
                    receiptModal(rec);
            }
            catch (e) {
                closeModal();
                toast(esc(errMsg(e)), 'bad', 6000);
            }
        },
        receipt: d => receiptModal(S.receipts.find(r => r.id === d.id)),
        feeCert: d => {
            const s = student(d.id);
            const recs = S.receipts.filter(r => r.sid === s.id);
            const tuition = S.demands.filter(x => x.sid === s.id && x.status === 'paid' && x.head === 'Tuition fee').reduce((a, x) => a + x.amount, 0);
            openModal(`${modalHead('Annual fee certificate', 'For income-tax deduction under section 80C (tuition fee)')}<div class="receipt print-area"><h3>${esc(SCHOOL.name)}</h3><p class="muted small">This is to certify that ${esc(s.guardian.name)} has paid the following fees for ${esc(s.name)} (Class ${s.sec}, Adm. ${esc(s.adm)}) during academic year 2026-27:</p><table class="table"><tbody><tr><td>Tuition fee</td><td class="num"><b>${inr(tuition)}</b></td></tr><tr><td>Other fees (transport, activity)</td><td class="num">${inr(recs.reduce((a, r) => a + r.amount, 0) - tuition)}</td></tr><tr><td>Receipts</td><td class="num">${recs.length}</td></tr></tbody></table><p class="muted tiny">Issued ${fdateY(todayISO())}. Verify with the QR code at the school office.</p></div><div class="modal-foot"><button class="btn" data-act="close">Close</button><button class="btn primary" data-act="print">${icon('print', 16)} Print / PDF</button></div>`);
        },
        leave: (fd, f) => { if (fd.to < fd.from)
            return toast('“To” date is before “From”.', 'bad'); toastEvent(A.applyStudentLeave(fd)); f.reset(); },
        ptm: d => toastEvent(A.bookPTM(cur().id, d.t)),
        ack: d => toastEvent(A.ackCircular(d.id)),
    },
};
export default portal;
