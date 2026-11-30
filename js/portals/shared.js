import { periodsFor, S, SCHOOL, AY, DAYS, staff, student, subjectAt, teacherFor, dayIdx, todayISO, nowHM, circularsFor, audienceLabel, me, demandsOf, lateFee } from '../store.js';
import { icon, esc, inr, fdateY, ago, chip, empty, openModal, modalHead, monthName, card, avatar } from '../ui.js';
import { schoolMark } from '../brand.js';
import { qrSvg } from '../qr.js';
export function fenceSVG(fences, pts = [], mePt = null) {
    const c = fences[0];
    if (!c)
        return empty('No geo-fence configured', 'map');
    const off = (p) => ({ x: (p.lng - c.lng) * 111320 * Math.cos(c.lat * Math.PI / 180), y: -(p.lat - c.lat) * 110540 });
    let ext = c.radius * 1.6;
    fences.slice(1).forEach(f => { const o = off(f); ext = Math.max(ext, Math.hypot(o.x, o.y) + f.radius * 1.25); });
    pts.forEach(p => { const o = off(p); ext = Math.max(ext, Math.hypot(o.x, o.y) * 1.15); });
    let meO = null, far = false;
    if (mePt) {
        meO = off(mePt);
        const d = Math.hypot(meO.x, meO.y);
        if (d > ext * 3) {
            far = true;
        }
        else
            ext = Math.max(ext, d * 1.15);
    }
    const poly = (f) => f.shape === 'polygon' && (f.points?.length ?? 0) >= 3;
    fences.forEach(f => { if (poly(f))
        f.points.forEach(([lat, lng]) => { const o = off({ lat, lng }); ext = Math.max(ext, Math.hypot(o.x, o.y) * 1.2); }); });
    ext = Math.min(ext, 5000);
    const k = 140 / ext, X = (o) => 150 + o.x * k, Y = (o) => 150 + o.y * k;
    if (meO) {
        const d = Math.hypot(meO.x, meO.y);
        if (d > ext * .97) {
            meO = { x: meO.x / d * ext * .97, y: meO.y / d * ext * .97 };
            far = true;
        }
    }
    const rings = [1, 2, 3].map(i => `<circle cx="150" cy="150" r="${140 * i / 3}" class="ring"/><text x="${152}" y="${150 - 140 * i / 3 + 12}">${Math.round(ext * i / 3)} m</text>`).join('');
    const fs = fences.map((f, i) => { if (poly(f)) {
        const ps = f.points.map(([lat, lng]) => off({ lat, lng }));
        const cy = Math.min(...ps.map(Y));
        return `<polygon points="${ps.map(o => `${X(o)},${Y(o)}`).join(' ')}" class="fence ${i ? 'alt' : ''}"/><text x="${ps.reduce((a, o) => a + X(o), 0) / ps.length}" y="${cy - 6}" text-anchor="middle">${esc(f.name)}</text>`;
    } const o = off(f); return `<circle cx="${X(o)}" cy="${Y(o)}" r="${Math.max(3, f.radius * k)}" class="fence ${i ? 'alt' : ''}"/><text x="${X(o)}" y="${Y(o) - f.radius * k - 6}" text-anchor="middle">${esc(f.name)}</text>`; }).join('');
    const ps = pts.map(p => { const o = off(p); return `<circle cx="${X(o)}" cy="${Y(o)}" r="4.5" class="pt ${p.bad ? 'bad' : ''}"><title>${esc(p.label || '')}</title></circle>`; }).join('');
    const mine = meO ? `<circle cx="${X(meO)}" cy="${Y(meO)}" r="8" class="pt me"/><text x="${X(meO)}" y="${Y(meO) + 22}" text-anchor="middle" style="fill:var(--text);font-weight:700">You${far ? ' (far away)' : ''}</text>` : '';
    return `<svg class="fence-svg" viewBox="0 0 300 300" role="img" aria-label="Geo-fence diagram">${rings}<line x1="150" y1="6" x2="150" y2="294" class="ring"/><line x1="6" y1="150" x2="294" y2="150" class="ring"/>${fs}${ps}${mine}<text x="290" y="20" text-anchor="end">N ↑</text></svg>`;
}
export const osmFrame = (f, span = 0.006) => `<iframe class="map-frame" loading="lazy" title="Map of ${esc(f.name)}" src="https://www.openstreetmap.org/export/embed.html?bbox=${f.lng - span},${f.lat - span * .7},${f.lng + span},${f.lat + span * .7}&layer=mapnik&marker=${f.lat},${f.lng}"></iframe>`;
export function timetable(sec, { teacherId } = {}) {
    const today = dayIdx(todayISO()), t = nowHM();
    const P = periodsFor(sec);
    return `<div class="table-wrap"><table class="tt"><thead><tr><th></th>${P.map((p, i) => `<th>P${i + 1}<div class="tiny faint" style="text-transform:none;font-weight:500">${p.s}</div></th>`).join('')}</tr></thead><tbody>
  ${DAYS.map((d, di) => `<tr><th>${d}</th>${P.map((p, pi) => {
        const sub = subjectAt(sec, di, pi);
        if (!sub)
            return '<td style="opacity:.3">—</td>';
        const tid = teacherFor(sec, sub);
        const now = di === today && t >= p.s && t < p.e;
        const mine = teacherId && tid === teacherId;
        return `<td class="${now ? 'now' : ''}" style="${teacherId && !mine ? 'opacity:.45' : ''}"><b>${esc(sub)}</b>${tid ? `<span>${esc(staff(tid)?.name.split(' ')[0] || '')}</span>` : '<span class="warn-t">Unassigned</span>'}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div>`;
}
export function noticesView(portal) {
    const id = me();
    const list = circularsFor(portal, id);
    return `${list.length ? `<div class="grid">${list.map(c => {
        const acked = c.acks.includes(id);
        return `<article class="card"><div class="row between wrap" style="margin-bottom:8px"><div class="row">${icon('megaphone', 18)}<b>${esc(c.title)}</b></div><div class="row">${chip(audienceLabel(c.audience), 'accent')}<span class="tiny faint">${ago(c.at)}</span></div></div>
      <p class="muted" style="margin:0 0 12px">${esc(c.body)}</p>
      <div class="row between wrap"><span class="tiny faint">From ${esc(c.by)} · ${c.acks.length} acknowledged</span>${acked ? chip('Acknowledged', 'ok') : `<button class="btn sm primary" data-act="ack" data-id="${c.id}">${icon('check', 16)} Acknowledge</button>`}</div></article>`;
    }).join('')}</div>` : card('', empty('No circulars yet', 'megaphone'))}`;
}
export function payslipModal(slip) {
    const st = staff(slip.staffId);
    openModal(`${modalHead('Payslip', monthName(slip.month))}
  <div class="receipt print-area">
    <div class="row between wrap"><div><h3>${esc(SCHOOL.name)}</h3><div class="muted tiny">${esc(SCHOOL.org)} · ${esc(SCHOOL.city)}</div></div><div class="right"><b>${monthName(slip.month)}</b><div class="muted tiny">Paid days ${slip.paid}/${slip.wd}${slip.lop ? ` · LOP ${slip.lop}` : ''}</div></div></div>
    <hr style="border:0;border-top:1px solid #eee;margin:14px 0">
    <div class="row between wrap small"><div><b>${esc(st.name)}</b><div class="muted">${esc(st.desig)} · ${esc(st.dept)}</div></div><div class="right muted">UAN ${esc(st.uan)}<br>Tax regime: ${esc(st.regime)}</div></div>
    <div class="grid g2" style="margin-top:14px;gap:14px">
      <table class="table"><thead><tr><th>Earnings</th><th class="num">₹</th></tr></thead><tbody>${Object.entries(slip.earnings).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${inr(v)}</td></tr>`).join('')}<tr><td><b>Gross</b></td><td class="num"><b>${inr(slip.gross)}</b></td></tr></tbody></table>
      <table class="table"><thead><tr><th>Deductions</th><th class="num">₹</th></tr></thead><tbody>${Object.entries(slip.deductions).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${inr(v)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="num"><b>${inr(slip.ded)}</b></td></tr></tbody></table>
    </div>
    <div class="row between" style="margin-top:14px;padding:14px;border-radius:6px;background:#f5f5f5"><b>Net pay</b><b style="font-size:20px">${inr(slip.net)}</b></div>
    <p class="muted tiny" style="margin:10px 0 0">Employer PF ${inr(slip.employerPf)} · Statutory wage share ${slip.wageRatio}% of CTC. Computer-generated payslip; TDS is indicative under the new regime.</p>
  </div>
  <div class="modal-foot"><button class="btn" data-act="close">Close</button><button class="btn primary" data-act="print">${icon('print', 16)} Print / PDF</button></div>`, 'wide');
}
export function receiptModal(rec) {
    if (!rec)
        return;
    const s = student(rec.sid);
    const ds = S.demands.filter(d => rec.demandIds.includes(d.id));
    const copy = (rec.prints ?? 0) > 1;
    const voidd = rec.status === 'cancelled' || rec.status === 'bounced';
    openModal(`${modalHead('Fee receipt', rec.no)}
  <div class="receipt print-area" style="position:relative">${voidd ? `<div class="stamp bad">${rec.status === 'bounced' ? 'CHEQUE RETURNED' : 'CANCELLED'}</div>` : copy ? '<div class="stamp">DUPLICATE</div>' : ''}
    <div class="row between wrap"><div><h3>${esc(SCHOOL.name)}</h3><div class="muted tiny">${esc(SCHOOL.org)} · ${esc(SCHOOL.city)}</div></div><div class="right"><b>${esc(rec.no)}</b><div class="muted tiny">${fdateY(rec.date)}</div></div></div>
    <hr style="border:0;border-top:1px solid #eee;margin:14px 0">
    <div class="row between wrap small"><div><b>${esc(s.name)}</b><div class="muted">Class ${esc(s.sec)} · Adm. ${esc(s.adm)}</div></div><div class="right muted">Paid via ${esc(rec.mode)}${rec.ref ? `<br>No. ${esc(rec.ref)}${rec.bank ? ` · ${esc(rec.bank)}` : ''}` : ''}${rec.txn ? `<br>${esc(rec.txn)}` : ''}</div></div>
    <table class="table" style="margin-top:12px"><thead><tr><th>Fee head</th><th class="num">Amount</th></tr></thead><tbody>
      ${ds.map(d => `<tr><td>${esc(d.title)}</td><td class="num">${inr(d.amount)}</td></tr>`).join('')}
      ${rec.late ? `<tr><td>Late fee</td><td class="num">${inr(rec.late)}</td></tr>` : ''}
      ${rec.gst ? `<tr><td class="tiny muted">Includes GST</td><td class="num tiny muted">${inr(rec.gst)}</td></tr>` : ''}
      <tr><td><b>Total paid</b></td><td class="num"><b>${inr(rec.amount)}</b></td></tr></tbody></table>
    <p class="muted tiny" style="margin:12px 0 0">Financial year ${esc(rec.fy ?? AY)}. Computer-generated; no signature required.${voidd ? ` ${rec.status === 'bounced' ? 'The cheque was returned by the bank' : 'This receipt was cancelled'}${rec.cancelReason ? `: ${esc(rec.cancelReason)}` : ''}.` : ''}</p>
  </div>
  <div class="modal-foot"><button class="btn" data-act="close">Close</button><button class="btn primary" data-act="print">${icon('print', 16)} Print / PDF</button></div>`);
}
export function feeStatus(d) {
    if (d.status === 'paid')
        return 'paid';
    return d.due < todayISO() ? 'overdue' : 'due';
}
export function feeSummary(sid) {
    const ds = demandsOf(sid);
    const paid = ds.filter(d => d.status === 'paid').reduce((a, d) => a + d.amount, 0);
    const total = ds.reduce((a, d) => a + d.amount, 0);
    const overdue = ds.filter(d => feeStatus(d) === 'overdue');
    return { paid, total, overdue, overdueAmt: overdue.reduce((a, d) => a + d.amount + lateFee(d), 0), next: ds.find(d => d.status !== 'paid') };
}
// ---------- identity cards (faculty and students) ----------
function idCardHtml(o) {
    const token = btoa(`${SCHOOL.tenantId}|${o.kind}|${o.id}`).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const verifyUrl = `${location.href.split('#')[0]}#/idcard/${token}`;
    return `<div class="idcard print-area">
    <div class="idc-top"><span class="idc-mark">${schoolMark(SCHOOL, 34)}</span><div style="min-width:0"><b class="idc-school">${esc(SCHOOL.name)}</b><div class="idc-city">${esc(SCHOOL.city)}${SCHOOL.state ? ', ' + esc(SCHOOL.state) : ''}</div></div></div>
    <div class="idc-band">${o.kind === 'staff' ? 'STAFF IDENTITY CARD' : 'STUDENT IDENTITY CARD'} \u00b7 ${esc(AY)}</div>
    <div class="idc-main"><div class="idc-photo">${o.photo ? `<img src="${esc(o.photo)}" alt="">` : avatar(o.name, 76)}</div><div class="idc-id"><div class="idc-name">${esc(o.name)}</div><div class="idc-sub">${esc(o.sub)}</div></div></div>
    <dl class="idc-kv">${o.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <div class="idc-foot"><div class="idc-qr">${qrSvg(verifyUrl, 76)}</div><div class="idc-no"><b>${esc(o.cardNo)}</b><div class="idc-note">Scan to verify \u00b7 valid for the academic year. If found, return it to the school office.</div></div></div>
  </div>`;
}
const foot = `<div class="modal-foot"><button class="btn" data-act="close">Close</button><button class="btn primary" data-act="print">${icon('print', 16)} Print / PDF</button></div>`;
export function staffIdCard(st, extra = '') {
    const code = st.id.replace(/^stf_/, '').slice(0, 8).toUpperCase();
    openModal(`${modalHead('ID card generated', esc(st.name))}${idCardHtml({ kind: 'staff', id: st.id, name: st.name, sub: `${st.desig ?? 'Staff'}${st.dept ? ' \u00b7 ' + st.dept : ''}`, rows: [['Staff ID', code], ['Category', st.type ?? 'Teaching'], ['Mobile', st.phone || '\u2014'], ['Joined', st.joined ? fdateY(st.joined) : fdateY(todayISO())]], cardNo: `${SCHOOL.short}/STF/${code}` })}${extra}${foot}`);
}
export function studentIdCard(s) {
    openModal(`${modalHead('ID card generated', esc(s.name))}${idCardHtml({ kind: 'student', id: s.id, name: s.name, sub: `Class ${s.sec} \u00b7 Roll ${s.roll}`, photo: s.photo, rows: [['Admission no.', s.adm], ['Class & section', s.sec], ['Roll no.', String(s.roll)], ['Date of birth', s.dob ? fdateY(s.dob) : '\u2014'], ['Blood group', s.blood || '\u2014'], ['Guardian', s.guardian.name], ['Guardian mobile', s.guardian.phone]], cardNo: s.adm })}${foot}`);
}
export function openIdCard(kind, id) {
    if (kind === 'staff') {
        const st = S.staff.find(x => x.id === id);
        if (st)
            staffIdCard(st);
    }
    else {
        const s = S.students.find(x => x.id === id);
        if (s)
            studentIdCard(s);
    }
}
