// Small helpers shared by the screens.
import { h } from '../lib/dom.js';
export const PageTitle = (title, sub, right) => h('div', { class: 'pg-title' }, h('h1', { id: 'ups-h1', tabindex: '-1' }, title), sub ? h('span', { class: 'sub' }, sub) : null, right || null);
export const Page = (...children) => h('div', { class: 'pg' }, ...children);
export const Note = (text) => h('p', { class: 'muted reading' }, text);
