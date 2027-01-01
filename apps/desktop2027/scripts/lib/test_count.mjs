// Counting a test run, so a report can never leave something out: passed, failed, skipped, and known failures by name. A known failure is a test marked { todo } because the case is right and the
// site (or an article already published) isn't. Node counts it apart from "pass" and "fail" and lets the run succeed, so it is named here every time.
const num = (out, k) => Number((new RegExp(`^# ${k} (\\d+)`, 'm').exec(out) || [0, 0])[1]);
/** [{name, why}] for every test marked as a known failure. now: 'fails', or 'passes' when it is fixed and the mark should come off. */
export function knownFailures(out) {
  return [...out.matchAll(/^\s*(not ok|ok) \d+ - (.*?) # TODO ?(.*)$/gm)].map(([, state, name, why]) => ({ name: name.replace(/\\#/g, '#').trim(), why: why.trim(), now: state === 'ok' ? 'passes' : 'fails' }));
}
/** One part of a run. A part that stopped without counting is a failure, and so is one whose known failures can't all be named. */
export function countOf(label, status, out) {
  const known = knownFailures(out), todo = num(out, 'todo'), lost = todo !== known.length;
  return { label, pass: num(out, 'pass'), fail: num(out, 'fail') || (status === 0 && !lost ? 0 : 1), skipped: num(out, 'skipped'), known: known.map((k) => ({ suite: label, ...k })), status, lost };
}
/** Said with every total, so a builder's own run is never read as more than it is. */
export const WHAT_THIS_IS = 'Builder testing: automated tests and browser emulation on one computer. Not independent validation, and no real phone or signed-in MFL session was used.';
export const addUp = (rows) => rows.reduce((a, r) => ({ pass: a.pass + r.pass, fail: a.fail + r.fail, skipped: a.skipped + r.skipped, known: [...a.known, ...(r.known ?? [])] }), { pass: 0, fail: 0, skipped: 0, known: [] });
const many = (n) => `${n} known failure${n === 1 ? '' : 's'}`;
/** "2800 pass, 0 fail, 0 skipped, 1 known failure", for every place a result is written down. */
export const totalText = (t) => `${t.pass} pass, ${t.fail} fail, ${t.skipped} skipped, ${many(t.known.length)}`;
/** The total, then every known failure by name with its reason. */
export const totalLines = (t) => [`TOTAL ${totalText(t)}`, ...t.known.map((k) => `  known failure${k.now === 'passes' ? ' (passes now: take the mark off)' : ''}: ${k.suite}: ${k.name}${k.why ? `. ${k.why}` : ''}`)];
