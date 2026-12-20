// Controls: Button, Segmented (radio group), Checkbox. Real elements with real states; disabled controls stay readable (dashed border).
// Button({ label, variant?: 'pri'|'sm'|null, onClick, disabled?, busy?, type?, describedBy? })
// Segmented({ name, label, options:[{id,label}], value, onChange })      keyboard: arrows move and select, Tab leaves the group
// Checkbox({ label, checked, disabled?, onChange, note? })
import { h, uid } from '../../lib/dom.js';

export function Button({ label, variant, onClick, disabled, busy, type = 'button', describedBy, id }) {
  return h('button', { id, type, class: `ubtn${variant ? ' ' + variant : ''}`, disabled: disabled ? true : null, 'aria-busy': busy ? 'true' : null, 'aria-describedby': describedBy || null, on: onClick ? { click: onClick } : {} }, label);
}
export function Segmented({ name, label, options, value, onChange }) {
  const gid = uid('seg');
  const group = h('div', { class: 'useg', role: 'radiogroup', 'aria-label': label, id: gid });
  const buttons = options.map((o) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(o.id === value), tabindex: o.id === value ? '0' : '-1', dataset: { value: o.id }, 'data-fk': `${name}:${o.id}` }, o.label));
  const select = (i, focus) => {
    buttons.forEach((b, j) => { b.setAttribute('aria-checked', String(i === j)); b.tabIndex = i === j ? 0 : -1; });
    if (focus) buttons[i].focus();
    onChange && onChange(options[i].id);
  };
  buttons.forEach((b, i) => {
    b.addEventListener('click', () => select(i, false));
    b.addEventListener('keydown', (e) => {
      const k = e.key; let j = null;
      if (k === 'ArrowRight' || k === 'ArrowDown') j = (i + 1) % buttons.length;
      else if (k === 'ArrowLeft' || k === 'ArrowUp') j = (i - 1 + buttons.length) % buttons.length;
      else if (k === 'Home') j = 0; else if (k === 'End') j = buttons.length - 1;
      if (j != null) { e.preventDefault(); select(j, true); }
    });
  });
  group.append(...buttons);
  group.dataset.name = name;
  return group;
}
export function Checkbox({ label, checked, disabled, onChange, note }) {
  const input = h('input', { type: 'checkbox', 'data-fk': `chk:${String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, checked: checked ? true : null, disabled: disabled ? true : null, on: { change: (e) => onChange && onChange(e.target.checked) } });
  input.checked = !!checked;
  return h('label', { class: 'uchk' }, input, h('span', { class: 'box', 'aria-hidden': 'true' }), h('span', null, label, note ? h('span', { class: 'muted' }, ' ', note) : null));
}
