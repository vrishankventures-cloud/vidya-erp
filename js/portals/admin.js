import { activeTenant, plan, VENDOR } from '../platform.js';
import { S, A, SCHOOL, AY, USERS, todayISO, holdersOfRole, STAFF_PORTALS, STANDARD_CLASSES, WINGS, studentsOf, classTeacherOf, sectionDef, classOfSection, moduleOf } from '../store.js';
import { ask, ui, icon, esc, inr, chip, kpi, card, pageHead, tabs, toggle, empty, ago, fdt, toast, toastEvent, rerender, openModal, closeModal, modalHead, avatar, downloadCSV } from '../ui.js';
import { fenceSVG, osmFrame, staffIdCard, idCardThumb } from './shared.js';
import { dataImport, exports as govExports, admin2Actions } from './admin2.js';
import { enrolActions } from './enrol.js';
import { boardPacksView, packActions } from './packui.js';
import { reopenRequests, hrActions } from './hrui.js';
import { boardById } from '../boards.js';
import { feeStructureView, feeActions } from './feeui.js';
import { workflowCentre, approvalActions } from './approvals.js';
import { channelsAdmin, comActions } from './comui.js';
import { academicSetup, acadActions } from './acadui.js';
import { serverAudit, server, listAccounts, createAccount, createFaculty, resetAccount, setAccountActive, listOutbox, errMsg } from '../api.js';
const PORTAL_KEYS = ['school', 'teacher', 'student', 'parent'];
const ACTIONS = ['view', 'create', 'edit', 'approve', 'export'];
function overview() {
    const mods = Object.values(S.modules);
    const on = mods.filter(m => m.on).length;
    const day = Date.now() - 86400000;
    const ev24 = S.events.filter(e => e.at > day).length;
    const pend = S.leaves.filter(l => l.status === 'pending').length + S.regs.filter(r => r.status === 'pending').length + S.studentLeaves.filter(l => l.status === 'pending').length;
    const users = S.staff.length + S.students.length + new Set(S.students.map(s => s.parentId)).size + 1;
    const portals = [['school', 'School', 'briefcase'], ['teacher', 'Teacher', 'users'], ['student', 'Student', 'cap'], ['parent', 'Parent', 'heart']];
    return `${pageHead('Governance overview', `${esc(SCHOOL.org)} · ${esc(SCHOOL.name)} · AY ${AY}`, `<a class="btn" href="#/admin/events">${icon('zap', 16)} Event bus</a><a class="btn primary" href="#/admin/modules">${icon('layers', 16)} Module switchboard</a>`)}
  <div class="grid g4">
    ${kpi('Modules enabled', `${on}/${mods.length}`, 'Across 4 working portals', 'layers')}
    ${kpi('Users provisioned', users.toLocaleString('en-IN'), 'Staff, students & guardians', 'users', 'info')}
    ${kpi('Events (24 h)', ev24, 'Published on the event bus', 'zap', 'ok')}
    ${kpi('Open approvals', pend, 'Leave, regularisation, student leave', 'clock', pend ? 'warn' : 'ok')}
  </div>
  <div class="grid g-main">
    ${card(`${icon('grid', 18)} Portals`, `<div class="list">${portals.map(([k, l, ic]) => {
        const vis = Object.values(S.modules).filter(m => m.on && m.portals[k]).length;
        return `<div class="item"><span class="item-ic">${icon(ic, 18)}</span><div class="grow"><div class="t">${l} portal</div><div class="s">${vis} modules visible · ${esc(USERS[k].name)} (${esc(USERS[k].role.split('·')[0].trim())})</div></div>${chip('Live', 'ok')}<a class="btn sm" href="#/${k}">Open</a></div>`;
    }).join('')}</div>`)}
    ${card(`${icon('shield', 18)} Compliance status`, `<div class="list">
      <div class="item"><span class="item-ic ok">${icon('award', 18)}</span><div class="grow"><div class="t">Board pack</div><div class="s">${(S.packAttach || []).filter(a => a.ay === AY).map(a => { const p = S.packSnap?.[a.key]; return p ? `${esc(boardById(p.board).short)} ${esc(p.version)}` : esc(a.key); }).join(', ') || 'None attached'}</div></div></div>
      <div class="item"><span class="item-ic ${S.staff.some(s => s.police !== 'Verified') ? 'warn' : 'ok'}">${icon('shield', 18)}</span><div class="grow"><div class="t">Staff police verification</div><div class="s">${S.staff.filter(s => s.police === 'Verified').length}/${S.staff.length} verified · POCSO declarations on file</div></div></div>
      <div class="item"><span class="item-ic info">${icon('file', 18)}</span><div class="grow"><div class="t">APAAR IDs</div><div class="s">${S.students.filter(s => s.apaarStatus === 'Generated').length}/${S.students.length} generated · consent tracked</div></div></div>
      <div class="item"><span class="item-ic">${icon('lock', 18)}</span><div class="grow"><div class="t">Audit trail</div><div class="s">${S.audit.length} entries · retained 7 years</div></div></div></div>`)}
  </div>
  ${(() => { const t = activeTenant(); const pl = plan(t.plan); return card(`${icon('award', 18)} Subscription`, `<dl class="kv"><dt>Plan</dt><dd>${esc(pl.name)} · ${inr(pl.pricePerSeat)} / seat / year</dd><dt>Licensed seats</dt><dd>${t.seats.toLocaleString('en-IN')}</dd><dt>Status</dt><dd>${t.status === 'trial' ? `Trial until ${esc(t.trialEnds || '')}` : t.status === 'active' ? 'Active' : 'Suspended'}</dd><dt>Modules</dt><dd>${t.modules.length} of 11</dd></dl><p class="tiny faint" style="margin:12px 0 0">Managed by ${esc(VENDOR.name)}. Contact them to change plan, seats or branding.</p>`); })()}
  ${(() => { const om = ui.ovMod || ''; const evs = S.events.filter(e => !om || moduleOf(e.type) === om); const sel = `<select class="input sm" style="width:auto" data-change="ovMod"><option value="">All modules</option>${Object.entries(S.modules).map(([k, mo]) => `<option value="${esc(k)}" ${k === om ? 'selected' : ''}>${esc(mo.label)}</option>`).join('')}</select>`; return card(`${icon('zap', 18)} Latest events`, eventList(evs.slice(0, 5)), `<div class="row" style="gap:8px;flex-wrap:wrap">${sel}<a class="btn sm ghost" href="#/admin/events">View all ${icon('chev', 14)}</a></div>`); })()}`;
}
function eventList(list) {
    if (!list.length)
        return empty('No events yet', 'zap');
    return `<div>${list.map(e => `<div class="event"><span class="event-dot">${icon('zap', 16)}</span><div style="min-width:0"><div class="row between wrap"><code>${esc(e.type)}</code><span class="tiny faint">${ago(e.at)} · ${esc(e.actor)}</span></div><div style="margin-top:4px;font-weight:560">${esc(e.summary)}</div>${e.effects.length ? `<ul class="fx">${e.effects.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div></div>`).join('')}</div>`;
}
function modules() {
    return `${pageHead('Module switchboard', 'Enable or disable each module and choose which portals can see it. A disabled feature disappears from menus, APIs and apps on the next sync.')}
  ${card('', `<div class="search" style="margin-bottom:12px">${icon('search', 18)}<input class="input" type="search" placeholder="Filter modules…" data-input="filterRows" data-target="modRows" aria-label="Filter modules"></div><div class="table-wrap"><table class="table"><thead><tr><th>Module</th><th>Enabled</th>${PORTAL_KEYS.map(p => `<th class="center">${p[0].toUpperCase() + p.slice(1)}</th>`).join('')}</tr></thead><tbody id="modRows">
    ${Object.entries(S.modules).map(([k, m]) => `<tr data-q="${esc((m.label + ' ' + k).toLowerCase())}"><td><b>${esc(m.label)}</b><div class="tiny faint">${k}</div></td><td>${toggle(m.on, `data-change="mod" data-k="${k}" aria-label="Enable ${esc(m.label)}"`)}</td>
      ${PORTAL_KEYS.map(p => `<td class="center">${p in m.portals ? toggle(!!m.portals[p], `data-change="modp" data-k="${k}" data-p="${p}" ${m.on ? '' : 'disabled'} aria-label="${esc(m.label)} in ${p}"`) : '<span class="faint">—</span>'}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div>`)}
  <div class="notice">${icon('info', 18)}<div>Try it: switch off <b>Homework</b>, then open the Teacher, Student or Parent portal — the menu item is gone. Every change is written to the audit trail.</div></div>`;
}
function faculty() {
    const staffRoles = S.roles.filter(r => STAFF_PORTALS[r.portal]);
    const list = S.staff.filter(s => !s.left);
    const roleName = (id) => S.roles.find(r => r.id === id)?.name;
    return `${pageHead('Faculty', 'Onboard this school’s teaching and non-teaching staff. Each school keeps its own staff register — people are never shared across schools or branches.')}
  <div class="grid g-side">
    ${card(`${icon('users', 18)} Staff register (${list.length})`, list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th class="hide-sm">Designation</th><th class="hide-sm">Department</th><th>Role</th><th>Police</th><th></th></tr></thead><tbody>${list.map(s => `<tr><td><b class="small">${esc(s.name)}</b><div class="tiny faint">${esc(s.type)}${s.phone ? ' · ' + esc(s.phone) : ''}</div></td><td class="small hide-sm">${esc(s.desig)}</td><td class="small hide-sm">${esc(s.dept)}</td><td>${roleName(s.role) ? chip(esc(roleName(s.role))) : '<span class="tiny faint">—</span>'}</td><td>${s.police === 'Verified' ? chip('Verified', 'ok') : chip('Pending', 'warn')}</td><td class="right"><button class="btn sm ghost" data-act="idCard" data-kind="staff" data-id="${s.id}">${icon('file', 14)} ID card</button></td></tr>`).join('')}</tbody></table></div>` : empty('No faculty yet — add your first staff member', 'users'))}
    ${card(`${icon('plus', 18)} Add faculty`, `<form class="stack" data-form="addFaculty">
      <label class="field">Full name<input class="input" name="name" required autocomplete="off"></label>
      <div class="form-grid">
        <label class="field">Designation<input class="input" name="desig" placeholder="e.g. TGT Mathematics" required></label>
        <label class="field">Department<input class="input" name="dept" placeholder="e.g. Academics" required></label>
        <label class="field">Type<select class="input" name="type"><option>Teaching</option><option>Non-teaching</option></select></label>
        <label class="field">Gender<select class="input" name="gender"><option value="">—</option><option value="M">Male</option><option value="F">Female</option></select></label>
        <label class="field">Mobile<input class="input" name="phone" inputmode="tel"></label>
        <label class="field">Qualification<input class="input" name="qual" placeholder="e.g. M.Sc, B.Ed"></label>
        <label class="field">Monthly basic (₹)<input class="input" type="number" name="basic" min="0" value="40000"></label>
        <label class="field">Portal role<select class="input" name="roleId"><option value="">No sign-in role yet</option>${staffRoles.map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select></label>
        ${server.on ? `<label class="field">Email (for the login)<input class="input" type="email" name="email" placeholder="Optional — the login is emailed if set"></label>` : ''}
      </div>
      <details class="idc-access">
        <summary>${icon('lock', 15)} Give direct access to specific modules (optional)</summary>
        <p class="tiny faint" style="margin:8px 0 10px">Choose an access level for each module this person is responsible for. This creates a personal sign-in role for them. Leave every module on <b>No access</b> to use the portal role above.</p>
        <label class="field" style="max-width:280px">They sign into<select class="input sm" name="accessPortal"><option value="Teacher">Teacher portal (teaching staff)</option><option value="School">School / office portal (office staff)</option></select></label>
        <div class="access-grid" style="margin-top:12px">${Object.entries(S.modules).filter(([, m]) => m.on).map(([k, m]) => `<div class="access-row"><span class="small">${esc(m.label)}</span><select class="input sm" name="mod:${esc(k)}" aria-label="${esc(m.label)} access level"><option value="">No access</option><option value="view">View only</option><option value="edit">View &amp; edit</option><option value="full">Full (incl. approve &amp; export)</option></select></div>`).join('')}</div>
        <p class="tiny faint" style="margin:8px 0 0">View = read only · Edit = add and change records · Full = also approve and export.</p>
      </details>
      ${server.on ? `<label class="check-row"><input type="checkbox" class="check" name="makeLogin" checked> Create their sign-in login now — a temporary password is shown once</label>` : '<p class="tiny faint" style="margin:0">Demo mode: sign-in is passwordless, so no login is created. On the server, a login can be created here in the same step.</p>'}
      <button class="btn primary" style="width:max-content">${icon('check', 16)} Onboard faculty</button>
      <p class="tiny faint" style="margin:0">Creates the staff record in this school only. Assign or change the portal role any time under Roles &amp; access.</p>
    </form>`)}
  </div>`;
}
// Principal / super-admin: every student and staff ID card, students grouped by class,
// each one flippable and downloadable as a high-resolution image.
function idCards() {
    const tab = ui.idTab === 'staff' ? 'staff' : 'students';
    const tabBtn = (id, label) => `<button class="tab ${tab === id ? 'active' : ''}" data-act="ui" data-k="idTab" data-v="${id}">${label}</button>`;
    const head = pageHead('ID cards', 'Identity cards for every student and staff member. Students are grouped by class. Flip any card to see the back, download it in high resolution, or print it.');
    const tabsBar = `<div class="tabs">${tabBtn('students', 'Students')}${tabBtn('staff', 'Staff')}</div>`;
    if (tab === 'staff') {
        const list = S.staff.filter(s => !s.left);
        return `${head}${tabsBar}${card(`${icon('users', 18)} Staff ID cards (${list.length})`, list.length ? `<div class="idc-grid">${list.map(s => idCardThumb('staff', s.id)).join('')}</div>` : empty('No staff yet', 'users'))}`;
    }
    const students = S.students.filter(s => !s.left);
    const secs = [...new Set(students.map(s => s.sec))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const sel = ui.idSec ? String(ui.idSec) : '';
    const filter = `<div class="row wrap" style="margin-bottom:16px"><label class="field" style="max-width:260px;margin:0">Show class<select class="input" data-change="idSec"><option value="">All classes</option>${secs.map(sc => `<option value="${esc(sc)}" ${sc === sel ? 'selected' : ''}>Class ${esc(sc)}</option>`).join('')}</select></label></div>`;
    const groups = (sel && secs.includes(sel) ? [sel] : secs);
    const body = groups.map(sc => {
        const list = students.filter(s => s.sec === sc).sort((a, b) => a.roll - b.roll);
        return list.length ? card(`${icon('cap', 18)} Class ${esc(sc)} · ${list.length} student(s)`, `<div class="idc-grid">${list.map(s => idCardThumb('student', s.id)).join('')}</div>`) : '';
    }).join('');
    return `${head}${tabsBar}${filter}${students.length ? body : empty('No students enrolled yet', 'cap')}`;
}
function roles() {
    const rid = ui.role || S.roles[0].id;
    const r = S.roles.find(x => x.id === rid) || S.roles[0];
    return `${pageHead('Roles & access', 'Roles are bundles of permissions (module × action) with a scope. Sensitive fields are masked unless a role is granted access.', `<button class="btn" data-act="newRole">${icon('plus', 16)} Custom role</button>`)}
  <div class="grid g-main g-side">
    ${card(`${icon('users', 18)} Role catalogue`, `<div class="list">${S.roles.map(x => `<a class="notif ${x.id === rid ? 'unread' : ''}" href="#" data-act="ui" data-k="role" data-v="${x.id}"><span class="item-ic">${icon('user', 18)}</span><div class="grow"><div class="t">${esc(x.name)}</div><div class="s">${esc(x.portal)} · ${STAFF_PORTALS[x.portal] ? (holdersOfRole(x.id).length ? esc(holdersOfRole(x.id).map(h => h.name).join(', ')) : '<span class="warn-t">no one assigned</span>') : `${x.users} user(s)`}</div></div>${x.system ? chip('System') : chip('Custom', 'accent')}</a>`).join('')}</div>`)}
    <div class="stack-lg">${STAFF_PORTALS[r.portal] ? card(`${icon('user', 18)} Who holds ${esc(r.name)}`, `<div class="list">${holdersOfRole(r.id).map(h => `<div class="item">${avatar(h.name, 28)}<div class="grow"><div class="t small">${esc(h.name)}</div><div class="s">${esc(h.desig)}</div></div><a class="btn sm" href="#/" data-act="login" data-p="${STAFF_PORTALS[r.portal]}" data-u="${h.id}">Sign in as</a><button class="btn sm ghost" data-act="unassignRole" data-id="${h.id}" aria-label="Remove ${esc(h.name)} from ${esc(r.name)}">${icon('x', 14)} Remove</button></div>`).join('') || '<p class="small muted" style="margin:0 0 12px">No one holds this role yet, so it can’t be signed in to.</p>'}</div>
      <form class="row wrap" data-form="assignRole" style="margin-top:12px"><input type="hidden" name="role" value="${r.id}"><select class="input sm grow" name="staff" style="min-width:200px" aria-label="Staff member">${S.staff.filter(x => x.role !== r.id).map(x => `<option value="${x.id}">${esc(x.name)} · ${esc(S.roles.find(y => y.id === x.role)?.name ?? x.desig)}</option>`).join('')}</select><button class="btn sm primary">${icon('plus', 14)} Assign</button></form>
      <p class="tiny faint" style="margin:8px 0 0">Each staff member holds one role; assigning moves them from their current role. Remove takes the role away, so they can’t sign in to this portal.</p>
      ${!r.system ? `<button class="btn sm ghost" style="margin-top:10px" data-act="deleteRole" data-id="${r.id}" ${holdersOfRole(r.id).length ? 'disabled title="Remove the holders first"' : ''}>${icon('x', 14)} Delete this role</button>` : ''}`) : ''}
    ${card(`${icon('lock', 18)} ${esc(r.name)} — permissions`, `<div class="table-wrap"><table class="table perm-grid"><thead><tr><th>Module</th>${ACTIONS.map(a => `<th>${a}</th>`).join('')}</tr></thead><tbody>
      ${Object.entries(S.modules).map(([k, m]) => `<tr><td>${esc(m.label)}</td>${ACTIONS.map(a => `<td><input type="checkbox" class="check" ${(r.perms[k] || []).includes(a) ? 'checked' : ''} data-change="perm" data-r="${r.id}" data-m="${k}" data-a="${a}" aria-label="${esc(r.name)} ${k} ${a}"></td>`).join('')}</tr>`).join('')}
    </tbody></table></div><p class="tiny faint" style="margin:12px 0 0">Scope: ${r.portal === 'Teacher' ? 'own sections' : r.portal === 'Parent' ? 'own children' : r.portal === 'Student' ? 'self' : 'campus'} · changes apply on the user's next request.</p>`)}
  </div></div>
  ${card(`${icon('shield', 18)} Field-level security`, `<div class="table-wrap"><table class="table perm-grid"><thead><tr><th>Sensitive field</th>${S.roles.slice(0, 6).map(x => `<th>${esc(x.name)}</th>`).join('')}</tr></thead><tbody>
    ${Object.entries(S.masking).map(([f, list]) => `<tr><td><b>${esc(f)}</b></td>${S.roles.slice(0, 6).map(x => `<td>${toggle(list.includes(x.id), `data-change="mask" data-f="${esc(f)}" data-r="${x.id}" aria-label="${esc(f)} visible to ${esc(x.name)}"`)}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div><p class="tiny faint" style="margin:12px 0 0">On = visible unmasked. Off = shown as XXXX. Government IDs are also encrypted at field level.</p>`)}`;
}
function fences() {
    const fid = ui.fence || S.fences[0]?.id;
    const f = S.fences.find(x => x.id === fid) || S.fences[0];
    const p = S.policy.attendance;
    const today = S.staffAtt[todayISO()] || {};
    const pts = Object.entries(today).filter(([, v]) => v.lat != null && v.lng != null).map(([id, v]) => ({ lat: v.lat, lng: v.lng, label: `${S.staff.find(s => s.id === id)?.name} · ${v.in}` }));
    return `${pageHead('Geo-fences & attendance policy', 'School management draws the fence, sets timings and decides what happens outside it. Changes are audited and take effect from today.', `<button class="btn" data-act="newFence">${icon('plus', 16)} New fence</button>`)}
  <div class="grid g-main">
    ${card(`${icon('map', 18)} ${esc(f?.name || 'Fence')}`, f ? `
      <div class="grid g2" style="gap:16px;align-items:start">
        <div>${fenceSVG([f, ...S.fences.filter(x => x.id !== f.id && x.active)], pts, ui.myLoc)}<div class="legend" style="justify-content:center;margin-top:8px"><span><i style="background:var(--ok)"></i>Today's punches</span><span><i style="background:var(--accent)"></i>This fence</span></div></div>
        <form class="stack" data-form="saveFence">
          <input type="hidden" name="id" value="${f.id}">
          <label class="field">Fence name<input class="input" name="name" value="${esc(f.name)}" required></label>
          <div class="form-grid"><label class="field">Latitude<input class="input" name="lat" type="number" step="0.000001" value="${f.lat}" required></label><label class="field">Longitude<input class="input" name="lng" type="number" step="0.000001" value="${f.lng}" required></label></div>
          <label class="field">Radius: <b id="radOut" style="color:var(--text)">${f.radius} m</b><input type="range" name="radius" min="30" max="1000" step="10" value="${f.radius}" data-input="radius" style="accent-color:var(--accent)"></label>
          <label class="field">Shape<select class="input" name="shape" data-change="fenceShape"><option value="circle" ${f.shape !== 'polygon' ? 'selected' : ''}>Circle (centre and radius)</option><option value="polygon" ${f.shape === 'polygon' ? 'selected' : ''}>Polygon (corners)</option></select></label>
          <label class="field" id="polyPts" ${f.shape === 'polygon' ? '' : 'hidden'}>Corners, one “latitude, longitude” per line (3 or more)<textarea class="input mono" name="points" rows="5" placeholder="12.971600, 77.594600">${(f.points ?? []).map(p => p.join(', ')).join('\n')}</textarea></label>
          <div class="form-grid"><label class="field">Active from<input class="input" type="date" name="from" value="${f.from ?? ''}"></label><label class="field">Until (temporary)<input class="input" type="date" name="to" value="${f.to ?? ''}"></label></div>
          <div class="field">Who can punch here<div class="check-grid">${S.roles.filter(r => r.portal !== 'Parent' && r.portal !== 'Student').map(r => `<label class="check-row"><input type="checkbox" class="check" name="roles" value="${r.id}" ${f.roles?.includes(r.id) ? 'checked' : ''}> ${esc(r.name)}</label>`).join('')}</div><span class="tiny faint">None ticked means everyone. For a trip or exam centre, tick roles or name people below.</span></div>
          <label class="field">Named staff<select class="input" name="staffIds" multiple size="4">${S.staff.map(x => `<option value="${x.id}" ${f.staffIds?.includes(x.id) ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
          <div class="row wrap"><button type="button" class="btn" data-act="useMyLoc">${icon('pin', 16)} Centre on my location</button><button class="btn primary" type="submit">${icon('check', 16)} Save fence</button></div>
          ${ui.myLoc ? `<div class="tiny muted">Your position: ${ui.myLoc.lat.toFixed(5)}, ${ui.myLoc.lng.toFixed(5)} (±${Math.round(ui.myLoc.acc)} m)</div>` : ''}
        </form>
      </div>
      <div style="margin-top:16px">${osmFrame(f)}</div>` : empty('No fence'))}
    <div class="stack-lg">
      ${card(`${icon('layers', 18)} All fences`, `<div class="list">${S.fences.map(x => `<div class="item"><span class="item-ic ${x.active ? '' : 'warn'}">${icon('pin', 18)}</span><a class="grow" href="#" data-act="ui" data-k="fence" data-v="${x.id}" style="text-decoration:none"><div class="t">${esc(x.name)} ${x.id === f?.id ? chip('Editing', 'accent') : ''}</div><div class="s">Circle · ${x.radius} m · ${esc(x.assigned || '')}</div></a>${toggle(x.active, `data-change="fenceOn" data-id="${x.id}" aria-label="Activate ${esc(x.name)}"`)}</div>`).join('')}</div>`)}
      ${card(`${icon('clock', 18)} Punch policy`, `<form class="stack" data-form="savePolicy">
        <div class="form-grid">
          <label class="field">Window opens<input class="input" type="time" name="start" value="${p.start}"></label>
          <label class="field">Late after<input class="input" type="time" name="late" value="${p.late}"></label>
          <label class="field">Half day after<input class="input" type="time" name="halfDay" value="${p.halfDay}"></label>
          <label class="field">Shift ends<input class="input" type="time" name="end" value="${p.end}"></label>
          <label class="field">Earliest punch-out<input class="input" type="time" name="earliestOut" value="${p.earliestOut ?? p.halfDay}"></label>
          <label class="field">Grace after “late” (min)<input class="input" type="number" min="0" max="60" name="grace" value="${p.grace ?? 10}"></label>
          <label class="field">Late marks per ½ day pay cut<input class="input" type="number" min="0" max="10" name="latesPerHalfDay" value="${p.latesPerHalfDay ?? 3}"></label>
          <label class="field">Absences in a row before a nudge<input class="input" type="number" min="2" max="10" name="consecutiveAbsent" value="${p.consecutiveAbsent ?? 3}"></label>
          <label class="field">Accept offline punches within (h)<input class="input" type="number" min="0" max="72" name="offlineHours" value="${p.offlineHours ?? 12}"></label>
          <label class="field">Keep punch locations (days)<input class="input" type="number" min="30" max="1825" name="keepCoordsDays" value="${p.keepCoordsDays ?? 365}"></label>
          <label class="field">Keep selfies (days)<input class="input" type="number" min="7" max="365" name="keepSelfieDays" value="${p.keepSelfieDays ?? 90}"></label>
          <label class="field">Student attendance cut-off<input class="input" type="time" name="cutoff" value="${p.cutoff}"></label>
          <label class="field">GPS accuracy limit (m)<input class="input" type="number" min="5" max="500" name="accuracy" value="${p.accuracy}"></label>
          <label class="field full">Outside the fence<select class="input" name="outside"><option value="block" ${p.outside === 'block' ? 'selected' : ''}>Block the punch</option><option value="approve" ${p.outside === 'approve' ? 'selected' : ''}>Allow a regularisation request with reason</option></select></label>
        </div>
        <div class="list">
          ${[['selfie', 'Selfie with every punch (kept for the days above)', 'camera'], ['deviceBinding', 'One registered phone per person (change needs HR approval)', 'phone'], ['studentFence', 'Teacher must be inside a fence to submit the class register', 'pin'], ['allowDemoLocation', 'Test mode: accept demo locations (switch off before go-live)', 'alert']].map(([k, l, ic]) => `<label class="item" style="cursor:pointer"><span class="item-ic">${icon(ic, 18)}</span><span class="grow t">${l}</span>${toggle(!!p[k], `name="${k}"`)}</label>`).join('')}
        </div>
        <button class="btn primary" type="submit">${icon('check', 16)} Save policy</button>
      </form>`)}
    </div>
  </div>`;
}
function workflows() {
    return `${pageHead('Workflow centre', 'Configurable approval chains with levels, escalation timers and delegation.')}
  <div class="grid g3">${S.workflows.map(w => `<article class="card stack">
    <div class="row between"><b>${esc(w.name)}</b>${chip(`SLA ${w.sla} h`, 'accent')}</div>
    <div class="row wrap">${w.levels.map((l, i) => `${i ? `<span class="faint">${icon('chev', 14)}</span>` : ''}${chip(l)}`).join('')}</div>
    <p class="tiny muted" style="margin:0">${esc(w.note)}</p>
    <button class="btn sm" data-act="editWf" data-id="${w.id}">${icon('pen', 14)} Edit chain</button>
  </article>`).join('')}</div>`;
}
function events() {
    const t = ui.evTab || 'events';
    const types = [...new Set(S.events.map(e => e.type))].sort();
    const f = ui.evType || '';
    const m = ui.evMod || '';
    const modSel = `<select class="input sm" style="width:auto" data-change="evMod"><option value="">All modules</option>${Object.entries(S.modules).map(([k, mo]) => `<option value="${esc(k)}" ${k === m ? 'selected' : ''}>${esc(mo.label)}</option>`).join('')}</select>`;
    const list = S.events.filter(e => (!f || e.type === f) && (!m || moduleOf(e.type) === m));
    const auditRows = S.audit.filter(a => !m || moduleOf(a.action) === m);
    return `${pageHead('Event bus & audit trail', 'Every domain action publishes an event; other modules subscribe and react. The audit trail is immutable and exportable.', tabs('evTab', [['events', 'Event stream'], ['audit', 'Audit trail'], ...(server.on ? [['server', 'Server log']] : [])], t))}
  ${t === 'server' ? serverLog() : ''}
  ${t === 'server' ? '' : t === 'events' ? card(`${icon('zap', 18)} ${list.length} event(s)`, eventList(list.slice(0, 60)), `<div class="row" style="gap:8px;flex-wrap:wrap">${modSel}<select class="input sm" style="width:auto" data-change="evType"><option value="">All event types</option>${types.map(x => `<option ${x === f ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`)
        : card(`${icon('lock', 18)} Audit trail`, `<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Who</th><th>Portal</th><th>Action</th><th>Detail</th><th>Device</th></tr></thead><tbody>${auditRows.slice(0, 80).map(a => `<tr><td class="mono tiny">${fdt(a.at)}</td><td>${esc(a.actor)}</td><td>${chip(a.portal)}</td><td><code>${esc(a.action)}</code></td><td class="small">${esc(a.detail)}</td><td class="tiny faint">${esc(a.device)}</td></tr>`).join('')}</tbody></table></div>`, `<div class="row" style="gap:8px">${modSel}<button class="btn sm" data-act="exportAudit">${icon('download', 14)} Export CSV</button></div>`)}`;
}
/** Server-side audit: every action, who did it, from which address and device, and whether the hash chain is intact. */
function serverLog() {
    if (!loadOnce('srvAudit', serverAudit))
        return card('', '<p class="muted">Loading…</p>');
    const d = ui.srvAudit;
    if (!d)
        return card('', '<p class="muted">Loading…</p>');
    const device = (ua) => !ua ? '—' : /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /node|undici/i.test(ua) ? 'Script' : 'Other';
    return `${d.chain.ok ? `<div class="notice">${icon('checkCircle', 16)}<div class="small"><b>Chain intact.</b> ${d.chain.rows} logged action(s) checked; none has been altered or removed.</div></div>`
        : `<div class="notice" style="background:var(--bad-bg)">${icon('alert', 16)}<div class="small"><b>Chain broken at entry ${d.chain.brokenAt}.</b> A log row was changed or deleted after it was written.</div></div>`}
  ${card(`${icon('lock', 16)} Server log · last ${d.rows.length}`, `<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Result</th><th class="hide-sm">From</th></tr></thead><tbody>
    ${d.rows.map(r => `<tr><td class="small">${ago(new Date(r.at).getTime())}</td><td class="small">${esc(r.name ?? 'System')}<div class="tiny faint">${esc(r.kind ?? '')}</div></td><td class="small mono">${esc(r.action)}</td><td>${r.ok ? chip('Done', 'ok') : `${chip('Refused', 'bad')}<div class="tiny faint">${esc(r.error ?? '')}</div>`}</td><td class="small hide-sm">${esc(r.ip ?? '—')}<div class="tiny faint">${device(r.user_agent)}</div></td></tr>`).join('')}
  </tbody></table></div>`, `<button class="btn sm" data-act="srvAuditReload">${icon('refresh', 14)} Refresh</button>`)}`;
}
function compliance() {
    const apaar = S.students.filter(s => s.apaarStatus === 'Generated').length;
    const ret = [['Academic & transfer-certificate records', 'Permanent'], ['Fee and payroll records', '8 years'], ['Attendance punch coordinates', '1 year'], ['Punch selfies', '90 days'], ['Rejected applicant data', '1 year'], ['Audit trail', '7 years']];
    return `${pageHead('Compliance centre', 'DPDP Act 2023 readiness: the school is the Data Fiduciary; the platform processes data on its instructions.')}
  <div class="grid g4">
    ${kpi('Parental consents', `${S.students.length - 3}/${S.students.length}`, 'Verifiable consent on file', 'checkCircle', 'ok')}
    ${kpi('APAAR generated', `${apaar}/${S.students.length}`, 'Admission never blocked on it', 'file', 'info')}
    ${kpi('Data requests', '0 open', 'Access, correction, erasure', 'inbox', 'ok')}
    ${kpi('Breach log', '0 incidents', 'Last drill: 14 days ago', 'shield', 'ok')}
  </div>
  <div class="grid g2">
    ${card(`${icon('clock', 18)} Retention schedule`, `<div class="table-wrap"><table class="table"><thead><tr><th>Record</th><th>Retention</th></tr></thead><tbody>${ret.map(([a, b]) => `<tr><td>${a}</td><td>${chip(b)}</td></tr>`).join('')}</tbody></table></div>`)}
    ${card(`${icon('shield', 18)} Child-safety rules (enforced)`, `<div class="list">${['No advertising or profiling of students', 'No public profiles; no student-to-student open chat', 'Teacher–parent chat moderated and limited to school hours', 'Location read only at the moment of a punch — no background tracking', 'Student location never collected from a student’s own device by default', 'All media access logged'].map(x => `<div class="item"><span class="item-ic ok">${icon('check', 16)}</span><span class="small">${x}</span></div>`).join('')}</div>`)}
  </div>`;
}
// ---------- classes & sections ----------
function classes() {
    const all = S.classes.slice().sort((a, b) => a.level - b.level);
    const secs = all.flatMap(c => c.sections);
    const seats = secs.reduce((a, x) => a + x.capacity, 0);
    const enrolled = secs.reduce((a, x) => a + studentsOf(x.id).length, 0);
    const missing = STANDARD_CLASSES.filter(c => !c.program && !S.classes.some(x => x.id === c.id));
    return `${pageHead('Classes & sections', 'Pre-Nursery to Class 10, plus preschool programmes (Play Group, Nursery, Euro Junior, Euro Senior). Create classes, add sections, and set each section’s capacity and class teacher.', `${missing.length ? `<button class="btn" data-act="restoreStd">${icon('refresh', 16)} Add ${missing.length} standard class(es)</button>` : ''}<button class="btn primary" data-act="newClass">${icon('plus', 16)} Add class</button>`)}
  <div class="grid g4">
    ${kpi('Classes', all.length, `${all.filter(c => c.sections.length).length} with sections`, 'cap')}
    ${kpi('Sections', secs.length, `${secs.filter(x => classTeacherOf(x.id)).length} with a class teacher`, 'grid')}
    ${kpi('Seats', seats.toLocaleString('en-IN'), 'Total section capacity', 'users')}
    ${kpi('Enrolled', enrolled, seats ? `${Math.round(enrolled / seats * 100)}% of seats filled` : 'No seats yet', 'checkCircle')}
  </div>
  ${WINGS.map(w => {
        const list = all.filter(c => c.wing === w);
        if (!list.length)
            return '';
        return card(`${icon('layers', 16)} ${w}`, `<div class="table-wrap"><table class="table" style="table-layout:fixed;min-width:640px"><colgroup><col style="width:18%"><col><col style="width:16%"><col style="width:10%"><col style="width:10%"></colgroup><thead><tr><th>Class</th><th>Sections</th><th class="num">Tuition / quarter</th><th class="num">Enrolled</th><th></th></tr></thead><tbody>
    ${list.map(c => {
            const n = c.sections.reduce((a, x) => a + studentsOf(x.id).length, 0);
            return `<tr>
      <td><b>${esc(c.name)}</b>${c.custom ? ` ${chip('Custom')}` : ''}</td>
      <td><div class="row wrap">${c.sections.length ? c.sections.map(x => { const k = studentsOf(x.id).length; const ct = classTeacherOf(x.id); return `<button class="chip" style="cursor:pointer;height:24px" data-act="editSection" data-id="${x.id}" title="${esc(ct ? 'Class teacher: ' + ct.name : 'No class teacher')}">${esc(x.id)} · ${k}/${x.capacity}${ct ? '' : ' · no CT'}</button>`; }).join('') : '<span class="faint small">No sections yet</span>'}
        ${c.sections.length < 10 ? `<button class="btn sm ghost" data-act="addSection" data-id="${c.id}">${icon('plus', 14)} Section</button>` : ''}</div></td>
      <td class="num">${inr(c.tuition)}</td><td class="num">${n}</td>
      <td class="right"><div class="row" style="justify-content:flex-end"><button class="btn sm ghost" data-act="editClass" data-id="${c.id}" aria-label="Edit ${esc(c.name)}">${icon('pen', 14)}</button>${n ? '' : `<button class="btn sm ghost" data-act="removeClass" data-id="${c.id}" aria-label="Remove ${esc(c.name)}">${icon('x', 14)}</button>`}</div></td></tr>`;
        }).join('')}
  </tbody></table></div>`);
    }).join('')}
  <div class="notice">${icon('info', 16)}<div>New sections get a timetable template with unassigned subject teachers, and open mark sheets. A class or section can be removed only while no student is enrolled in it.</div></div>`;
}
/** Order value that places a custom class right after the chosen one (or before all). */
function levelAfter(afterId) {
    const sorted = S.classes.slice().sort((a, b) => a.level - b.level);
    const i = sorted.findIndex(c => c.id === afterId);
    if (i < 0)
        return (sorted[0]?.level ?? 0) - 1;
    const next = sorted[i + 1];
    return next ? (sorted[i].level + next.level) / 2 : sorted[i].level + 1;
}
function classModal() {
    const avail = STANDARD_CLASSES.filter(c => !S.classes.some(x => x.id === c.id));
    const stdAvail = avail.filter(c => !c.program);
    const progAvail = avail.filter(c => c.program);
    const stdOpt = (c) => `<option value="${c.id}" data-fee="${c.tuition}">${esc(c.name)} · ${c.wing}</option>`;
    openModal(`${modalHead('Add class', 'A standard class from Pre-Nursery to Class 10, a preschool programme, or a custom one')}
  <form class="stack" data-form="createClass">
    <div class="tabs" role="radiogroup">${avail.length ? '<label class="tab active" style="display:inline-flex;align-items:center;gap:6px"><input type="radio" name="kind" value="std" checked data-change="classKind" class="check"> Standard</label>' : ''}<label class="tab ${avail.length ? '' : 'active'}" style="display:inline-flex;align-items:center;gap:6px"><input type="radio" name="kind" value="custom" ${avail.length ? '' : 'checked'} data-change="classKind" class="check"> Custom</label></div>
    <div id="stdFields" ${avail.length ? '' : 'hidden'}><label class="field">Class<select class="input" name="stdId" data-change="stdPick">${stdAvail.map(stdOpt).join('')}${progAvail.length ? `<optgroup label="Preschool programmes">${progAvail.map(stdOpt).join('')}</optgroup>` : ''}</select></label></div>
    <div id="customFields" class="form-grid" ${avail.length ? 'hidden' : ''}>
      <label class="field">Class name<input class="input" name="name" maxlength="40" placeholder="e.g. Playgroup"></label>
      <label class="field">Wing<select class="input" name="wing">${WINGS.map(w => `<option>${w}</option>`).join('')}</select></label>
      <label class="field full">Comes after<select class="input" name="after"><option value="">Before all classes</option>${S.classes.slice().sort((a, b) => a.level - b.level).map(c => `<option value="${c.id}" ${c.id === 'ukg' ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    </div>
    <div class="form-grid">
      <label class="field">Tuition per quarter (₹)<input class="input" type="number" name="tuition" min="0" step="500" value="${avail[0]?.tuition ?? 18000}" required></label>
      <label class="field">Sections to create<select class="input" name="sections">${[0, 1, 2, 3, 4, 5, 6].map(n => `<option ${n === 1 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="field">Capacity per section<input class="input" type="number" name="capacity" min="1" max="80" value="40" required></label>
    </div>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">${icon('plus', 16)} Create class</button></div>
  </form>`);
}
function sectionModal(id) {
    const d = sectionDef(id), c = classOfSection(id);
    if (!d || !c)
        return;
    const ct = classTeacherOf(id);
    const k = studentsOf(id).length;
    const teachers = S.staff.filter(x => x.type === 'Teaching');
    openModal(`${modalHead(`Section ${id}`, `${esc(c.name)} · ${k} student(s) enrolled`)}
  <form class="stack" data-form="saveSection"><input type="hidden" name="id" value="${id}">
    <div class="form-grid">
      <label class="field">Capacity<input class="input" type="number" name="capacity" min="${Math.max(1, k)}" max="80" value="${d.capacity}" required></label>
      <label class="field">Class teacher<select class="input" name="classTeacher"><option value="">— None —</option>${teachers.map(t => `<option value="${t.id}" ${ct?.id === t.id ? 'selected' : ''}>${esc(t.name)}${t.classTeacher && t.classTeacher !== id ? ` (now ${t.classTeacher})` : ''}</option>`).join('')}</select></label>
    </div>
    <p class="tiny faint" style="margin:0">A teacher can be class teacher of one section; choosing someone already assigned moves them here.</p>
    <div class="modal-foot">${k ? '' : `<button type="button" class="btn danger" data-act="removeSection" data-id="${id}" style="margin-right:auto">Remove section</button>`}<button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Save</button></div>
  </form>`);
}
// ---------- server mode: logins and outgoing messages ----------
function loadOnce(key, fetcher) {
    if (ui[key] !== undefined)
        return true;
    ui[key] = null;
    fetcher().then(v => { ui[key] = v; rerender(); }).catch(e => { ui[key] = undefined; toast(esc(errMsg(e)), 'bad'); });
    return false;
}
const KIND_LABEL = { admin: 'School admin', staff: 'Staff', student: 'Student', parent: 'Parent' };
function accounts() {
    const ready = loadOnce('accts', async () => (await listAccounts()).users);
    const rows = (ui.accts || []);
    const roleOf = (r) => r.kind === 'staff' ? (S.roles.find(x => x.id === S.staff.find(st => st.id === r.ref_id)?.role)?.name ?? 'No role') : KIND_LABEL[r.kind];
    return `${pageHead('Users & logins', 'Sign-in accounts for this school. Each person signs in with their own login and password, or a one-time code sent to their phone or email.', `<button class="btn primary" data-act="newAcct">${icon('plus', 16)} Create login</button>`)}
  ${card(`${icon('shield', 16)} Sign-in security`, `<div class="list">
      <div class="item"><div class="grow"><div class="t small">Require two-step sign-in for admin, finance and HR</div><div class="s">The school admin, and staff whose role can create, edit or approve fees or HR, must add a code from an authenticator app when they sign in. Others can turn it on for themselves.</div></div>${toggle(!!S.policy.security?.mfa, 'data-change="secMfa" aria-label="Require two-step sign-in"')}</div>
      <div class="item"><div class="grow"><div class="t small">New students, parents and staff get logins automatically</div><div class="s">When a student is admitted, enrolled or imported, they and their parent get a login and an SMS. Leavers lose theirs when their transfer certificate is issued. They sign in with a one-time code to their mobile.</div></div>${chip('On', 'ok')}</div>
      <div class="item"><div class="grow"><div class="t small">Idle sign-out</div><div class="s">Sessions end after 12 hours without activity.</div></div>${chip('12 h')}</div></div>`)}
  ${!ready ? card('', empty('Loading accounts…', 'users')) : card(`${icon('users', 16)} ${rows.length} account(s)`, `<div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Login</th><th>Access</th><th class="hide-sm">Contact</th><th>Status</th><th class="hide-sm">Last sign-in</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr><td><b class="small">${esc(r.name)}</b></td><td class="mono small">${esc(r.login)}</td><td class="small">${esc(roleOf(r))}</td><td class="hide-sm tiny muted">${esc([r.phone, r.email].filter(Boolean).join(' · ') || '—')}</td>
      <td>${!r.active ? chip('Disabled', 'bad') : r.must_change_password ? chip('Temporary password', 'warn') : chip('Active', 'ok')}</td><td class="hide-sm tiny muted">${r.last_login_at ? fdt(new Date(r.last_login_at).getTime()) : 'Never'}</td>
      <td class="right"><div class="row" style="justify-content:flex-end"><button class="btn sm" data-act="acctReset" data-id="${r.id}">Reset password</button>${r.kind === 'admin' ? '' : `<button class="btn sm ghost" data-act="acctActive" data-id="${r.id}" data-on="${r.active ? '0' : '1'}">${r.active ? 'Disable' : 'Enable'}</button>`}</div></td></tr>`).join('')}
  </tbody></table></div>`)}
  <div class="notice">${icon('info', 16)}<div>Temporary passwords are shown once. People are asked to choose their own at first sign-in. Disabling an account signs it out everywhere immediately.</div></div>`;
}
function acctModal() {
    const have = new Set((ui.accts || []).map(r => `${r.kind}|${r.ref_id}`));
    const staffOpts = S.staff.filter(s => !have.has(`staff|${s.id}`)).map(s => `<option value="staff|${s.id}">${esc(s.name)} · ${esc(S.roles.find(r => r.id === s.role)?.name ?? s.desig)}</option>`).join('');
    const parents = [...new Map(S.students.map(s => [s.parentId, s])).values()].filter(s => !have.has(`parent|${s.parentId}`));
    const parentOpts = parents.map(s => `<option value="parent|${s.parentId}">${esc(s.guardian.name)} · parent of ${esc(S.students.filter(x => x.parentId === s.parentId).map(x => x.name.split(' ')[0]).join(' & '))}</option>`).join('');
    const studentOpts = S.students.filter(s => !have.has(`student|${s.id}`)).map(s => `<option value="student|${s.id}">${esc(s.name)} · ${esc(s.sec)}</option>`).join('');
    openModal(`${modalHead('Create login', 'For a person already in the school records')}
  <form class="stack" data-form="acctCreate">
    <label class="field">Person<select class="input" name="who" required><optgroup label="Staff">${staffOpts}</optgroup><optgroup label="Parents">${parentOpts}</optgroup><optgroup label="Students">${studentOpts}</optgroup></select></label>
    <div class="form-grid"><label class="field">Mobile (for one-time codes)<input class="input" name="phone" inputmode="tel" placeholder="Optional"></label><label class="field">Email (receives the login)<input class="input" type="email" name="email" placeholder="Optional"></label></div>
    <label class="field">Login<input class="input" name="login" placeholder="Leave blank to generate one" pattern="[A-Za-z0-9._@-]{3,60}"></label>
    <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Create login</button></div>
  </form>`);
}
const credModal = (title, login, pw) => openModal(`${modalHead(title, 'Share these details privately. The password is shown only once.')}
  <dl class="kv"><dt>Login</dt><dd class="mono">${esc(login)}</dd><dt>Temporary password</dt><dd class="mono">${esc(pw)}</dd></dl>
  <div class="modal-foot"><button class="btn primary" data-act="close">Done</button></div>`);
function messages() {
    const ready = loadOnce('outbox', listOutbox);
    const d = ui.outbox;
    return `${pageHead('Messages', 'SMS, WhatsApp and email sent by the school: absent alerts, fee reminders, receipts, payslips and logins.', `<button class="btn" data-act="ui" data-k="outbox">${icon('refresh', 16)} Refresh</button>`)}
  ${d ? `<div class="row wrap">${Object.entries(d.providers).map(([k, v]) => chip(`${k}: ${v}`, v === 'simulated' ? 'warn' : 'ok')).join('')}</div>` : ''}
  ${!ready || !d ? card('', empty('Loading…', 'send')) : card(`${icon('send', 16)} Latest ${d.messages.length}`, d.messages.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Channel</th><th>To</th><th>Message</th><th>Status</th></tr></thead><tbody>
    ${d.messages.map(m => `<tr><td class="tiny mono">${fdt(new Date(m.created_at).getTime())}</td><td>${chip(m.channel)}</td><td class="small mono">${esc(m.recipient)}</td><td class="small">${esc(m.body.slice(0, 120))}${m.error ? `<div class="tiny bad-t">${esc(m.error)}</div>` : ''}</td><td>${chip(m.status, m.status === 'sent' ? 'ok' : m.status === 'failed' ? 'bad' : 'warn')}</td></tr>`).join('')}
  </tbody></table></div>` : empty('No messages yet', 'send'))}
  <div class="notice">${icon('info', 16)}<div>"simulated" means no provider is configured, so the message was recorded but not delivered. Add MSG91, WhatsApp Cloud API or SMTP credentials on the server to send for real.</div></div>`;
}
const portal = {
    id: 'admin', label: 'Admin', icon: 'shield',
    nav: [
        { id: 'overview', label: 'Overview', short: 'Overview', icon: 'grid', view: overview },
        { id: 'classes', label: 'Classes & sections', short: 'Classes', icon: 'cap', view: classes },
        { id: 'modules', label: 'Module switchboard', short: 'Modules', icon: 'layers', view: modules },
        { id: 'fences', label: 'Geo-fences & policy', short: 'Fences', icon: 'map', view: fences },
        { id: 'events', label: 'Event bus & audit', short: 'Events', icon: 'zap', view: events },
        { id: 'roles', label: 'Roles & access', icon: 'lock', view: roles, group: 'Configuration' },
        { id: 'payreopen', label: 'Payroll reopen', icon: 'lock', view: () => `${pageHead('Payroll reopen', 'Locked payrolls can be reopened only here. The old slips are kept as a revision and the journal is reversed.')}${reopenRequests()}`, group: 'Configuration' },
        { id: 'boards', label: 'Board packs', icon: 'award', view: boardPacksView, group: 'Configuration' },
        { id: 'workflows', label: 'Workflows', icon: 'activity', view: () => workflowCentre(), group: 'Configuration' },
        { id: 'compliance', label: 'Compliance', icon: 'shield', view: compliance, group: 'Configuration' },
        { id: 'academic', label: 'Academic set-up', icon: 'calendar', view: () => academicSetup(), group: 'Configuration' },
        { id: 'feestructure', label: 'Fee structure', icon: 'rupee', view: () => feeStructureView(), group: 'Configuration' },
        { id: 'faculty', label: 'Faculty', icon: 'users', view: faculty, group: 'People' },
        { id: 'idcards', label: 'ID cards', icon: 'file', view: idCards, group: 'People' },
        { id: 'import', label: 'Data import', icon: 'install', view: () => dataImport(), group: 'People' },
        { id: 'exports', label: 'Government exports', icon: 'download', view: govExports, group: 'Configuration' },
        { id: 'channels', label: 'Channels & templates', icon: 'send', view: () => channelsAdmin(), group: 'People' },
        { id: 'accounts', label: 'Users & logins', icon: 'users', view: accounts, group: 'People', serverOnly: true },
        { id: 'messages', label: 'Messages', icon: 'send', view: messages, group: 'People', serverOnly: true },
    ],
    actions: {
        ...admin2Actions, ...packActions, pyReopenOk: hrActions.pyReopenOk, pyReopenNo: hrActions.pyReopenNo, ...enrolActions, ...feeActions, ...approvalActions, ...comActions, ...acadActions,
        srvAuditReload: () => { ui.srvAudit = undefined; rerender(); },
        secMfa: (_d, el) => toastEvent(A.setSecurityPolicy({ mfa: el.checked })),
        boardSave: (fd) => { const r = A.setBoardRules({ scheme: fd.scheme, passPct: Number(fd.passPct), attendancePct: Number(fd.attendancePct), internal: Number(fd.internal) }); if (r.error)
            toast(esc(r.error), 'bad');
        else
            toastEvent(r.ev); },
        boardReset: () => { const r = A.setBoardRules({}); if (r.ev)
            toastEvent(r.ev); },
        newAcct: () => acctModal(),
        acctCreate: async (fd) => {
            const [kind, refId] = String(fd.who || '').split('|');
            if (!kind || !refId)
                return toast('Choose a person.', 'bad');
            try {
                const r = await createAccount({ kind, refId, login: fd.login || undefined, phone: fd.phone || undefined, email: fd.email || undefined });
                ui.accts = undefined;
                credModal('Login created', r.login, r.tempPassword);
                rerender();
            }
            catch (e) {
                toast(esc(errMsg(e)), 'bad');
            }
        },
        acctReset: async (d) => { if (!await ask('Reset this password?', 'A new temporary password is made and the person is signed out on every device.', { ok: 'Reset password', danger: true }))
            return; try {
            const r = await resetAccount(d.id || '');
            ui.accts = undefined;
            credModal('Password reset', r.login, r.tempPassword);
            rerender();
        }
        catch (e) {
            toast(esc(errMsg(e)), 'bad');
        } },
        acctActive: async (d) => { try {
            await setAccountActive(d.id || '', d.on === '1');
            ui.accts = undefined;
            rerender();
            toast(d.on === '1' ? 'Account enabled' : 'Account disabled and signed out');
        }
        catch (e) {
            toast(esc(errMsg(e)), 'bad');
        } },
        newClass: () => classModal(),
        classKind: (_d, el) => {
            const std = el.value === 'std';
            document.getElementById('stdFields')?.toggleAttribute('hidden', !std);
            document.getElementById('customFields')?.toggleAttribute('hidden', std);
            el.closest('.tabs')?.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.contains(el)));
        },
        stdPick: (_d, el) => { const fee = el.selectedOptions[0]?.dataset.fee; const f = el.form?.querySelector('input[name=tuition]'); if (fee && f)
            f.value = fee; },
        createClass: (fd) => {
            const std = fd.kind === 'std';
            if (!std && !fd.name?.trim())
                return toast('Enter a class name.', 'bad');
            const ev = A.addClass({ stdId: std ? fd.stdId : undefined, name: fd.name, wing: fd.wing, level: std ? undefined : levelAfter(fd.after), tuition: Number(fd.tuition) || 0, sections: Number(fd.sections) || 0, capacity: Number(fd.capacity) || 40 });
            if (!ev)
                return toast('A class with that name already exists.', 'bad');
            closeModal();
            toastEvent(ev);
        },
        restoreStd: () => { STANDARD_CLASSES.filter(c => !c.program && !S.classes.some(x => x.id === c.id)).forEach(c => A.addClass({ stdId: c.id, tuition: c.tuition, sections: 0, capacity: 40 })); toast('Standard classes added. Add sections to open them for admissions.'); },
        addSection: (d) => { const c = S.classes.find(x => x.id === d.id); const ev = A.addSection(d.id || '', c?.sections[0]?.capacity ?? 40); if (ev)
            toastEvent(ev); },
        editSection: (d) => sectionModal(d.id || ''),
        saveSection: (fd) => { closeModal(); toastEvent(A.updateSection(fd.id, { capacity: Number(fd.capacity), classTeacher: fd.classTeacher })); },
        removeSection: async (d) => { if (!await ask(`Remove section ${d.id}?`, 'Only an empty section can be removed.', { ok: 'Remove', danger: true }))
            return; const ev = A.removeSection(d.id || ''); closeModal(); if (ev)
            toastEvent(ev);
        else
            toast('Only an empty section can be removed.', 'bad'); },
        editClass: (d) => {
            const c = S.classes.find(x => x.id === d.id);
            if (!c)
                return;
            openModal(`${modalHead(`Edit ${c.name}`, `${c.wing} · ${c.sections.length} section(s)`)}<form class="stack" data-form="saveClass"><input type="hidden" name="id" value="${c.id}">
        <div class="form-grid"><label class="field">Class name<input class="input" name="name" value="${esc(c.name)}" ${c.custom ? '' : 'readonly'}></label><label class="field">Tuition per quarter (₹)<input class="input" type="number" name="tuition" min="0" step="500" value="${c.tuition}" required></label></div>
        ${c.custom ? '' : '<p class="tiny faint" style="margin:0">Standard class names are fixed so board exports and reports stay consistent.</p>'}
        <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Save</button></div></form>`);
        },
        saveClass: (fd) => { try {
            const ev = A.updateClass(fd.id, { name: fd.name, tuition: Number(fd.tuition) });
            closeModal();
            toastEvent(ev);
        }
        catch (e) {
            toast(esc(e instanceof Error ? e.message : String(e)), 'bad', 7000);
        } },
        removeClass: async (d) => { const c = S.classes.find(x => x.id === d.id); if (!c || !await ask(`Remove ${c.name}?`, c.sections.length ? `Its ${c.sections.length} empty section(s) are removed too.` : 'It has no sections.', { ok: 'Remove class', danger: true }))
            return; const ev = A.removeClass(c.id); if (ev)
            toastEvent(ev);
        else
            toast('Only a class with no students can be removed.', 'bad'); },
        mod: d => toastEvent(A.toggleModule(d.k)),
        modp: d => toastEvent(A.togglePortalModule(d.k, d.p)),
        perm: d => toastEvent(A.togglePerm(d.r, d.m, d.a)),
        mask: d => toastEvent(A.toggleMask(d.f, d.r)),
        fenceOn: d => toastEvent(A.toggleFence(d.id)),
        radius: (d, el) => { const o = document.getElementById('radOut'); if (o)
            o.textContent = el.value + ' m'; },
        saveFence: (fd) => {
            const one = (k) => String(fd[k] ?? '');
            const points = one('points').split('\n').map(l => l.split(',').map(x => Number(x.trim()))).filter(p => p.length === 2 && p.every(Number.isFinite));
            if (one('shape') === 'polygon' && points.length < 3)
                return toast('A polygon needs at least 3 corners.', 'bad');
            if (one('from') && one('to') && one('to') < one('from'))
                return toast('“Until” is before “Active from”.', 'bad');
            ui.fence = one('id');
            toastEvent(A.saveFence({ id: one('id'), name: one('name'), lat: Number(one('lat')), lng: Number(one('lng')), radius: Number(one('radius')), shape: one('shape') === 'polygon' ? 'polygon' : 'circle', points: one('shape') === 'polygon' ? points : undefined,
                from: one('from') || undefined, to: one('to') || undefined, roles: [].concat(fd.roles || []), staffIds: [].concat(fd.staffIds || []) }));
        },
        fenceShape: (_d, el) => { el.form?.querySelector('#polyPts')?.toggleAttribute('hidden', el.value !== 'polygon'); },
        useMyLoc: () => {
            if (!navigator.geolocation)
                return toast('Geolocation is not available in this browser.', 'bad');
            toast('Reading your location…', 'info', 2000);
            navigator.geolocation.getCurrentPosition(pos => {
                ui.myLoc = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy };
                const f = S.fences.find(x => x.id === (ui.fence || S.fences[0].id));
                if (!f)
                    return;
                toastEvent(A.saveFence({ ...f, lat: +ui.myLoc.lat.toFixed(6), lng: +ui.myLoc.lng.toFixed(6) }), `${f.name} centred on your location`);
            }, err => toast('Could not read location: ' + esc(err.message), 'bad'), { enableHighAccuracy: true, timeout: 12000 });
        },
        savePolicy: fd => {
            const patch = { start: fd.start, late: fd.late, halfDay: fd.halfDay, end: fd.end, cutoff: fd.cutoff, accuracy: Number(fd.accuracy), outside: fd.outside };
            ['selfie', 'deviceBinding', 'studentFence', 'allowDemoLocation'].forEach(k => { patch[k] = fd[k] === 'on'; });
            Object.assign(patch, { earliestOut: fd.earliestOut, grace: Number(fd.grace), latesPerHalfDay: Number(fd.latesPerHalfDay), consecutiveAbsent: Number(fd.consecutiveAbsent), offlineHours: Number(fd.offlineHours), keepCoordsDays: Number(fd.keepCoordsDays), keepSelfieDays: Number(fd.keepSelfieDays) });
            toastEvent(A.savePolicy(patch), 'Attendance policy saved');
        },
        newFence: () => openModal(`${modalHead('New geo-fence', 'Circle fence; radius 30–1,000 m')}<form class="stack" data-form="createFence">
      <label class="field">Name<input class="input" name="name" placeholder="e.g. Annexe block" required autofocus></label>
      <div class="form-grid"><label class="field">Latitude<input class="input" name="lat" type="number" step="0.000001" value="${S.fences[0].lat + 0.002}" required></label><label class="field">Longitude<input class="input" name="lng" type="number" step="0.000001" value="${S.fences[0].lng + 0.002}" required></label></div>
      <label class="field">Radius (m)<input class="input" name="radius" type="number" min="30" max="1000" value="100" required></label>
      <label class="field">Assigned to<input class="input" name="assigned" placeholder="Role, department or shift"></label>
      <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Create fence</button></div></form>`),
        createFence: fd => { closeModal(); toastEvent(A.saveFence({ name: fd.name, lat: Number(fd.lat), lng: Number(fd.lng), radius: Math.min(1000, Math.max(30, Number(fd.radius))), assigned: fd.assigned })); ui.fence = S.fences[S.fences.length - 1].id; },
        editWf: d => {
            const w = S.workflows.find(x => x.id === d.id);
            if (!w)
                return;
            openModal(`${modalHead(w.name, 'Approval chain')}<form class="stack" data-form="saveWf"><input type="hidden" name="id" value="${w.id}">
        <label class="field">Levels (in order, comma-separated)<input class="input" name="levels" value="${esc(w.levels.join(', '))}" required autofocus></label>
        <label class="field">Escalate after (hours)<input class="input" type="number" name="sla" min="1" max="240" value="${w.sla}"></label>
        <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Save chain</button></div></form>`);
        },
        saveWf: fd => { closeModal(); toastEvent(A.saveWorkflow(fd.id, fd.levels.split(',').map((s) => s.trim()).filter(Boolean), fd.sla)); },
        newRole: () => openModal(`${modalHead('Custom role', 'Start from an empty permission set')}<form class="stack" data-form="createRole">
      <label class="field">Role name<input class="input" name="name" required autofocus placeholder="e.g. Transport Coordinator"></label>
      <label class="field">Portal<select class="input" name="portal"><option>School</option><option>Teacher</option></select></label>
      <div class="modal-foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary">Create role</button></div></form>`),
        assignRole: (fd) => { const ev = A.assignRole(fd.staff, fd.role); if (ev)
            toastEvent(ev); },
        unassignRole: async (d) => { const st = S.staff.find(x => x.id === d.id); if (!st || !await ask(`Remove ${st.name} from this role?`, 'They lose access to the portal for this role. Any approvals waiting on them go to the role’s other holders.', { ok: 'Remove', danger: true }))
            return; const r = A.unassignRole(d.id || ''); if (r.error)
            return toast(esc(r.error), 'bad'); if (r.ev)
            toastEvent(r.ev); },
        deleteRole: async (d) => { if (!await ask('Delete this role?', 'It is removed from the catalogue.', { ok: 'Delete', danger: true }))
            return; const r = A.deleteRole(d.id || ''); if (r.error)
            return toast(esc(r.error), 'bad'); ui.role = undefined; if (r.ev)
            toastEvent(r.ev); },
        createRole: fd => { const r = A.createRole(String(fd.name || ''), String(fd.portal || 'School')); if (!r)
            return toast('A role with that name already exists.', 'bad'); ui.role = r.id; closeModal(); toastEvent(r.ev, `Role “${fd.name}” created`); },
        evType: (d, el) => { ui.evType = el.value; ui.evTab = 'events'; rerender(); },
        addFaculty: async (fd) => {
            const input = { name: fd.name, desig: fd.desig, dept: fd.dept, type: (fd.type === 'Non-teaching' ? 'Non-teaching' : 'Teaching'), phone: fd.phone, qual: fd.qual, gender: (fd.gender === 'M' ? 'M' : fd.gender === 'F' ? 'F' : undefined), basic: Number(fd.basic) || undefined, roleId: fd.roleId || undefined };
            if (!String(input.name || '').trim())
                return toast('Enter the faculty member\u2019s name.', 'bad');
            const LVL = { view: ['view'], edit: ['view', 'create', 'edit'], full: ['view', 'create', 'edit', 'approve', 'export'] };
            const access = {};
            Object.keys(fd).forEach(key => { if (key.startsWith('mod:')) {
                const lvl = String(fd[key] || '');
                if (LVL[lvl])
                    access[key.slice(4)] = LVL[lvl];
            } });
            const hasAccess = Object.keys(access).length > 0;
            const accessPortal = fd.accessPortal === 'School' ? 'School' : 'Teacher';
            if (server.on) {
                try {
                    const r = await createFaculty(input, fd.makeLogin === 'on', fd.email || undefined, hasAccess ? access : undefined, accessPortal);
                    const extra = r.login ? `<div class="list" style="margin-top:8px"><div class="item"><span class="item-ic ${r.tempPassword ? 'warn' : 'ok'}">${icon('lock', 16)}</span><div class="grow small">Login <code>${esc(r.login)}</code>${r.tempPassword ? ` \u00b7 temporary password <code>${esc(r.tempPassword)}</code><div class="tiny faint">Shown once. They choose a new password at first sign-in.</div>` : `<div class="tiny faint">They sign in with the one-time code sent to their mobile.</div>`}</div></div></div>` : '';
                    staffIdCard({ id: r.staffId, name: input.name, desig: input.desig, dept: input.dept, phone: input.phone, type: input.type }, extra);
                }
                catch (e) {
                    return toast(esc(errMsg(e)), 'bad');
                }
                return;
            }
            const r = hasAccess ? A.addFacultyWithAccess(input, access, accessPortal) : A.addStaff(input);
            if (r.error)
                return toast(r.error, 'bad');
            if (r.ev)
                toastEvent(r.ev);
            rerender();
            if (r.id)
                staffIdCard({ id: r.id, name: input.name, desig: input.desig, dept: input.dept, phone: input.phone, type: input.type, role: r.roleId });
        },
        evMod: (d, el) => { ui.evMod = el.value; rerender(); },
        ovMod: (d, el) => { ui.ovMod = el.value; rerender(); },
        idSec: (d, el) => { ui.idSec = el.value; rerender(); },
        filterRows: (d, el) => { const q = el.value.trim().toLowerCase(); document.querySelectorAll(`#${d.target} tr`).forEach(tr => { tr.style.display = !q || tr.dataset.q?.includes(q) ? '' : 'none'; }); },
        exportAudit: () => downloadCSV('audit-trail.csv', [['When', 'Who', 'Portal', 'Action', 'Detail', 'Device'], ...S.audit.map(a => [new Date(a.at).toISOString(), a.actor, a.portal, a.action, a.detail, a.device])]),
    },
};
export default portal;
