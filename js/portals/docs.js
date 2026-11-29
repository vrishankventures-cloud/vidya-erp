import { HPC_DOMAINS } from '../types.js';
import { stageForSection, iaOf, boardBest } from '../packs.js';
import { approvedRemark, latestCard, showRank, results } from '../exams.js';
import { qrSvg } from '../qr.js';
import { S, SCHOOL, AY, markOf, gradeOf, activeBoard, attendanceMin, subjectsOfStudent, studentAttPct, classOfSection, classTeacherOf } from '../store.js';
import { CERT_LABEL } from '../ops.js';
import { boardById } from '../boards.js';
import { C } from '../comms.js';
import { esc, inr, fdateY, openModal, modalHead, icon } from '../ui.js';
import { schoolMark } from '../brand.js';
const verifyUrl = (code) => `${location.origin}${location.pathname}#/verify/${code}`;
const head = () => `<header class="doc-head">${schoolMark(SCHOOL, 56)}<div><h1>${esc(SCHOOL.name)}</h1><p>${esc(SCHOOL.org)} · ${esc(SCHOOL.city)}${SCHOOL.state ? ', ' + esc(SCHOOL.state) : ''}</p><p>${esc(boardById(SCHOOL.board).name)}${SCHOOL.affiliation ? ` · Affiliation ${esc(SCHOOL.affiliation)}` : ''}${SCHOOL.udise ? ` · UDISE ${esc(SCHOOL.udise)}` : ''}</p></div></header>`;
const sign = (left, right = 'Principal') => `<footer class="doc-sign"><div><span></span>${esc(left)}</div><div><span></span>${esc(right)}</div></footer>`;
const clsName = (s) => classOfSection(s.sec)?.name ?? s.sec;
/** Local calendar date (YYYY-MM-DD) of a timestamp; toISOString would give the UTC date. */
const localISO = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const pronoun = (s) => (s.gender === 'F' ? ['she', 'her', 'daughter'] : ['he', 'his', 'son']);
export function reportCardDoc(s) {
    const subjects = subjectsOfStudent(s.id); // the class's subjects, with only the electives this student chose
    const pk = stageForSection(s.sec);
    const ab = activeBoard(s.sec);
    const hasIa = !!pk?.stage.internal;
    const best = boardBest(s.id);
    const rows = subjects.map(sub => {
        const cells = S.exams.map(e => { const v = markOf(e.id, s.sec, sub, s.id); return { v, pct: typeof v === 'number' ? v / e.max * 100 : null }; });
        const ps = cells.map(c => c.pct).filter((x) => x != null);
        const avg = ps.length ? Math.round(ps.reduce((a, b) => a + b, 0) / ps.length) : null;
        return `<tr><td>${esc(sub)}</td>${cells.map(c => `<td class="num">${c.v ?? '—'}</td>`).join('')}<td class="num"><b>${avg ?? '—'}${avg != null ? '%' : ''}</b></td>${hasIa ? `<td class="num">${iaOf(s.id, sub).total ?? '—'}</td>` : ''}<td class="num">${avg != null ? gradeOf(avg, s.sec) : '—'}</td></tr>`;
    }).join('');
    const h = S.hpc?.[s.id];
    const ct = classTeacherOf(s.sec);
    return `<article class="doc">
    ${head()}
    <h2 class="doc-title">Progress report · ${AY}</h2>
    <table class="doc-kv"><tr><td>Name</td><td><b>${esc(s.name)}</b></td><td>Class</td><td>${esc(clsName(s))} · ${esc(s.sec)} · Roll ${s.roll}</td></tr>
      <tr><td>Admission no.</td><td>${esc(s.adm)}</td><td>Date of birth</td><td>${s.dob ? fdateY(s.dob) : '—'}</td></tr>
      <tr><td>Parent / guardian</td><td>${esc(s.guardian.name)}</td><td>APAAR ID</td><td>${esc(s.apaar || '—')}</td></tr></table>
    <h3>Scholastic areas</h3>
    <table class="doc-table"><thead><tr><th>Subject</th>${S.exams.map(e => `<th class="num">${esc(e.short)}<br><small>/${e.max}</small></th>`).join('')}<th class="num">Average</th>${hasIa ? `<th class="num">Internal<br><small>/${pk.stage.internal}</small></th>` : ''}<th class="num">Grade</th></tr></thead><tbody>${rows}</tbody></table>
    ${Object.keys(best).length ? `<h3>Board examination</h3><table class="doc-table"><thead><tr><th>Subject</th><th class="num">Marks</th><th class="num">Attempt</th></tr></thead><tbody>${Object.entries(best).map(([sub, b]) => `<tr><td>${esc(sub)}</td><td class="num">${b.mark}</td><td class="num">${b.attempt}</td></tr>`).join('')}</tbody></table>` : ''}
    <p class="doc-note">Attendance this year: <b>${studentAttPct(s.id)}%</b> ${studentAttPct(s.id) < attendanceMin(s.sec) ? ` (below the ${attendanceMin(s.sec)}% needed for board exams)` : ''} · ${esc(ab.label)} grading: ${ab.scheme.bands.map((b, i, a) => `${esc(b.grade)} ${b.min}${i ? `–${a[i - 1].min - 1}` : '+'}`).join(', ')} · pass ${ab.passPct}%${pk && !pk.stage.rank ? ' · no rank is given at this stage' : ''}.${pk ? ` Co-scholastic areas (${esc(pk.stage.coScholastic.areas.join(', '))}) are graded ${esc(pk.stage.coScholastic.scale.join(' / '))}.` : ''}</p>
    <h3>Holistic Progress Card</h3>
    ${h ? `<table class="doc-table"><thead><tr><th>Domain</th><th>Teacher's assessment</th></tr></thead><tbody>${HPC_DOMAINS.map(d => `<tr><td>${d}</td><td>${esc(h.ratings[d] ?? '—')}</td></tr>`).join('')}</tbody></table>
      ${h.teacherNote ? `<p><b>Teacher:</b> ${esc(h.teacherNote)}</p>` : ''}${h.self ? `<p><b>Self-reflection:</b> ${esc(h.self)}</p>` : ''}${h.parent ? `<p><b>Parent:</b> ${esc(h.parent)}</p>` : ''}`
        : '<p class="doc-note">Not yet assessed.</p>'}
    ${(() => { const rm = S.remarks?.[s.id]; const co = rm?.status === 'approved' ? rm.co : {}; return pk && Object.keys(co).length ? `<h3>Co-scholastic areas</h3><table class="doc-table"><tbody>${pk.stage.coScholastic.areas.map(a => `<tr><td>${esc(a)}</td><td class="num">${esc(co[a] ?? '—')}</td></tr>`).join('')}</tbody></table>` : ''; })()}
    <h3>Remarks</h3><p>${esc(approvedRemark(s.id) || 'Remarks will appear once the principal has approved them.')}</p>
    ${(() => { const rk = showRank(s.sec) ? results('year', s.sec).find(x => x.sid === s.id)?.rank : undefined; return rk ? `<p class="doc-note">Class rank: <b>${rk}</b></p>` : ''; })()}
    ${(() => { const c = latestCard(s.id); if (!c)
        return ''; const url = `${location.origin}${location.pathname}#/verify/${c.code}`; return `<div class="doc-verify" style="display:flex;gap:12px;align-items:center;margin-top:12px">${qrSvg(url, 96)}<div class="doc-note" style="margin:0">Scan or visit the link to check this card.<br>Code <b>${esc(c.code)}</b> · fingerprint <span class="mono">${esc(c.fp)}</span></div></div>`; })()}
    ${sign(`Class teacher${ct ? ' · ' + ct.name : ''}`)}
    <p class="doc-foot">Computer-generated report · ${esc(SCHOOL.name)} · printed ${fdateY(localISO(Date.now()))}</p>
  </article>`;
}
export function certificateDoc(c) {
    const s = S.students.find(x => x.id === c.sid);
    if (!s)
        return '';
    const [he, his, child] = pronoun(s);
    const issued = c.issuedAt ? fdateY(localISO(c.issuedAt)) : '';
    const fees = S.receipts.filter(r => r.sid === s.id).reduce((a, r) => a + r.amount, 0);
    const body = {
        bonafide: `This is to certify that <b>${esc(s.name)}</b>, ${child} of ${esc(s.guardian.name)}, is a bonafide student of this school, studying in <b>${esc(clsName(s))}</b> (section ${esc(s.sec)}) during the academic year ${AY}, with admission number ${esc(s.adm)}. ${cap(his)} date of birth as per school records is ${s.dob ? fdateY(s.dob) : '—'}.`,
        character: `This is to certify that <b>${esc(s.name)}</b>, ${child} of ${esc(s.guardian.name)}, is a student of this school in <b>${esc(clsName(s))}</b>. During ${his} time here ${he} has shown good conduct and character, and to the best of our knowledge nothing adverse is on record.`,
        study: `This is to certify that <b>${esc(s.name)}</b>, ${child} of ${esc(s.guardian.name)}, has been studying in this school since ${s.joined ? fdateY(s.joined) : '—'} and is at present in <b>${esc(clsName(s))}</b>.`,
        fee: `This is to certify that ${esc(s.guardian.name)} has paid <b>${inr(fees)}</b> towards the fees of <b>${esc(s.name)}</b> (${esc(clsName(s))}) for the academic year ${AY}.`,
    };
    const content = c.kind === 'tc' && c.tc
        ? `<table class="doc-table tc">${[
            ['Name of the student', s.name], ['Parent / guardian', s.guardian.name], ['Date of birth', s.dob ? fdateY(s.dob) : '—'], ['Nationality', 'Indian'], ['Category', s.category || '—'],
            ['Admission number', s.adm], ['Date of admission', s.joined ? fdateY(s.joined) : '—'], ['Class last studied', clsName(s)], ['Qualified for promotion', c.tc.promoted],
            ['APAAR ID / PEN', `${s.apaar || '—'} / ${s.pen || '—'}`], ['All dues cleared', 'Yes'], ['Date of leaving', fdateY(c.tc.leavingDate)], ['Reason for leaving', c.tc.reason], ['General conduct', c.tc.conduct], ['Date of issue', issued],
        ].map(([k, v]) => `<tr><td>${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>`
        : `<p class="doc-body">${body[c.kind]}</p>${c.purpose && c.purpose !== '—' ? `<p class="doc-body">This certificate is issued on request for the purpose of <b>${esc(c.purpose)}</b>.</p>` : ''}`;
    return `<article class="doc">
    ${head()}
    <div class="doc-meta"><span>No. ${esc(c.no)}</span><span>Date ${esc(issued)}</span></div>
    <h2 class="doc-title">${esc(CERT_LABEL[c.kind])}</h2>
    ${content}
    ${sign('Office seal', 'Principal')}
    <p class="doc-foot">Verify this document at ${esc(verifyUrl(c.code))} · code <b>${esc(c.code)}</b></p>
  </article>`;
}
const cap = (w) => w[0].toUpperCase() + w.slice(1);
/** Opens documents in a print preview; the browser's dialog saves them as PDF. */
export function printDocs(title, docs) {
    C.logAccess(title, location.hash); // who opened which document
    openModal(`${modalHead(title, `${docs.length} page(s) · use “Save as PDF” in the print dialog`)}
    <div class="print-area docs">${docs.join('')}</div>
    <div class="modal-foot"><button class="btn" data-act="close">Close</button><button class="btn primary" onclick="window.print()">${icon('print', 16)} Print / PDF</button></div>`, 'wide');
}
export const printReportCards = (students) => printDocs(students.length === 1 ? `Report card · ${students[0].name}` : `Report cards · ${students[0]?.sec ?? ''}`, students.map(reportCardDoc));
export const printCertificate = (c) => printDocs(`${CERT_LABEL[c.kind]} · ${c.no}`, [certificateDoc(c)]);
// ---------- CSV ----------
/** RFC 4180-style parser: quoted fields, escaped quotes, commas and newlines inside quotes. */
export function parseCSV(text) {
    const rows = [];
    let row = [];
    let f = '';
    let q = false;
    const t = text.replace(/^﻿/, '');
    for (let i = 0; i < t.length; i++) {
        const ch = t[i];
        if (q) {
            if (ch === '"') {
                if (t[i + 1] === '"') {
                    f += '"';
                    i++;
                }
                else
                    q = false;
            }
            else
                f += ch;
            continue;
        }
        if (ch === '"')
            q = true;
        else if (ch === ',') {
            row.push(f);
            f = '';
        }
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && t[i + 1] === '\n')
                i++;
            row.push(f);
            rows.push(row);
            row = [];
            f = '';
        }
        else
            f += ch;
    }
    if (f !== '' || row.length) {
        row.push(f);
        rows.push(row);
    }
    return rows.filter(r => r.some(c => c.trim() !== ''));
}
/** Maps CSV rows to objects using the header row; header names are matched loosely. */
export function csvObjects(text, aliases) {
    const [header, ...data] = parseCSV(text);
    if (!header)
        return { rows: [], unknown: [] };
    const norm = (h) => h.toLowerCase().replace(/[^a-z0-9]/g, '');
    const keyOf = header.map(h => Object.entries(aliases).find(([k, al]) => norm(k) === norm(h) || al.some(a => norm(a) === norm(h)))?.[0]);
    return {
        rows: data.map(r => Object.fromEntries(keyOf.map((k, i) => [k, (r[i] ?? '').trim()]).filter(([k]) => k))),
        unknown: header.filter((_, i) => !keyOf[i]),
    };
}
