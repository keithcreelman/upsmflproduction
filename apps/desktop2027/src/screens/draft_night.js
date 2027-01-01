// Draft Night: the rookie draft as a show. #/draft-night starts it, #/draft-night/watch is the full screen, the rest is the commissioner's.
import { defineScreen } from '../core/tier.js';
import { sectionFrom } from '../components/kit/kit.js';
import { onCommissioner } from '../components/commissioner/access.js';
import { StartPage, TvPage, RecapsPage, ControlsPage, RehearsalPage, LinkPage, OrderPage } from '../components/draft_night/pages.js';

const PAGES = { Start: StartPage, Watch: TvPage, Recaps: RecapsPage, 'Round 6 order': OrderPage, Controls: ControlsPage, Rehearsal: RehearsalPage, 'Viewer link': LinkPage };
let shown = null, asked = null;
const draw = () => (shown = PAGES[sectionFrom(Object.keys(PAGES))]({ franchise: asked, redraw }));
/** Draws the open page again and puts the keyboard back where it was. */
function redraw() {
  const was = shown, at = was?.contains(document.activeElement) ? document.activeElement.dataset.fk : null;
  if (!was?.isConnected) return;
  const next = draw(); if (next === was) return;
  was.replaceWith(next); if (at) next.querySelector(`[data-fk="${CSS.escape(at)}"]`)?.focus({ preventScroll: true });
}
onCommissioner(redraw);   // the commissioner's pages open and close with the sign-in
export const draftNightScreen = defineScreen({ id: 'draft-night', title: 'Draft Night', destination: 'Rookie Draft', tier: 'simulated', render: ({ franchise }) => { asked = franchise; return draw(); } });
