import { S, can, currentUser, currentRole } from './store.js';
import { toast, esc, chip, card, icon } from './ui.js';
const VERB = { view: 'view', create: 'create entries in', edit: 'edit', approve: 'approve in', export: 'export from' };
const moduleLabel = (m) => S.modules[m]?.label ?? m;
/** Wraps a portal's actions so those listed in `rules` run only for roles holding that permission. */
export function guarded(actions, rules) {
    return Object.fromEntries(Object.entries(actions).map(([name, fn]) => {
        const rule = rules[name];
        if (!rule)
            return [name, fn];
        return [name, (d, el, e) => {
                const [mod, act] = rule;
                if (can(mod, act))
                    return fn(d, el, e);
                toast(`<strong>Not allowed for ${esc(currentUser().role)}</strong><div class="tiny muted">This role can't ${VERB[act]} ${esc(moduleLabel(mod))}. A school admin can grant <code>${esc(mod)} → ${act}</code> in Roles &amp; access.</div>`, 'bad', 6000);
                return undefined;
            }];
    }));
}
/** Compact summary of what the signed-in role may do, for testing each role. */
export function accessCard() {
    const role = S.roles.find(r => r.id === currentRole());
    if (!role)
        return '';
    const rows = Object.entries(role.perms).filter(([, a]) => a.length);
    return card(`${icon('lock', 16)} Your access · ${esc(role.name)}`, rows.length
        ? `<div class="list">${rows.map(([m, acts]) => `<div class="item access-row"><span class="small" style="font-weight:700">${esc(moduleLabel(m))}</span><span class="row wrap" style="gap:4px">${acts.map(a => chip(a)).join('')}</span></div>`).join('')}</div><p class="tiny faint" style="margin:12px 0 0">Set in Admin → Roles &amp; access. Menus and actions outside these permissions are hidden or refused.</p>`
        : '<p class="small muted" style="margin:0">This role has no permissions yet.</p>');
}
