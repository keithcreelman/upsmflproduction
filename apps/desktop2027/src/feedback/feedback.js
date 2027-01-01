// "Report an issue" dialog, on every page (footer button; also reachable from the Messages list). Share or copy; never a network send.
import { h, $ } from '../lib/dom.js';
import { openDialog } from '../components/dialog/dialog.js';
import { LEAGUE as LOCAL_STANDINGS } from '../data/league_now.js';
import { whose, onWhose } from '../core/whose.js';
import { session } from '../components/kit/act.js';
import { toast } from '../components/toast/toast.js';
import { announce, releaseAnnouncement } from '../core/announcer.js';
import { captureContext, buildReport, doingPrefill, addToQueue, updateLast, loadDraft, saveDraft, clearDraft } from './report.js';

let attached = null;
export function openReport({ getContext, areas, opener }) {
  const ctx = getContext();
  const draft = loadDraft();
  const doingText = draft.doing != null ? draft.doing : doingPrefill();
  const note = h('textarea', { class: 'ufield-input', id: 'rep-note', rows: '4', maxlength: '2000', 'data-no-record': '' });
  note.value = draft.note;
  const doing = h('textarea', { class: 'ufield-input', id: 'rep-doing', rows: '4', maxlength: '2000', 'data-no-record': '' });
  doing.value = doingText;
  const area = h('select', { class: 'ufield-input', id: 'rep-area' }, areas.map((a) => h('option', { value: a }, a)));
  area.value = areas.includes(ctx.area) ? ctx.area : areas[0];
  const file = h('input', { type: 'file', class: 'ufield-input', id: 'rep-file', accept: 'image/*,.txt,.json' });
  const filenote = h('small', { class: 'muted', id: 'rep-filenote' }, 'Optional. A screenshot helps. It stays on this device until you share it.');
  file.addEventListener('change', () => { attached = file.files && file.files[0] ? file.files[0] : null; filenote.textContent = attached ? `Attached: ${attached.name}` : 'Optional.'; });
  const persist = () => saveDraft({ note: note.value, doing: doing.value });
  note.addEventListener('input', persist); doing.addEventListener('input', persist);
  const ctxList = h('dl', { class: 'ukv', 'aria-label': 'What this report will include' },
    [['Screen', `${ctx.area}`], [LOCAL_STANDINGS ? 'Version' : 'Build', ctx.build], ...(LOCAL_STANDINGS ? [] : [['Data tier', ctx.tier]]), ['Viewing as', ctx.viewingAs], ['Theme', ctx.theme], ['Viewport', ctx.viewport]].map(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
  const body = h('div', { class: 'ustack' },
    h('p', { class: 'muted', id: 'rep-intro' }, (LOCAL_STANDINGS ? 'Nothing is sent for you.' : 'This test site sends nothing.') + ' Reports are private: nothing is posted to Discord. You share or copy the report yourself. ' + (whose() === '' ? 'You aren’t signed in, so your draft and saved reports last only until you close this page or sign in.' : 'Your draft is kept on this device until you send it.')),
    h('label', { class: 'ufield', for: 'rep-note' }, 'What happened?', note),
    h('label', { class: 'ufield', for: 'rep-doing' }, 'What you were doing (filled in from your last five actions; edit freely)', doing),
    h('label', { class: 'ufield', for: 'rep-area' }, 'Area', area),
    h('label', { class: 'ufield', for: 'rep-file' }, 'Attach a file', file), filenote, ctxList);
  const finish = async (mode) => {
    const c = { ...ctx, area: area.value };
    const { text, record } = buildReport(c, { note: note.value, doing: doing.value, attachment: attached });
    addToQueue(record);
    let status = 'saved';
    if (mode === 'share' && navigator.share) {
      try {
        const data = { title: 'UPS Desktop 2.0 test report', text };
        if (attached && navigator.canShare && navigator.canShare({ files: [attached] })) data.files = [attached];
        await navigator.share(data); status = 'shared';
      } catch (e) { status = e && e.name === 'AbortError' ? 'saved' : 'saved'; }
    } else if (mode === 'copy' || (mode === 'share' && !navigator.share)) {
      try { await navigator.clipboard.writeText(text); status = 'copied'; } catch { status = 'saved'; }
    }
    updateLast(status); clearDraft(); attached = null;
    const msg = { shared: 'Report shared. A copy is in My reports.', copied: 'Report copied to the clipboard. A copy is in My reports.', saved: whose() === '' ? 'Report saved in My reports until you close this page or sign in. Nothing was sent.' : 'Report saved in My reports on this device. Nothing was sent.' }[status];
    releaseAnnouncement('report-outcome'); announce('report-outcome', msg);
    toast({ title: status === 'saved' ? 'Report saved' : status === 'copied' ? 'Report copied' : 'Report shared', body: msg, kind: 'ok' });
  };
  const dlg = openDialog({ title: 'Report an issue', body, returnFocus: opener, initial: '#rep-note',
    actions: [
      { label: navigator.share ? 'Share report' : 'Copy report', variant: 'pri', onClick: () => finish('share'), reason: 'sent' },
      ...(navigator.share ? [{ label: 'Copy to clipboard', onClick: () => finish('copy'), reason: 'copied' }] : []),
      { label: 'Save for later', onClick: () => finish('save'), reason: 'saved' },
      { label: 'Close (keep my draft)', onClick: () => {}, reason: 'close' },
    ] });
  // the owner who was writing signed out: their words are in their own draft, not on the screen
  const was = whose(), off = onWhose(() => { if (session().state === 'checking') return; off(); if (was && whose() !== was && dlg.layer.isConnected) { attached = null; dlg.close('signed_out'); } });
  return dlg;
}
