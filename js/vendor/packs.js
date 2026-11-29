import { P, setPlatformPacks } from '../platform.js';
import { catalog, setCatalog, validatePack, packKey, vnum } from '../packs.js';
import { BOARDS, boardById } from '../boards.js';
import { ui, icon, esc, chip, card, pageHead, empty, toast, rerender, openModal, closeModal, modalHead, fdateY } from '../ui.js';
import { server, api, errMsg } from '../api.js';
let loaded = false;
function ensure() {
    if (!server.on || loaded)
        return;
    loaded = true;
    api('/api/platform/packs').then(r => { setCatalog(r.packs); rerender(); }).catch(e => { loaded = false; toast(esc(errMsg(e)), 'bad'); });
}
const reload = async () => { if (server.on) {
    const r = await api('/api/platform/packs');
    setCatalog(r.packs);
} };
const bump = (v) => { const [y, n] = v.split('.').map(Number); const cy = new Date().getFullYear(); return y < cy ? `${cy}.1` : `${y}.${(n || 0) + 1}`; };
export function packsConsole() {
    ensure();
    const q = String(ui.vpQ || '').toLowerCase();
    const rows = BOARDS.filter(b => !q || `${b.short} ${b.name} ${b.states.join(' ')}`.toLowerCase().includes(q)).map(b => {
        const vs = catalog().filter(p => p.board === b.id).sort((x, y) => vnum(y.version) - vnum(x.version));
        const rel = vs.find(p => p.status === 'released');
        const draft = vs.find(p => p.status === 'draft');
        const schools = P.tenants.filter(t => boardById(t.board).id === b.id).length;
        return { b, rel, draft, schools, count: vs.length };
    });
    const drafts = catalog().filter(p => p.status === 'draft');
    return `${pageHead('Board packs', 'Versioned board rules. Each pack has a named owner who tracks the board’s circulars; a release reaches schools without an app update and comes with a plain-language note.')}
  ${drafts.length ? card(`${icon('pen', 16)} Drafts waiting for release`, `<div class="list">${drafts.map(p => {
        const probs = validatePack(p);
        return `<div class="item"><span class="item-ic ${probs.length ? 'bad' : 'warn'}">${icon('award', 16)}</span><div class="grow"><div class="t">${esc(boardById(p.board).short)} ${esc(p.version)}</div><div class="s">${esc(p.notes)}</div>${probs.length ? `<div class="tiny" style="color:var(--bad)">${esc(probs.join(' '))}</div>` : ''}</div>
    <div class="row"><button class="btn sm" data-act="vpEdit" data-k="${esc(packKey(p))}">${icon('pen', 14)}</button><button class="btn sm primary" data-act="vpRelease" data-k="${esc(packKey(p))}" ${probs.length ? 'disabled' : ''}>Release</button></div></div>`;
    }).join('')}</div>`) : ''}
  ${card(`${icon('layers', 16)} Boards (${BOARDS.length})`, `<div class="search" style="margin-bottom:12px">${icon('search', 18)}<input class="input" placeholder="Search boards" value="${esc(String(ui.vpQ || ''))}" data-change="vpFilter" aria-label="Search boards"></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Board</th><th>Released</th><th class="hide-sm">Owner</th><th class="num">Schools</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr><td><b>${esc(r.b.short)}</b><div class="tiny faint">${esc(r.b.name)}</div></td><td>${r.rel ? `${chip(r.rel.version, 'ok')} <span class="tiny faint">${r.rel.released ? fdateY(new Date(r.rel.released).toISOString().slice(0, 10)) : ''}</span>` : chip('None', 'bad')}${r.draft ? ' ' + chip(`Draft ${r.draft.version}`, 'warn') : ''}</td>
      <td class="small hide-sm">${esc(r.rel?.owner ?? '—')}</td><td class="num">${r.schools}</td><td class="right"><button class="btn sm" data-act="vpNew" data-id="${r.b.id}">${icon('plus', 14)} New version</button></td></tr>`).join('') || `<tr><td colspan="5">${empty('No board matches', 'search')}</td></tr>`}
    </tbody></table></div>`)}`;
}
function editor(p) {
    const body = { ...p };
    delete body.board;
    delete body.version;
    delete body.owner;
    delete body.notes;
    delete body.status;
    delete body.released;
    delete body.releasedBy;
    openModal(`${modalHead(`${esc(boardById(p.board).short)} pack ${esc(p.version)}`, 'Saved as a draft; release it from the list once it checks out')}
    <form class="stack" data-form="vpSave"><input type="hidden" name="board" value="${esc(p.board)}">
      <div class="form-grid"><label class="field">Version<input class="input" name="version" value="${esc(p.version)}" pattern="\\d{4}\\.\\d+" required></label>
      <label class="field">Owner (tracks circulars)<input class="input" name="owner" value="${esc(p.owner)}" required></label>
      <label class="field full">Plain-language note for schools<textarea class="input" name="notes" rows="3" required placeholder="What changed and from when, in a sentence or two">${esc(p.notes)}</textarea></label>
      <label class="field full">Rules (JSON)<textarea class="input mono" name="rules" rows="16" spellcheck="false" style="font-size:12px">${esc(JSON.stringify(body, null, 2))}</textarea>
      <span class="tiny faint">Grading scheme, stages (exams and weights, internal components, pass and best-of rules, subject groups, co-scholastic scale, identifiers), export formats and the compliance calendar.</span></label></div>
      <div class="modal-foot"><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn primary">Check and save draft</button></div></form>`, 'wide');
}
export const packConsoleActions = {
    vpFilter: (_d, el) => { ui.vpQ = el.value; rerender(); },
    vpNew: (d) => {
        const vs = catalog().filter(p => p.board === d.id).sort((x, y) => vnum(y.version) - vnum(x.version));
        const base = vs.find(p => p.status === 'draft') ?? vs[0];
        if (!base)
            return toast('No pack to start from.', 'bad');
        editor(base.status === 'draft' ? base : { ...structuredClone(base), version: bump(base.version), status: 'draft', notes: '' });
    },
    vpEdit: (d) => { const p = catalog().find(x => packKey(x) === d.k); if (p)
        editor(p); },
    vpSave: async (fd) => {
        let rules;
        try {
            rules = JSON.parse(fd.rules);
        }
        catch (e) {
            return toast(`The rules are not valid JSON: ${esc(e.message)}`, 'bad');
        }
        const p = { ...rules, board: fd.board, version: fd.version.trim(), owner: fd.owner.trim(), notes: fd.notes.trim(), status: 'draft' };
        const probs = validatePack(p);
        if (probs.length)
            return toast(esc(probs.slice(0, 3).join(' ')), 'bad');
        const released = catalog().filter(x => x.board === p.board && x.status !== 'draft');
        if (released.some(x => vnum(x.version) >= vnum(p.version)))
            return toast('Use a version newer than the released one.', 'bad');
        if (server.on) {
            try {
                await api('/api/platform/packs', { pack: p });
                await reload();
            }
            catch (e) {
                return toast(esc(errMsg(e)), 'bad');
            }
        }
        else
            setPlatformPacks([...catalog().filter(x => packKey(x) !== packKey(p)), p], `Draft ${p.board} ${p.version}`);
        closeModal();
        toast(`${esc(boardById(p.board).short)} ${esc(p.version)} saved as a draft`);
        rerender();
    },
    vpRelease: async (d) => {
        const p = catalog().find(x => packKey(x) === d.k);
        if (!p)
            return;
        if (!confirm(`Release ${boardById(p.board).short} ${p.version}? Schools on an older version are told and can adopt it.`))
            return;
        if (server.on) {
            try {
                const r = await api(`/api/platform/packs/${encodeURIComponent(p.board)}/${encodeURIComponent(p.version)}/release`, {});
                await reload();
                toast(`${esc(boardById(p.board).short)} ${esc(p.version)} released · ${r.schoolsTold} school(s) told`);
            }
            catch (e) {
                return toast(esc(errMsg(e)), 'bad');
            }
        }
        else {
            setPlatformPacks(catalog().map(x => packKey(x) === packKey(p) ? { ...x, status: 'released', released: Date.now(), releasedBy: 'Platform Admin' } : x), `Released ${p.board} ${p.version}`);
            toast(`${esc(boardById(p.board).short)} ${esc(p.version)} released · schools see it when they next open`);
        }
        rerender();
    },
};
