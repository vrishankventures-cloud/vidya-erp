import { S, SCHOOL, AY, STANDARD_CLASSES, enrolledSections, studentsOf, student, subjectsFor, can, teacherFor, me, activeBoard } from '../store.js';
import { BOARDS, SCHEMES, STATES_UTS, CATEGORY_LABEL, CBSE_STATES, schemeById, boardById } from '../boards.js';
import { BP, catalog, setCatalog, packKey, vnum, stageOf, stageForSection, levelOfSection, levelLabel, updatesAvailable, checkCombination, boardSubjectsOf, iaOf, iaLocked, boardBest, eligibilityFor, complianceCalendar, schoolExports, buildExport, } from '../packs.js';
import { ui, icon, esc, chip, kpi, card, pageHead, tabs, empty, toast, toastEvent, rerender, openModal, closeModal, modalHead, downloadCSV, fdateY, ago, progress } from '../ui.js';
import { server, api } from '../api.js';
const done = (r, after) => { if (r.error && !r.ev) {
    toast(esc(r.error), 'bad');
    return;
} if (r.ev)
    toastEvent(r.ev); after?.(); rerender(); };
/** Server mode: the released catalog comes from /api/boards once per session. */
let catalogLoaded = false;
function ensureCatalog() {
    if (!server.on || catalogLoaded)
        return;
    catalogLoaded = true;
    api('/api/boards').then(r => { setCatalog(r.packs); rerender(); }).catch(() => { catalogLoaded = false; });
}
const levels = () => {
    const std = STANDARD_CLASSES.map(c => ({ level: c.level, name: c.name }));
    S.classes.filter(c => !std.some(x => x.level === c.level)).forEach(c => std.push({ level: c.level, name: c.name }));
    return std.sort((a, b) => a.level - b.level);
};
const stageLine = (s) => s.assessment === 'observation' ? 'Observation, holistic progress card, no marks' : `${s.theory} theory + ${s.internal} internal · pass ${s.pass.subject}%${s.pass.bestOf ? ` · best ${s.pass.bestOf}` : ''}${s.rank ? '' : ' · no rank'}`;
// ---------- Admin → Board packs ----------
export function boardPacksView() {
    ensureCatalog();
    const t = ui.bpTab || 'attached';
    return `${pageHead('Board packs', `${esc(SCHOOL.name)} · AY ${AY}. Packs are versioned rules released by the Vrishank Ventures academic team. Grades, exams, eligibility, report cards and exports follow the pack attached to each class.`, tabs('bpTab', [['attached', 'Attached packs'], ['rules', 'Rules in force'], ['desk', 'Board desk'], ['calendar', 'Compliance calendar'], ['directory', 'All boards']], t))}
  ${t === 'attached' ? attachedTab() : t === 'rules' ? rulesTab() : t === 'desk' ? boardDesk(true) : t === 'calendar' ? calendarTab() : directoryTab()}`;
}
function attachedTab() {
    const ups = updatesAvailable();
    const att = (S.packAttach || []).slice().sort((a, b) => a.ay.localeCompare(b.ay) || a.from - b.from);
    const released = catalog().filter(p => p.status === 'released');
    const st = SCHOOL.state;
    const own = BOARDS.filter(b => b.states.includes(st)).map(b => b.id);
    const order = (p) => (p.board === boardById(SCHOOL.board).id ? 0 : own.includes(p.board) ? 1 : boardById(p.board).category === 'national' ? 2 : 3);
    const opts = released.slice().sort((a, b) => order(a) - order(b) || boardById(a.board).short.localeCompare(boardById(b.board).short) || vnum(b.version) - vnum(a.version));
    return `${ups.map(u => `<div class="notice">${icon('award', 16)}<div class="grow small"><b>${esc(boardById(u.next.board).short)} ${esc(u.next.version)} is available</b> (you use ${esc(u.cur.version)} for ${esc(levelLabel(u.att.from))}–${esc(levelLabel(u.att.to))}).<div>${esc(u.next.notes)}</div></div>
      <div class="row"><button class="btn sm primary" data-act="bpAdopt" data-id="${u.att.id}" data-k="${esc(packKey(u.next))}">Adopt now</button><button class="btn sm" data-act="bpAdopt" data-id="${u.att.id}" data-k="${esc(packKey(u.next))}" data-ay="${nextAy()}">From ${nextAy()}</button></div></div>`).join('')}
  <div class="grid g-main">
    ${card(`${icon('layers', 16)} Packs by class`, att.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Classes</th><th>Pack</th><th>Year</th><th class="hide-sm">Attached</th><th></th></tr></thead><tbody>
      ${att.map(a => {
        const p = S.packSnap?.[a.key];
        return `<tr><td><b>${esc(levelLabel(a.from))} – ${esc(levelLabel(a.to))}</b></td><td>${p ? `${esc(boardById(p.board).short)} ${chip(p.version, 'accent')}<div class="tiny faint">${esc(p.owner)}</div>` : esc(a.key)}</td><td>${esc(a.ay)}${a.ay === AY ? ' ' + chip('This year', 'ok') : ''}</td><td class="small hide-sm">${esc(a.by)} · ${ago(a.at)}</td>
        <td class="right">${(S.packAttach || []).length > 1 ? `<button class="btn sm ghost" data-act="bpDetach" data-id="${a.id}">${icon('x', 14)}</button>` : ''}</td></tr>`;
    }).join('')}</tbody></table></div>` : empty('No pack attached', 'award'))}
    ${card(`${icon('plus', 16)} Attach a pack`, `<form class="stack" data-form="bpAttach">
      <label class="field">Pack version<select class="input" name="key" required>${opts.map(p => `<option value="${esc(packKey(p))}">${esc(boardById(p.board).short)} ${esc(p.version)} — ${esc(boardById(p.board).name)}</option>`).join('')}</select></label>
      <div class="form-grid"><label class="field">From<select class="input" name="from">${levels().map(l => `<option value="${l.level}">${esc(l.name)}</option>`).join('')}</select></label>
      <label class="field">To<select class="input" name="to">${levels().map((l, i, all) => `<option value="${l.level}" ${i === all.length - 1 ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
      <label class="field full">Academic year<select class="input" name="ay"><option>${AY}</option><option>${nextAy()}</option></select></label></div>
      <p class="tiny faint" style="margin:0">A campus can run two boards, for example the state board up to Class 7 and CBSE from Class 8. A range already covered that year is narrowed to make room.</p>
      <button class="btn primary">${icon('check', 16)} Attach</button></form>`)}
  </div>
  ${card(`${icon('settings', 16)} School adjustments`, adjustForm())}`;
}
const nextAy = () => { const y = Number(AY.slice(0, 4)) + 1; return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
function adjustForm() {
    const a = activeBoard();
    const r = S.boardRules ?? {};
    return `<form class="stack" data-form="boardSave"><p class="small muted" style="margin:0">Changes here apply on top of every attached pack. Leave them at the pack values unless the board has allowed your school a variation.</p>
    <div class="form-grid">
      <label class="field full">Grading scheme<select class="input" name="scheme">${SCHEMES.map(x => `<option value="${x.id}" ${x.id === a.scheme.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label class="field">Pass mark (%)<input class="input" type="number" name="passPct" min="0" max="100" value="${a.passPct}"></label>
      <label class="field">Attendance to sit exams (%)<input class="input" type="number" name="attendancePct" min="0" max="100" value="${a.attendancePct}"></label>
      <label class="field">Internal assessment (of 100)<input class="input" type="number" name="internal" min="0" max="100" value="${a.internal}"></label>
    </div>
    <div class="row wrap"><button class="btn primary">${icon('check', 16)} Save adjustments</button>${Object.keys(r).length ? `<button type="button" class="btn ghost" data-act="boardReset">Use the pack values</button>` : chip('Pack values', 'ok')}</div></form>`;
}
function rulesTab() {
    const lv = levels().filter(l => S.classes.some(c => c.level === l.level && c.sections.length));
    const pick = Number(ui.bpLevel ?? lv[lv.length - 1]?.level ?? 10);
    const r = stageOf(pick);
    const sel = `<select class="input sm" style="width:auto" data-change="bpPick" data-k="bpLevel" aria-label="Class">${lv.map(l => `<option value="${l.level}" ${l.level === pick ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>`;
    if (!r)
        return card(`${icon('award', 16)} Rules`, empty('No pack covers this class. Attach one first.', 'award'), sel);
    const { pack: p, stage: s } = r;
    const sch = schemeById(p.scheme);
    const row = (k, v) => `<tr><td class="small muted">${k}</td><td class="small">${v}</td></tr>`;
    return `<div class="grid g-main">
    ${card(`${icon('award', 16)} ${esc(boardById(p.board).short)} ${esc(p.version)} · ${esc(s.name)}`, `<div class="table-wrap"><table class="table"><tbody>
      ${row('Assessment', esc(stageLine(s)))}
      ${row('Grading', `${esc(sch.name)}`)}
      ${row('Exams', s.terms.map(t => `<b>${esc(t.name)}</b>: ${t.exams.map(e => `${esc(e.name)} (/${e.max}, ${e.weight}%)`).join(', ') || 'observation only'}`).join('<br>'))}
      ${s.internal ? row(`Internal (${s.internal})`, s.components.map(c => `${esc(c.name)} ${c.max}${c.fromExams ? ` <span class="tiny faint">from ${c.fromExams.join(', ')}</span>` : ''}`).join(' · ')) : ''}
      ${s.practical ? row('Practical subjects', `${esc(s.practical.subjects.join(', '))}: ${s.practical.theory} theory / ${s.practical.practical} practical`) : ''}
      ${row('Pass rules', `${s.pass.subject}% per subject, ${s.pass.overall}% overall${s.pass.grace ? `, up to ${s.pass.grace} grace marks` : ''}${s.pass.bestOf ? `, result on best ${s.pass.bestOf} subjects` : ''}`)}
      ${s.boardExam ? row('Board exam', `${esc(s.boardExam.name)} in ${esc(levelLabel(s.boardExam.level))}: ${s.boardExam.attempts} attempt(s), ${s.boardExam.rule === 'best' ? 'best score per subject counts' : 'latest attempt counts'}${s.boardExam.supplementary ? ', supplementary exam' : ''}${s.boardExam.note ? `. ${esc(s.boardExam.note)}` : ''}`) : ''}
      ${s.subjects ? row('Subject rules', `${s.subjects.minTotal}–${s.subjects.maxTotal} subjects: ${s.subjects.groups.map(g => `${esc(g.name)} ${g.min === g.max ? g.min : `${g.min}–${g.max}`}`).join(', ')}${s.subjects.note ? `<div class="tiny faint">${esc(s.subjects.note)}</div>` : ''}`) : ''}
      ${row('Co-scholastic', `${esc(s.coScholastic.areas.join(', '))} on ${esc(s.coScholastic.scale.join(' / '))}`)}
      ${row('Report card', `${s.rank ? 'Rank shown' : 'No rank'}${s.hpc ? ' · Holistic Progress Card (teacher, self, peer, parent)' : ''}`)}
      ${row('Attendance to sit exams', `${p.attendancePct}%`)}
      ${row('Identifiers needed', s.ids.map(k => k === 'stateId' ? esc(p.stateIdName ?? 'State ID') : k.toUpperCase()).join(', ') || '—')}
    </tbody></table></div>`, sel)}
    ${card(`${icon('chart', 16)} ${esc(sch.name)}`, `<p class="tiny faint" style="margin:0 0 10px">${esc(sch.note)}</p><div class="table-wrap"><table class="table"><thead><tr><th>Grade</th><th>From</th></tr></thead><tbody>${sch.bands.map(b => `<tr><td><b>${esc(b.grade)}</b></td><td>${b.min}%</td></tr>`).join('')}</tbody></table></div>
      <div class="notice" style="margin-top:12px">${icon('info', 16)}<div class="small"><b>Release note.</b> ${esc(p.notes)}<div class="tiny faint">Owner: ${esc(p.owner)}${p.released ? ` · released ${fdateY(new Date(p.released).toISOString().slice(0, 10))}` : ''}</div></div></div>
      ${S.exams.length < new Set(p.stages.flatMap(x => x.terms.flatMap(t => t.exams.map(e => e.id)))).size ? `<button class="btn sm" style="margin-top:10px" data-act="bpExams">${icon('plus', 14)} Add the pack’s missing exams</button>` : ''}`)}
  </div>`;
}
function calendarTab() {
    const items = complianceCalendar();
    const tone = { done: 'ok', overdue: 'bad', soon: 'warn', later: '' };
    return `<div class="grid g4">${kpi('Deadlines this year', items.length, `AY ${AY}`, 'calendar')}${kpi('Due in 30 days', items.filter(i => i.state === 'soon').length, 'Owners are reminded a week before', 'clock', 'warn')}${kpi('Overdue', items.filter(i => i.state === 'overdue').length, '', 'alert', items.some(i => i.state === 'overdue') ? 'bad' : 'ok')}${kpi('Done', items.filter(i => i.state === 'done').length, '', 'checkCircle', 'ok')}</div>
  ${card(`${icon('calendar', 16)} Compliance calendar`, items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Due</th><th>What</th><th class="hide-sm">Owner</th><th>File ready</th><th></th></tr></thead><tbody>
    ${items.map(i => `<tr><td class="small"><b>${fdateY(i.date)}</b><div>${chip(i.state === 'later' ? 'Upcoming' : i.state[0].toUpperCase() + i.state.slice(1), tone[i.state])}</div></td><td class="small"><b>${esc(i.title)}</b><div class="tiny faint">${esc(i.board)}${i.note ? ` · ${esc(i.note)}` : ''}</div></td>
      <td class="small hide-sm">${esc(S.roles.find(r => r.id === i.owner)?.name ?? i.owner)}</td><td style="min-width:110px">${i.ready != null ? `${progress(i.ready, i.ready === 100 ? 'ok' : i.ready > 70 ? 'warn' : 'bad')}<div class="tiny faint">${i.ready}% of rows valid</div>` : '<span class="tiny faint">—</span>'}</td>
      <td class="right">${i.done ? `<span class="tiny faint">${esc(i.done.by)}</span> <button class="btn sm ghost" data-act="bpDue" data-id="${i.id}" data-v="0">Reopen</button>` : `<div class="row" style="justify-content:flex-end">${i.exportId ? `<a class="btn sm ghost" href="#/admin/exports">File</a>` : ''}<button class="btn sm" data-act="bpDue" data-id="${i.id}" data-v="1">Mark done</button></div>`}</td></tr>`).join('')}
  </tbody></table></div>` : empty('No deadlines in your packs', 'calendar'))}`;
}
function directoryTab() {
    const b = activeBoard().board;
    const st = ui.bdState ?? SCHOOL.state ?? '';
    const cat = ui.bdCat || '';
    const q = String(ui.bdQ || '').toLowerCase();
    const list = BOARDS.filter(x => (!cat || x.category === cat) && (!st || !x.states.length || x.states.includes(st)) && (!q || `${x.short} ${x.name} ${x.states.join(' ')}`.toLowerCase().includes(q)));
    const latest = (id) => catalog().filter(p => p.board === id && p.status === 'released').sort((x, y) => vnum(y.version) - vnum(x.version))[0];
    return card(`${icon('book', 16)} Indian boards (${BOARDS.length})`, `<div class="row wrap" style="margin-bottom:12px">
      <select class="input" style="width:auto" data-change="bdFilter" data-k="bdState" aria-label="State"><option value="">All states</option>${STATES_UTS.map(x => `<option ${x === st ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <select class="input" style="width:auto" data-change="bdFilter" data-k="bdCat" aria-label="Kind"><option value="">All kinds</option>${Object.keys(CATEGORY_LABEL).map(c => `<option value="${c}" ${c === cat ? 'selected' : ''}>${CATEGORY_LABEL[c]}</option>`).join('')}</select>
      <div class="search grow" style="min-width:180px">${icon('search', 18)}<input class="input" placeholder="Search boards" value="${esc(String(ui.bdQ || ''))}" data-change="bdFilter" data-k="bdQ" aria-label="Search boards"></div></div>
    ${st && CBSE_STATES.includes(st) ? `<p class="tiny faint" style="margin:0 0 10px">${esc(st)} has no board of its own for most schools; they usually follow CBSE.</p>` : ''}
    <div class="table-wrap"><table class="table"><thead><tr><th>Board</th><th class="hide-sm">Where</th><th>Exams</th><th class="hide-sm">Grading</th><th class="num">Pass</th><th>Pack</th></tr></thead><tbody>
    ${list.map(x => { const p = latest(x.id); return `<tr ${x.id === b.id ? 'class="sel"' : ''}><td><b>${esc(x.short)}</b>${x.id === b.id ? ' ' + chip('Your board', 'ok') : ''}<div class="tiny faint">${esc(x.name)}</div></td><td class="small hide-sm">${x.states.length ? esc(x.states.join(', ')) : 'All India'}</td><td class="small">${esc(x.exams)}</td><td class="small hide-sm">${esc(schemeById(x.scheme).name)}</td><td class="num">${x.passPct}%</td><td>${p ? chip(p.version, p.board === 'cbse' || p.board === 'kseab' ? 'ok' : '') : '—'}</td></tr>`; }).join('') || `<tr><td colspan="6">${empty('No board matches', 'search')}</td></tr>`}
    </tbody></table></div>
    <p class="tiny faint" style="margin:10px 0 0">CBSE and Karnataka (KSEAB) packs carry the full rules; other boards have a v1 pack from the board’s published pattern. Check every pack against the board’s latest circular.</p>`);
}
// ---------- board desk (School portal and Admin) ----------
export function boardDesk(embedded = false) {
    const t = ui.bdTab || 'subjects';
    const secs = enrolledSections().filter(s => levelOfSection(s) >= 1);
    const sec = secs.includes(ui.bdSec) ? ui.bdSec : secs.find(s => levelOfSection(s) === 10) || secs[secs.length - 1] || '';
    const r = sec ? stageForSection(sec) : undefined;
    const head = `<div class="row wrap" style="margin-bottom:12px">${tabs('bdTab', [['subjects', 'Subject choices'], ['eligibility', 'Eligibility'], ['ia', 'Internal marks'], ['results', 'Board results']], t)}
    <select class="input sm" style="width:auto" data-change="bpPick" data-k="bdSec" aria-label="Section">${secs.map(s => `<option ${s === sec ? 'selected' : ''}>${s}</option>`).join('')}</select>
    ${r ? chip(`${boardById(r.pack.board).short} ${r.pack.version} · ${r.stage.name}`, 'accent') : chip('No pack', 'bad')}</div>`;
    const body = !sec ? empty('No classes with students yet', 'users') : t === 'subjects' ? subjectsTab(sec) : t === 'eligibility' ? eligibilityTab(sec) : t === 'ia' ? iaSheet(sec) : resultsTab(sec);
    return `${embedded ? '' : pageHead('Board desk', 'Board subjects, exam eligibility, internal marks and board results, following each class’s board pack.')}${head}${body}`;
}
function subjectsTab(sec) {
    const lv = levelOfSection(sec);
    const rules = stageOf(lv)?.stage.subjects;
    if (!rules)
        return card('', empty('This class has no subject-combination rules in its pack.', 'book'));
    const list = studentsOf(sec).filter(s => !s.left);
    const bad = list.filter(s => checkCombination(lv, boardSubjectsOf(s)).length);
    return card(`${icon('book', 16)} ${sec} · ${list.length} students${bad.length ? ` · ${chip(`${bad.length} need attention`, 'bad')}` : ` · ${chip('All valid', 'ok')}`}`, `<p class="small muted" style="margin:0 0 10px">${rules.groups.map(g => `<b>${esc(g.name)}</b> ${g.min === g.max ? g.min : `${g.min}–${g.max}`}`).join(' · ')} · ${rules.minTotal}–${rules.maxTotal} in all.</p>
    <div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Subjects</th><th>Check</th><th></th></tr></thead><tbody>
    ${list.map(s => {
        const p = checkCombination(lv, boardSubjectsOf(s));
        return `<tr><td><b>${esc(s.name)}</b><div class="tiny faint">${esc(s.adm)}</div></td><td class="small">${esc(boardSubjectsOf(s).join(', '))}${s.boardSubjects?.length ? '' : ' <span class="tiny faint">(class default)</span>'}</td>
      <td class="small">${p.length ? `${chip('Problem', 'bad')}<div class="tiny faint">${esc(p.join(' '))}</div>` : chip('Valid', 'ok')}</td><td class="right">${can('academics', 'edit') ? `<button class="btn sm" data-act="bpSubj" data-id="${s.id}">${icon('pen', 14)}</button>` : ''}</td></tr>`;
    }).join('')}
    </tbody></table></div>`);
}
function eligibilityTab(sec) {
    const list = eligibilityFor(sec);
    const ok = list.filter(x => x.ok).length;
    const r = stageForSection(sec);
    return `<div class="grid g3">${kpi('Eligible', `${ok}/${list.length}`, `Attendance ${r?.pack.attendancePct ?? 0}%, IDs and subjects`, 'checkCircle', ok === list.length ? 'ok' : 'warn')}${kpi('Short of attendance', list.filter(x => x.problems.some(p => p.startsWith('Attendance'))).length, 'Medical or other condonation goes to the principal', 'calendar', 'warn')}${kpi('Missing IDs', list.filter(x => x.problems.some(p => /missing/.test(p))).length, 'Fix in the student record', 'id', 'bad')}</div>
  ${card(`${icon('checkCircle', 16)} ${sec} eligibility`, `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th class="num">Attendance</th><th>Status</th></tr></thead><tbody>
    ${list.map(x => `<tr><td><b>${esc(x.name)}</b></td><td class="num">${x.attPct}%</td><td class="small">${x.ok ? chip('Eligible', 'ok') : `${chip('Not yet', 'bad')}<div class="tiny faint">${esc(x.problems.join(' · '))}</div>`}</td></tr>`).join('')}
  </tbody></table></div>`, `<button class="btn sm" data-act="bpEligCsv" data-k="${sec}">${icon('download', 14)} CSV</button>`)}`;
}
/** Internal-assessment sheet for one section: components from the pack, exam-fed parts filled automatically. */
export function iaSheet(sec, onlyMine = false) {
    const r = stageForSection(sec);
    if (!r || !r.stage.internal)
        return card('', empty('The board pack for this class has no internal assessment.', 'award'));
    const subs = subjectsFor(sec).filter(x => !onlyMine || teacherFor(sec, x) === me());
    if (!subs.length)
        return card('', empty('You don’t teach a subject in this section.', 'book'));
    const sub = subs.includes(ui.iaSub) ? ui.iaSub : subs[0];
    const locked = iaLocked(sec, sub);
    const list = studentsOf(sec).filter(s => !s.left && boardSubjectsOf(s).includes(sub));
    const canEdit = can('exams', 'edit') && !locked;
    return card(`${icon('award', 16)} ${sec} · ${esc(sub)} · internal /${r.stage.internal}`, `<div class="row wrap" style="margin-bottom:10px">${subs.map(x => `<button class="btn sm ${x === sub ? 'primary' : ''}" data-act="ui" data-k="iaSub" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    <form data-form="bpIa" class="stack"><input type="hidden" name="sec" value="${sec}"><input type="hidden" name="sub" value="${esc(sub)}">
    <div class="table-wrap"><table class="table"><thead><tr><th>Student</th>${r.stage.components.map(c => `<th class="num">${esc(c.name)}<div class="tiny faint">/${c.max}${c.fromExams ? ' · from exams' : ''}</div></th>`).join('')}<th class="num">Total</th></tr></thead><tbody>
    ${list.map(s => { const ia = iaOf(s.id, sub); return `<tr><td>${esc(s.name)}</td>${ia.parts.map(p => `<td class="num">${p.c.fromExams ? (p.v ?? '<span class="faint">—</span>') : canEdit ? `<input class="input sm" style="width:64px;text-align:right" name="${p.c.id}:${s.id}" value="${p.v ?? ''}" inputmode="decimal" aria-label="${esc(s.name)} ${esc(p.c.name)}">` : (p.v ?? '—')}</td>`).join('')}<td class="num"><b>${ia.total ?? '—'}</b></td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="row wrap">${canEdit ? `<button class="btn primary">${icon('check', 16)} Save</button><button type="button" class="btn" data-act="bpIaLock" data-k="${sec}" data-v="${esc(sub)}">${icon('lock', 14)} Lock for upload</button>` : locked ? chip('Locked for the board upload', 'ok') : ''}<span class="tiny faint">Enter marks or AB. Periodic-test parts come from locked exam marks (best attempt, scaled).</span></div></form>`);
}
function resultsTab(sec) {
    const r = stageForSection(sec);
    const be = r?.stage.boardExam;
    if (!be || levelOfSection(sec) !== be.level)
        return card('', empty(`Board results are recorded for ${be ? esc(levelLabel(be.level)) : 'the board-exam class'}.`, 'award'));
    const list = studentsOf(sec).filter(s => !s.left);
    return card(`${icon('award', 16)} ${esc(be.name)} · ${be.attempts} attempt(s), ${be.rule === 'best' ? 'best score counts' : 'latest counts'}`, `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Attempts</th><th>Result used</th><th></th></tr></thead><tbody>
    ${list.map(s => {
        const at = S.boardResults?.[s.id] || [];
        const best = boardBest(s.id);
        return `<tr><td><b>${esc(s.name)}</b></td><td class="small">${at.length ? at.map(a => chip(`#${a.n}`)).join(' ') : '<span class="faint">None</span>'}</td>
      <td class="small">${Object.entries(best).map(([sub, b]) => `${esc(sub)} <b>${b.mark}</b>${b.attempt > 1 ? `<sup>#${b.attempt}</sup>` : ''}`).join(' · ') || '—'}</td>
      <td class="right">${can('exams', 'approve') ? `<button class="btn sm" data-act="bpAttempt" data-id="${s.id}">${icon('plus', 14)} Attempt</button>` : ''}</td></tr>`;
    }).join('')}
  </tbody></table></div>${be.note ? `<p class="tiny faint" style="margin:10px 0 0">${esc(be.note)}</p>` : ''}`);
}
// ---------- Admin → Government exports (pack-driven formats) ----------
export function packExportsCards() {
    const list = schoolExports();
    const secs = enrolledSections();
    return list.map(({ spec, pack }) => {
        const r = buildExport(spec.id);
        const bad = new Set(r.problems.map(p => p.row)).size;
        return `<section class="card stack"><div><div class="row between"><b>${esc(spec.name)}</b>${chip(spec.portal)}</div><p class="small muted" style="margin:4px 0 0">${spec.columns.length} columns in the portal’s order${spec.levels ? ` · ${spec.levels.map(levelLabel).join(', ')}` : ''} · from ${esc(boardById(pack.board).short)} ${esc(pack.version)}</p></div>
      <div class="row wrap">${chip(`${r.rows.length} row(s)`)}${r.problems.length ? chip(`${bad} row(s) with ${r.problems.length} problem(s)`, 'bad') : chip('Validated', 'ok')}</div>
      <div class="row wrap">${spec.source === 'students' || spec.source === 'ia' ? `<select class="input sm" style="width:auto" id="pex-${spec.id}"><option value="">All classes</option>${secs.filter(s => !spec.levels || spec.levels.includes(levelOfSection(s))).map(s => `<option>${s}</option>`).join('')}</select>` : ''}
        <button class="btn sm primary" data-act="pexRun" data-k="${spec.id}">${icon('download', 14)} Check and download</button>${r.problems.length ? `<button class="btn sm ghost" data-act="pexProblems" data-k="${spec.id}">See problems</button>` : ''}
        ${spec.source === 'facility' ? `<button class="btn sm ghost" data-act="pexFacility">${icon('pen', 14)} Facilities</button>` : ''}</div></section>`;
    }).join('');
}
function problemsModal(id) {
    const r = buildExport(id);
    openModal(`${modalHead(r.spec.name, `${r.problems.length} problem(s) to fix before upload`)}<div class="table-wrap" style="max-height:50vh;overflow:auto"><table class="table"><thead><tr><th class="num">Row</th><th>Who</th><th>Problem</th></tr></thead><tbody>
    ${r.problems.slice(0, 300).map(p => `<tr><td class="num">${p.row}</td><td class="small">${esc(p.who)}</td><td class="small">${esc(p.message)}</td></tr>`).join('')}</tbody></table></div>
    <div class="modal-foot"><button class="btn" data-act="pexProblemCsv" data-k="${id}">${icon('download', 14)} Problem list</button><button class="btn primary" data-act="close">Close</button></div>`);
}
// ---------- teacher portal ----------
export function teacherIa() {
    const mine = enrolledSections().filter(sec => subjectsFor(sec).some(x => teacherFor(sec, x) === me()) && stageForSection(sec)?.stage.internal);
    const sec = mine.includes(ui.tiaSec) ? ui.tiaSec : mine[0];
    return `${pageHead('Internal assessment', 'Components and maximum marks come from the board pack for each class.')}
  ${mine.length ? `<div class="row wrap" style="margin-bottom:12px">${mine.map(s => `<button class="btn sm ${s === sec ? 'primary' : ''}" data-act="ui" data-k="tiaSec" data-v="${s}">${s}</button>`).join('')}</div>${iaSheet(sec, true)}` : card('', empty('None of your classes has internal assessment in its pack.', 'award'))}`;
}
// ---------- actions ----------
export const packActions = {
    bpPick: (d, el) => { if (d.k)
        ui[d.k] = d.k === 'bpLevel' ? Number(el.value) : el.value; rerender(); },
    bdFilter: (d, el) => { if (d.k)
        ui[d.k] = el.value; rerender(); },
    bpAttach: (fd) => done(BP.attachPack(fd.key, Number(fd.from), Number(fd.to), fd.ay)),
    bpDetach: (d) => done(BP.detachPack(d.id || '')),
    bpAdopt: (d) => done(BP.adoptVersion(d.id || '', d.k || '', d.ay || AY)),
    bpExams: () => done(BP.applyExamStructure()),
    bpDue: (d) => done(BP.markCompliance(d.id || '', d.v === '1')),
    bpSubj: (d) => {
        const s = student(d.id || '');
        if (!s)
            return;
        const lv = levelOfSection(s.sec);
        const rules = stageOf(lv)?.stage.subjects;
        if (!rules)
            return;
        const cur = new Set(boardSubjectsOf(s));
        const offered = new Set([...subjectsFor(s.sec), ...cur]);
        openModal(`${modalHead(`Board subjects · ${esc(s.name)}`, `${esc(s.sec)} · ${rules.minTotal}–${rules.maxTotal} subjects`)}<form class="stack" data-form="bpSubjSave"><input type="hidden" name="sid" value="${s.id}">
      ${rules.groups.map(g => `<fieldset class="stack" style="border:0;padding:0;margin:0"><legend class="small"><b>${esc(g.name)}</b> <span class="tiny faint">choose ${g.min === g.max ? g.min : `${g.min}–${g.max}`}</span></legend><div class="row wrap">
        ${g.options.filter(o => offered.has(o)).map(o => `<label class="check-row"><input type="checkbox" class="check" name="subjects" value="${esc(o)}" ${cur.has(o) ? 'checked' : ''}> ${esc(o)}</label>`).join('') || '<span class="tiny faint">The class doesn’t offer these subjects (Academics → Subjects).</span>'}</div></fieldset>`).join('')}
      <p class="tiny faint" style="margin:0">A subject in two groups is counted once, in whichever group it fits.</p>
      <div class="modal-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Save</button></div></form>`);
    },
    bpSubjSave: (fd) => {
        const list = Array.isArray(fd.subjects) ? fd.subjects : fd.subjects ? [fd.subjects] : [];
        done(BP.setSubjects(String(fd.sid), [...new Set(list)]), closeModal);
    },
    bpIa: (fd) => {
        const r = stageForSection(fd.sec);
        if (!r)
            return;
        let last = {};
        for (const c of r.stage.components.filter(x => !x.fromExams)) {
            const entries = {};
            Object.entries(fd).filter(([k]) => k.startsWith(c.id + ':')).forEach(([k, v]) => { const t = String(v).trim().toUpperCase(); entries[k.slice(c.id.length + 1)] = t === '' ? '' : t === 'AB' ? 'AB' : Number(t); });
            if (!Object.keys(entries).length)
                continue;
            last = BP.recordIa(fd.sec, fd.sub, c.id, entries);
            if (last.error && !last.ev)
                return done(last);
        }
        done(last.ev ? last : { error: 'Nothing to save.' });
    },
    bpIaLock: (d) => done(BP.lockIa(d.k || '', d.v || '')),
    bpAttempt: (d) => {
        const s = student(d.id || '');
        const be = s && stageForSection(s.sec)?.stage.boardExam;
        if (!s || !be)
            return;
        const n = Math.min(be.attempts, (S.boardResults?.[s.id] || []).length + 1);
        openModal(`${modalHead(`${esc(be.name)} · ${esc(s.name)}`, be.improvementMax ? `Later attempts: up to ${be.improvementMax} subjects` : '')}<form class="stack" data-form="bpAttemptSave"><input type="hidden" name="sid" value="${s.id}">
      <label class="field">Attempt<select class="input" name="n">${Array.from({ length: be.attempts }, (_, i) => `<option ${i + 1 === n ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      <div class="form-grid">${boardSubjectsOf(s).map(sub => `<label class="field">${esc(sub)}<input class="input" name="m:${esc(sub)}" placeholder="0–100 or AB" inputmode="decimal"></label>`).join('')}</div>
      <p class="tiny faint" style="margin:0">Leave a subject blank if the student didn’t take it in this attempt.</p>
      <div class="modal-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Save</button></div></form>`);
    },
    bpAttemptSave: (fd) => {
        const marks = {};
        Object.entries(fd).filter(([k, v]) => k.startsWith('m:') && String(v).trim()).forEach(([k, v]) => { const t = String(v).trim().toUpperCase(); marks[k.slice(2)] = t === 'AB' ? 'AB' : Number(t); });
        done(BP.recordBoardAttempt(fd.sid, Number(fd.n), marks), closeModal);
    },
    bpEligCsv: (d) => downloadCSV(`eligibility-${d.k}.csv`, [['Student', 'Section', 'Attendance %', 'Eligible', 'Problems'], ...eligibilityFor(d.k || '').map(x => [x.name, x.sec, x.attPct, x.ok ? 'Y' : 'N', x.problems.join('; ')])]),
    pexRun: (d) => {
        const sec = document.getElementById(`pex-${d.k}`)?.value || undefined;
        const r = buildExport(d.k || '', { sec });
        if (r.problems.length) {
            toast(`${r.problems.length} problem(s) found. Fix them first so the portal accepts the file.`, 'bad');
            return problemsModal(d.k || '');
        }
        if (!r.rows.length)
            return toast('No rows for this file.', 'bad');
        downloadCSV(`${r.spec.id}${sec ? '-' + sec : ''}-${new Date().toISOString().slice(0, 10)}.csv`, [r.header, ...r.rows]);
    },
    pexProblems: (d) => problemsModal(d.k || ''),
    pexProblemCsv: (d) => { const r = buildExport(d.k || ''); downloadCSV(`${r.spec.id}-problems.csv`, [['Row', 'Who', 'Problem'], ...r.problems.map(p => [p.row, p.who, p.message])]); },
    pexFacility: () => openModal(`${modalHead('School facilities', 'For the UDISE+ facility module')}<form class="stack" data-form="pexFacilitySave"><div class="form-grid">${Object.entries(S.facility || {}).map(([k, v]) => `<label class="field">${esc(k)}<input class="input" name="${esc(k)}" value="${esc(v)}"></label>`).join('')}</div>
    <div class="modal-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Save</button></div></form>`),
    pexFacilitySave: (fd) => done(BP.saveFacility(fd), closeModal),
};
/** School-portal permission for each action (the Admin portal is the super admin and holds all). */
export const packPerms = {
    bpSubj: ['academics', 'edit'], bpSubjSave: ['academics', 'edit'], bpIa: ['exams', 'edit'], bpIaLock: ['exams', 'edit'], bpAttempt: ['exams', 'approve'], bpAttemptSave: ['exams', 'approve'],
};
