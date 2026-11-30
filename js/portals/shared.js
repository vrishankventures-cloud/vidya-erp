import { periodsFor, S, SCHOOL, AY, DAYS, staff, student, subjectAt, teacherFor, dayIdx, todayISO, nowHM, circularsFor, audienceLabel, me, demandsOf, lateFee } from '../store.js';
import { icon, esc, inr, fdateY, ago, chip, empty, openModal, modalHead, monthName, card } from '../ui.js';
import { qrMatrix } from '../qr.js';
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
const CARD_W = 340, CARD_H = 540, C_INK = '#15171c', C_MUT = '#6b7280', C_LINE = '#d9dce2';
const SVG_FONT = '-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif';
function hslHex(h, s, l) {
    s /= 100;
    l /= 100;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => { const k = (n + h / 30) % 12; const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(255 * c).toString(16).padStart(2, '0'); };
    return `#${f(0)}${f(8)}${f(4)}`;
}
function schoolAccent() {
    const seed = SCHOOL.tenantId || SCHOOL.name || 'vidya';
    let h = 0;
    for (let i = 0; i < seed.length; i++)
        h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    return hslHex(h % 360, 60, 33);
}
const clip = (s, n) => s && s.length > n ? s.slice(0, n - 1) + '\u2026' : s;
const initialsOf = (name) => (name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
/** QR modules drawn straight into the card's coordinate space (with a quiet zone), so there is no nested <svg>. */
function qrBlock(url, x, y, size) {
    const m = qrMatrix(url), n = m.length, pad = size * 0.08, inner = size - pad * 2, cell = inner / n;
    let d = '';
    m.forEach((row, r) => row.forEach((on, c) => { if (on)
        d += `M${(x + pad + c * cell).toFixed(2)} ${(y + pad + r * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`; }));
    return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="4" fill="#fff" stroke="${C_LINE}"/><path d="${d}" fill="#111"/>`;
}
function photoBlock(d, x, y, w, h) {
    const inner = d.photo && d.photo.startsWith('data:')
        ? `<image href="${esc(d.photo)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>`
        : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#eef0f3"/><text x="${x + w / 2}" y="${y + h / 2 + 15}" font-size="44" font-weight="800" fill="${d.accent}" text-anchor="middle">${esc(initialsOf(d.name))}</text>`;
    return `${inner}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${C_INK}" stroke-width="2.5"/>`;
}
function kvSvg(rows, x, y, w, rh) {
    return rows.map(([k, v], i) => { const ry = y + i * rh; return `<text x="${x}" y="${ry}" font-size="12" fill="${C_MUT}">${esc(k)}</text><text x="${x + w}" y="${ry}" font-size="12.5" font-weight="700" fill="${C_INK}" text-anchor="end">${esc(clip(v, 26))}</text><line x1="${x}" y1="${ry + 9}" x2="${x + w}" y2="${ry + 9}" stroke="${C_LINE}"/>`; }).join('');
}
const svgOpen = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD_W} ${CARD_H}" width="${CARD_W}" height="${CARD_H}" font-family="${SVG_FONT}">`;
function cardHeader(d) {
    const acc = d.accent;
    return `<rect x="1.5" y="1.5" width="${CARD_W - 3}" height="${CARD_H - 3}" fill="#fff" stroke="${C_INK}" stroke-width="3"/>
    <rect x="3" y="3" width="${CARD_W - 6}" height="66" fill="${acc}"/>
    <rect x="16" y="16" width="40" height="40" rx="9" fill="#fff"/>
    <text x="36" y="42" font-size="15" font-weight="800" fill="${acc}" text-anchor="middle">${esc(initialsOf(SCHOOL.name || SCHOOL.short))}</text>
    <text x="66" y="32" font-size="15" font-weight="800" fill="#fff">${esc(clip(SCHOOL.name, 23))}</text>
    <text x="66" y="51" font-size="11" fill="#ffffffd0">${esc(clip(SCHOOL.city + (SCHOOL.state ? ', ' + SCHOOL.state : ''), 32))}</text>`;
}
function frontSvg(d) {
    return `${svgOpen}${cardHeader(d)}
    <rect x="3" y="69" width="${CARD_W - 6}" height="24" fill="${C_INK}"/>
    <text x="170" y="85" font-size="10.5" letter-spacing="1.6" font-weight="700" fill="#fff" text-anchor="middle">${d.kind === 'staff' ? 'STAFF IDENTITY CARD' : 'STUDENT IDENTITY CARD'} \u00b7 AY ${esc(AY)}</text>
    ${photoBlock(d, 110, 108, 120, 150)}
    <text x="170" y="286" font-size="20" font-weight="800" fill="${C_INK}" text-anchor="middle">${esc(clip(d.name, 24))}</text>
    <text x="170" y="306" font-size="12.5" fill="${C_MUT}" text-anchor="middle">${esc(clip(d.sub, 36))}</text>
    ${kvSvg(d.front, 28, 342, 284, 29)}
    ${qrBlock(d.verifyUrl, 20, 468, 56)}
    <text x="88" y="484" font-size="10.5" fill="${C_MUT}">Card number</text>
    <text x="88" y="501" font-size="13" font-weight="800" fill="${C_INK}" font-family="ui-monospace,SFMono-Regular,monospace">${esc(clip(d.cardNo, 22))}</text>
    <text x="88" y="520" font-size="9" fill="${C_MUT}">Scan the QR with any phone to verify this card online.</text>
  </svg>`;
}
function backSvg(d) {
    const rules = ['This card is the property of the school and is non-transferable.', 'Report loss to the school office at once; a duplicate will be issued.', 'Valid only for the current academic year.'];
    return `${svgOpen}
    <rect x="1.5" y="1.5" width="${CARD_W - 3}" height="${CARD_H - 3}" fill="#fff" stroke="${C_INK}" stroke-width="3"/>
    <rect x="3" y="3" width="${CARD_W - 6}" height="30" fill="${d.accent}"/>
    <text x="170" y="23" font-size="10.5" letter-spacing="1.6" font-weight="700" fill="#fff" text-anchor="middle">CARD HOLDER DETAILS</text>
    ${kvSvg(d.back, 28, 66, 284, 29)}
    <text x="28" y="${66 + d.back.length * 29 + 14}" font-size="10.5" font-weight="700" letter-spacing="1" fill="${C_MUT}">CONDITIONS OF USE</text>
    ${rules.map((r, i) => `<text x="28" y="${66 + d.back.length * 29 + 34 + i * 17}" font-size="10.5" fill="${C_INK}">\u2022 ${esc(r)}</text>`).join('')}
    <line x1="196" y1="436" x2="312" y2="436" stroke="${C_INK}"/>
    <text x="312" y="452" font-size="10.5" fill="${C_MUT}" text-anchor="end">Principal / Authorised signatory</text>
    ${qrBlock(d.verifyUrl, 20, 462, 56)}
    <text x="88" y="478" font-size="10.5" font-weight="700" fill="${C_INK}">If found, please return to</text>
    <text x="88" y="495" font-size="10.5" fill="${C_MUT}">${esc(clip(SCHOOL.name, 34))}</text>
    <text x="88" y="511" font-size="10.5" fill="${C_MUT}">${esc(clip(SCHOOL.city + (SCHOOL.state ? ', ' + SCHOOL.state : ''), 34))}</text>
  </svg>`;
}
const verifyToken = (kind, id) => btoa(`${SCHOOL.tenantId}|${kind}|${id}`).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const verifyUrlFor = (kind, id) => `${location.href.split('#')[0]}#/idcard/${verifyToken(kind, id)}`;
function staffCardData(st) {
    const code = st.id.replace(/^stf_/, '').slice(0, 8).toUpperCase();
    const roleName = st.role ? S.roles.find(r => r.id === st.role)?.name : undefined;
    return {
        kind: 'staff', id: st.id, name: st.name, accent: schoolAccent(),
        sub: `${st.desig || 'Staff'}${st.dept ? ' \u00b7 ' + st.dept : ''}`,
        front: [['Staff ID', code], ['Category', st.type || 'Teaching'], ['Role', roleName || st.desig || '\u2014'], ['Joined', st.joined ? fdateY(st.joined) : fdateY(todayISO())]],
        back: [['Designation', st.desig || '\u2014'], ['Department', st.dept || '\u2014'], ['Mobile', st.phone || '\u2014'], ['Qualification', st.qual || '\u2014'], ['UAN', st.uan || '\u2014']],
        cardNo: `${SCHOOL.short}/STF/${code}`, verifyUrl: verifyUrlFor('staff', st.id),
    };
}
function studentCardData(s) {
    return {
        kind: 'student', id: s.id, name: s.name, accent: schoolAccent(), photo: s.photo,
        sub: `Class ${s.sec} \u00b7 Roll ${s.roll}`,
        front: [['Admission no.', s.adm], ['Class & section', s.sec], ['Roll no.', String(s.roll)], ['Date of birth', s.dob ? fdateY(s.dob) : '\u2014']],
        back: [['Blood group', s.blood || '\u2014'], ['Guardian', s.guardian.name], ['Guardian mobile', s.guardian.phone], ['Bus route', s.route || 'Own transport'], ['Stop', s.stop || '\u2014']],
        cardNo: s.adm, verifyUrl: verifyUrlFor('student', s.id),
    };
}
function cardDataFor(kind, id) {
    if (kind === 'staff') {
        const st = S.staff.find(x => x.id === id);
        return st ? staffCardData(st) : null;
    }
    const s = S.students.find(x => x.id === id);
    return s ? studentCardData(s) : null;
}
/** Flippable card plus its action row (Flip, high-resolution download of each side, print). */
function cardBlock(d, actions = true) {
    return `<div class="idc-wrap">
    <div class="idflip print-area"><div class="idflip-inner">
      <div class="idc-face front">${frontSvg(d)}</div>
      <div class="idc-face back">${backSvg(d)}</div>
    </div></div>
    ${actions ? `<div class="idc-actions">
      <button class="btn sm" data-act="flipCard">${icon('refresh', 15)} Flip</button>
      <button class="btn sm" data-act="idDownload" data-kind="${d.kind}" data-id="${d.id}" data-face="front">${icon('download', 15)} Front (HD)</button>
      <button class="btn sm" data-act="idDownload" data-kind="${d.kind}" data-id="${d.id}" data-face="back">${icon('download', 15)} Back (HD)</button>
      <button class="btn sm" data-act="print">${icon('print', 15)} Print</button>
    </div>` : ''}
  </div>`;
}
/** An inline ID-card panel for a portal page (teacher / student / parent). */
export function idCardPanel(kind, id, heading = 'Identity card', sub = '') {
    const d = cardDataFor(kind, id);
    if (!d)
        return card(`${icon('file', 18)} ${esc(heading)}`, empty('No identity card is available yet.', 'file'));
    return card(`${icon('file', 18)} ${esc(heading)}`, `<p class="small muted" style="margin:-4px 0 16px">${esc(sub || 'Tap Flip to see the back. Download a high-resolution image for printing, or print it directly.')}</p>${cardBlock(d)}`);
}
const foot = `<div class="modal-foot"><button class="btn" data-act="close">Close</button></div>`;
export function staffIdCard(st, extra = '') {
    openModal(`${modalHead('Identity card', esc(st.name))}${cardBlock(staffCardData(st))}${extra}${foot}`, 'wide');
}
export function studentIdCard(s) {
    openModal(`${modalHead('Identity card', esc(s.name))}${cardBlock(studentCardData(s))}${foot}`, 'wide');
}
export function openIdCard(kind, id) {
    const d = cardDataFor(kind, id);
    if (!d)
        return;
    openModal(`${modalHead('Identity card', esc(d.name))}${cardBlock(d)}${foot}`, 'wide');
}
/** A compact front-of-card tile for grids (principal's class-wise view). Click opens the full flip card. */
export function idCardThumb(kind, id) {
    const d = cardDataFor(kind, id);
    if (!d)
        return '';
    return `<figure class="idc-tile">
    <button class="idc-thumb" data-act="idCard" data-kind="${kind}" data-id="${id}" aria-label="Open the ID card for ${esc(d.name)}">${frontSvg(d)}</button>
    <figcaption class="row between"><span class="tiny faint">${esc(clip(d.name, 18))}</span><button class="btn xs ghost" data-act="idDownload" data-kind="${kind}" data-id="${id}" data-face="front" title="Download high-resolution image">${icon('download', 12)} HD</button></figcaption>
  </figure>`;
}
/** Rasterise one face of a card to a high-resolution PNG and download it. */
export function idCardPng(kind, id, face = 'front') {
    const d = cardDataFor(kind, id);
    if (!d)
        return;
    const scale = 8, svg = face === 'back' ? backSvg(d) : frontSvg(d);
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
        const cv = document.createElement('canvas');
        cv.width = CARD_W * scale;
        cv.height = CARD_H * scale;
        const ctx = cv.getContext('2d');
        if (!ctx) {
            URL.revokeObjectURL(url);
            return;
        }
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob(b => {
            if (!b)
                return;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(b);
            a.download = `${SCHOOL.short || 'ID'}-${d.name.replace(/\s+/g, '-')}-${face}.png`.replace(/[^\w.-]/g, '');
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }, 'image/png');
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
}
