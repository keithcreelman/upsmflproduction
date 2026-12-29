// One shared news answer for every UPS app (Keith 2026-12-29: develop and test ESPN's public RSS plus permitted Bluesky posts for Desktop and
// Mobile). GET /api/nfl-stories. It sits BESIDE /api/nfl-news and /api/nfl-reported, which it doesn't touch. NOT RELEASED: draft only.
//
// Sources, and what their terms ask of us (docs/NFL_STORIES.md):
//   ESPN's public NFL RSS feed: the headline exactly as sent, the feed's own link, credit to ESPN, no ads inside it, read no more often than the
//     feed's own <ttl> (30 minutes). ESPN's undocumented JSON is never read here. The feed's time is when ESPN last LISTED the story, not when it
//     was written, so ESPN stories say time_basis "listed".
//   Bluesky's public API: the post's whole text as written, its author, its own time and a link to it. Nothing is stored past 10 minutes, so a
//     deleted post drops out at the next read. Posts or accounts Bluesky marks hidden, taken down or signed-in-only are left out.
//
// Neither source carries player ids, so a player is matched by name, and only when nothing contradicts it. Uncertain = no match, never a guess.
// No D1, no cookie, nothing kept beyond the edge cache.
import { BLUESKY } from "./nfl_reported.js";
const s = (v) => (v == null ? "" : String(v)).trim();
const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const set = (t) => new Set(t.split("|"));
const UA = { headers: { "User-Agent": "upsmflproduction-worker", Accept: "application/json, application/rss+xml, text/xml" } };
export const CONTRACT = "ups.nfl_stories.v1";
export const ESPN_RSS = "https://www.espn.com/espn/rss/nfl/news";
const BSKY_TTL = 600, ESPN_TTL = 1800, PLAYERS_TTL = 21600;
// Today's nine accounts, plus one more reporter for most teams, each checked by hand on 2026-12-29: the profile names the newsroom or team, the
// account is public with no warning label, and it posted football that week. No mirrors, bots, aggregators or fan pages. docs/NFL_STORIES.md says who
// was left out, and which teams still have nobody.
export const REPORTERS = BLUESKY.concat([
  ["darrenurban", "Darren Urban"], ["kylegoon", "Kyle Goon"], ["kfitz134", "Katherine Fitzgerald"], ["daringantt", "Darin Gantt"], ["philthompsontrib", "Phil Thompson"],
  ["spencito", "Spencer German"], ["masedenver", "Andrew Mason"], ["davebirkett", "Dave Birkett"], ["byjbh", "Jason B. Hirschhorn"], ["jakearthurnfl", "Jake Arthur"],
  ["demetrius", "Demetrius Harvey"], ["nateatkins", "Nate Atkins"], ["alainpoupart", "Alain Poupart"], ["emleiker", "Emily Leiker"], ["andrewcallahan", "Andrew Callahan"],
  ["nickunderhill", "Nick Underhill"], ["edvalentine", "Ed Valentine"], ["jimmykempski", "Jimmy Kempski"], ["cartercritiques", "Christopher Carter"], ["johnpboyle", "John Boyle"],
  ["mattmaiocco", "Matt Maiocco"], ["tashanreed", "Tashan Reed"]].map(([h, n]) => [h + ".bsky.social", n]));
// a team reporter posts a lot of game chat: a post of theirs that names no player is kept only when it reads as injury, availability, move or role news
const TEAM_BEAT = new Set(REPORTERS.slice(BLUESKY.length).map((x) => x[0]));
// Two busy newsrooms post more than 100 times in a week, so one read of 100 posts reaches back only a day or two: read their older pages as well.
const PAGES = { "profootballtalk.bsky.social": 4, "rotoworld-fb.bsky.social": 3 }, WEEK = 7 * 864e5;

// ── teams ──
const FROM_MFL = { GBP: "GB", KCC: "KC", NEP: "NE", NOS: "NO", SFO: "SF", TBB: "TB", LVR: "LV", JAC: "JAX" };
const NICK = { __proto__: null, cardinals: "ARI", cards: "ARI", falcons: "ATL", ravens: "BAL", bills: "BUF", panthers: "CAR", bears: "CHI", bengals: "CIN", browns: "CLE", cowboys: "DAL",
  broncos: "DEN", lions: "DET", packers: "GB", texans: "HOU", colts: "IND", jaguars: "JAX", jags: "JAX", chiefs: "KC", chargers: "LAC", rams: "LAR", raiders: "LV", dolphins: "MIA",
  vikings: "MIN", patriots: "NE", pats: "NE", saints: "NO", giants: "NYG", jets: "NYJ", eagles: "PHI", steelers: "PIT", seahawks: "SEA", "49ers": "SF", niners: "SF",
  buccaneers: "TB", bucs: "TB", titans: "TEN", commanders: "WAS" };
const teamCode = (t) => FROM_MFL[s(t).toUpperCase()] || s(t).toUpperCase();

// ── positions: the word used -> the MFL positions it can honestly mean (outlets and MFL differ inside the front seven and the secondary).
// An offensive lineman is never an MFL player, so those words contradict every match. ──
const FRONT = ["DE", "DT"], EDGE = ["DE", "LB"], BACK = ["CB", "S"], NONE = [];
const POS1 = { __proto__: null, qb: ["QB"], quarterback: ["QB"], rb: ["RB"], fb: ["RB"], fullback: ["RB"], wr: ["WR"], receiver: ["WR"], wideout: ["WR"], te: ["TE"], pk: ["PK"], kicker: ["PK"], punter: ["PN"],
  de: ["DE", "DT", "LB"], dt: FRONT, nt: FRONT, dl: FRONT, edge: EDGE, olb: EDGE, lb: EDGE, ilb: EDGE, mlb: EDGE, linebacker: EDGE, cb: BACK, cornerback: BACK, corner: BACK, db: BACK, safety: BACK, fs: BACK, ss: BACK,
  ol: NONE, ot: NONE, og: NONE, lt: NONE, rt: NONE, lg: NONE, rg: NONE, guard: NONE, center: NONE, ls: NONE };
const POS2 = { __proto__: null, "wide receiver": ["WR"], "running back": ["RB"], "tight end": ["TE"], "defensive end": ["DE", "DT", "LB"], "defensive tackle": FRONT, "nose tackle": FRONT, "defensive lineman": FRONT, "pass rusher": EDGE,
  "edge rusher": EDGE, "outside linebacker": EDGE, "inside linebacker": EDGE, "defensive back": BACK, "offensive lineman": NONE, "offensive tackle": NONE, "left tackle": NONE, "right tackle": NONE,
  "left guard": NONE, "right guard": NONE, "long snapper": NONE };
const POSCAP = { __proto__: null, K: ["PK"], P: ["PN"], S: BACK, C: NONE, G: NONE, T: NONE };   // one capital letter only
const FILL = set("the|rookie|veteran|star|starting|starter|backup|injured|longtime|third|second|first|year|all|pro|bowl|old|current|new|fellow|pass|catching");
const STAFF = set("coach|coordinator|oc|dc|gm|owner|manager|president|reporter|analyst|agent|scout|host|insider");
// words that put a name in another time or another level: retired players, college players
const ELSEWHERE = /\b(ring of honor|halls?( of fame)?|hof|legends?|alum(ni|nus)?|retired|ex players?|former (player|star)|iconic|declares?( for)?|draft prospect|transfer portal|commits? to|recruit|combine invite|projected (1st|first|2nd|second) round)\b/;
const MFLPOS = set("QB|RB|WR|TE|PK|PN|DE|DT|LB|CB|S|XX");   // XX: MFL hasn't set a position yet (a rookie outside the draft); still a player

// ── text -> tokens. brk: a pause in the sentence comes before this word. sent: which sentence it is in. ──
const plain = (w) => w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const SUFFIX = set("jr|sr|ii|iii|iv|v");
export function tokens(text, { slug = false } = {}) {
  const src = String(text == null ? "" : text), out = [], re = /[\p{L}\p{N}][\p{L}\p{N}\p{M}'’.]*/gu;
  let m, end = 0, sent = 0, par = false;
  while ((m = re.exec(src))) {
    const gap = src.slice(end, m.index), raw0 = m[0], prev = out[out.length - 1];
    let brk = false;
    if (/[()]/.test(gap)) par = gap.lastIndexOf("(") > gap.lastIndexOf(")");
    if (prev && !slug) {
      const stop = prev.dot && !prev.abbr;
      if (stop || /[!?\n•]/.test(gap)) { sent += 1; brk = true; }
      else if (/[,;:|()"“”…—–*]|\s[-/]\s/.test(gap)) brk = true;
    }
    const possessive = /['’]s?\.*$/i.test(raw0), core = raw0.replace(/\.+$/, "").replace(/['’](s)?$/i, "");
    const w = plain(core).replace(/['’.]/g, "");
    end = m.index + raw0.length;
    if (!w) continue;
    out.push({ w, raw: core, cap: slug || /^[\p{Lu}\p{N}]/u.test(core), brk, sent, par, possessive, dot: /\.$/.test(raw0), abbr: /\..*\.$/.test(raw0) || /^(st|jr|sr|vs|no|dr|mr)$/.test(w) || /^\p{Lu}\.$/u.test(raw0), start: m.index, end });
  }
  return out;
}
const words = (t) => tokens(t).map((x) => x.w);

// ── MFL's player list -> the players a story can name ──
export function playersFrom(j) {
  const out = [];
  arr(j && j.players && j.players.player).forEach((p) => {
    const pos = s(p && p.position).toUpperCase(), parts = s(p && p.name).split(","); if (!MFLPOS.has(pos) || parts.length < 2) return;
    const last = words(parts[0]).filter((w) => !SUFFIX.has(w)), first = words(parts.slice(1).join(" ")).filter((w) => !SUFFIX.has(w));
    if (!last.length || !first.length) return;
    out.push([s(p.id), (s(parts.slice(1).join(" ")) + " " + s(parts[0])).trim(), pos, teamCode(p.team), first.concat(last).join(" "), last.join(" ")]);
  });
  return out;
}
export function indexFrom(rows) {
  const full = new Map(), last = new Map(); let longest = 2;
  const add = (m, k, p) => { const a = m.get(k); if (a) a.push(p); else m.set(k, [p]); };
  arr(rows).forEach(([mfl, name, pos, team, key, lastKey]) => {
    const p = { mfl, name, pos, team, last: lastKey };
    add(full, key, p); longest = Math.max(longest, key.split(" ").length);
    if (team && team !== "FA") add(last, team + "|" + lastKey, p);
  });
  return { full, last, longest };
}

// what stands right before a name: "Vikings WR ", "former Titans RB ", "coach "
function before(tk, i, slug) {
  const c = { teams: [], pos: [], former: false, staff: false }; let sawPos = false;
  for (let j = i - 1, n = 0; j >= 0 && n < 7; j--, n++) {
    if (tk[j + 1].brk) break;
    const x = tk[j], two = j > 0 && !x.brk ? POS2[tk[j - 1].w + " " + x.w] : null;
    if (two) { c.pos.push(two); sawPos = true; j--; continue; }
    const one = POS1[x.w.replace(/s$/, "")] || POS1[x.w] || (x.raw.length === 1 && !slug ? POSCAP[x.raw] : null);
    if (one) { c.pos.push(one); sawPos = true; continue; }
    // a web address has no punctuation: "lions-beat-giants-jahmyr-gibbs" doesn't make Gibbs a Giant, so a team counts there only with a position
    if (NICK[x.w]) { if (!slug || sawPos) c.teams.push(NICK[x.w]); continue; }
    if (x.w === "former" || x.w === "ex") { c.former = true; continue; }
    if (STAFF.has(x.w)) { c.staff = true; break; }
    if (!FILL.has(x.w) && !/^\d+$/.test(x.w)) break;
  }
  return c;
}
const fits = (p, c) => p.pos === "XX" || !c.pos.length || c.pos.some((set1) => set1.includes(p.pos));

// the one player a full name means here, or null
function resolve(cands, c, text) {
  if (c.staff) return null;
  const team = c.teams.length && !c.former ? c.teams : null, ok = cands.filter((p) => fits(p, c));
  if (cands.length > 1) {   // two players with one name: his own team or position must be said right with the name
    if (!team && !c.pos.length) return null;
    const left = team ? ok.filter((p) => team.includes(p.team)) : ok;
    return left.length === 1 ? { p: left[0], match: team ? "name+team" : "name+position" } : null;
  }
  const p = ok[0]; if (!p) return null;   // "RB Chris Johnson" is not the cornerback
  if (team && !team.includes(p.team)) {   // "Titans' Chris Johnson" is not the Dolphin, unless he just moved or MFL has no team for him
    if (!(text.moving || (p.team === "FA" && c.pos.length))) return null;
    return { p, match: "name" };
  }
  if (text.elsewhere && !(team || (text.teams.length === 1 && text.teams[0] === p.team))) return null;
  return { p, match: team ? "name+team" : c.pos.length ? "name+position" : "name" };
}

// every player a piece of text names: [{p, match, at, to, sent}], and the names it refused
export function findPlayers(text, idx, { slug = false, about = null } = {}) {
  const tk = tokens(text, { slug }), hits = [], refused = new Set(), info = about || contextOf(text);
  for (let i = 0; i < tk.length; i++) {
    let took = 0;
    for (let n = Math.min(idx.longest, tk.length - i); n >= 2 && !took; n--) {
      const run = tk.slice(i, i + n); if (run.slice(1).some((x) => x.brk) || !run[0].cap || !run[n - 1].cap) continue;
      if (run.slice(0, -1).some((x) => x.possessive)) continue;   // "Lions' Josh Allen" fine; "Josh's Allen" isn't a name
      const key = run.map((x) => x.w).join(" "), cands = idx.full.get(key); if (!cands) continue;
      took = n;
      const asks = run[0].w === "will" && (i === 0 || tk[i].brk) && /\?/.test(text);   // "Will Anderson play Sunday?"
      const r = asks ? null : resolve(cands, before(tk, i, slug), info);
      if (r) hits.push({ ...r, at: i, to: i + n - 1, sent: tk[i].sent }); else refused.add(key);
    }
    // a last name alone counts only with his team AND position right before it, and only if one player fits: "Lions safety Branch"
    if (!took && !slug && tk[i].cap) for (let n = Math.min(3, tk.length - i); n >= 1 && !took; n--) {
      const run = tk.slice(i, i + n); if (run.slice(1).some((x) => x.brk)) continue;
      const c = before(tk, i, false); if (c.teams.length !== 1 || !c.pos.length || c.former || c.staff) break;
      const next = tk[i + n]; if (n === 1 && next && next.cap && !next.brk && !tk[i].possessive && !SUFFIX.has(next.w)) continue;   // it may be a first name
      const left = (idx.last.get(c.teams[0] + "|" + run.map((x) => x.w).join(" ")) || []).filter((p) => p.pos !== "XX" && fits(p, c));
      if (left.length === 1) { took = n; hits.push({ p: left[0], match: "team+position+last", at: i, to: i + n - 1, sent: tk[i].sent }); }
    }
    if (took) i += took - 1;
  }
  return { tk, hits, refused };
}

// ── what kind of story ──
const BODY = "rib|ribs|hand|thumb|finger|wrist|elbow|arm|foot|toe|leg|ankle|knee|collarbone|jaw|nose|back";
const INJURY = new RegExp(`\\b(injur(y|ies|ed)(?! report)|concussion|fractur\\w*|broken (${BODY})|torn|tore|sprain\\w*|strain\\w*|acl|mcl|achilles|hamstring|groin|calf|surger\\w*|ir|contusion|bruis\\w*|hurt|carted|dislocat\\w*|mri|rehab|(${BODY}|shoulder|hip|quad) (injury|issue|surgery))\\b`);
const MOVE = /\b(signs?(?! of)|signed|signing|re sign\w*|traded?|trades|trading|acquir\w*|waive[sd]?|waiving|releas(e|es|ed|ing)|cut by|(was|were|been|being) cut|cutting ties|claim(s|ed)? off|off waivers|extension|practice squad|retires?|retired|retirement|reunite\w*)\b/;
const STATUS = /\b(inactive|(is|are|officially|listed as) active|active for|activated?|ruled out|rules? out|officially out|(is|be|are) out|exits|departs|forced from|out (for|with|against|vs|week|tonight|sunday|monday|thursday|saturday)|questionable|doubtful|limited (in|participants?|this)|full (participants?|go)|(won t|wont|not) be (practicing|playing)|(won t|wont|will|not|unlikely to) return|week to week|practice availability|injury report|(won t|wont|will not|didn t|didnt|not) (play|practic\w*)|returns? to practice|suspen\w*|game time decision|sidelined|sidelines? him|season is over|miss(es|ing)? (the|week|time|some|sunday|rest|remainder|end|season|\d+)|day to day|cleared|expected to play|will play)\b/;
const ROLE = /\b(will start|to start|(gets?|make|makes|making) (the|a|his) (first )?start|starts? (week|in week|sunday|next)|named (the )?start\w*|bench(ed|es|ing)|demot\w*|promot\w*|depth chart|takes? over|(qb|rb|wr|te)1|sticking with|lead back|first team reps|workload)\b/;
const BACKSOON = /\b(activat(ed|es|ing)|cleared|clears|returns? to practice|good to go)\b/;   // getting better is availability, whatever the injury
// game chat that only sounds like news: taken out before a story is labeled
const CHAT = /\b((three|3|four|4) and outs?|(quick|quicker|fast) release|clear(s|ed|ing) the (extra point|bar|crossbar|pile|bench|sticks)|miss(es|ed)? the (field goal|extra point|pat|kick|tackle|block|throw|cut)|out of bounds|(ripped|knocked|punched|stripped|popped) out|to start the (game|day|night|half|second half|first half|quarter|third quarter|fourth quarter|drive|possession|overtime)|(will )?starts? (at|from|on) (the |their |its )?(own )?\d+|start keeping|(won|win|wins|winning|lost) the [a-z ]{0,24}trade|injury to insult|insult to injury)\b/g;
export function kindOf(text) {
  const x = " " + words(text).join(" ").replace(CHAT, "~") + " ";
  return BACKSOON.test(x) ? "availability" : INJURY.test(x) ? "injury" : MOVE.test(x) ? "transaction" : STATUS.test(x) ? "availability" : ROLE.test(x) ? "role" : "other";
}
const ROUNDUP = /\b(notes|notebook|minutia|takeaways|inactives|(offensive|defensive) (snaps|starters)|snap counts|based on warm ?ups|rankings?|ratings|odds|bets|picks|mailbag|storylines|questions|refresher|winners and losers|power rankings|buzz|things|(top|best) \d+|every (game|team)|all 32|start sit|sleepers)\b/;
const LOW = /\b(fantasy|odds|bets?|betting|rankings?|ratings|photos|oral history|fashion|mock draft|draft order|mailbag)\b/;
function contextOf(text) {
  const w = words(text), x = " " + w.join(" ") + " ";
  return { teams: [...new Set(w.map((k) => NICK[k]).filter(Boolean))], elsewhere: ELSEWHERE.test(x), moving: MOVE.test(x) };
}

// ── about or only mentioned. lead: the names in the headline (or a post's first sentence), in order. ──
const BESIDE = set("vs|versus|against|over|behind|like|since|than|beat|beats|replace|replaces|replacing|joins");
function rolesOf(tk, lead, roundup) {
  const about = new Set(); if (roundup || !lead.length) return about;
  const list = lead.filter((h, i) => lead.findIndex((k) => k.p.mfl === h.p.mfl) === i);
  const side = (h) => { for (let j = h.at - 1, n = 0; j >= 0 && n < 3; j--, n++) { if (tk[j + 1].brk) break; if (BESIDE.has(tk[j].w)) return true; if (!(POS1[tk[j].w] || NICK[tk[j].w] || FILL.has(tk[j].w))) break; } const nx = tk[h.to + 1]; return !!(nx && nx.w === "led"); };
  const joined = (a, b) => tk.slice(a.to + 1, b.at).every((x) => x.par || x.w === "and" || POS1[x.w] || NICK[x.w] || FILL.has(x.w) || SUFFIX.has(x.w) || x.raw.length === 1);
  const first = list.find((h) => !side(h)); if (!first) return about;
  const run = [first]; for (let i = list.indexOf(first) + 1; i < list.length && joined(list[i - 1], list[i]); i++) run.push(list[i]);
  if (list.length > 3 || run.length > 3) return about;   // a list of names is about none of them
  run.forEach((h) => about.add(h.p.mfl));
  return about;
}
function story(base, tk, lead, all, { kindText, moreText, roundup, low }) {
  const names = new Set(all.map((h) => h.p.mfl)), many = roundup || names.size >= 6, about = rolesOf(tk, lead, many), seen = new Set(), players = [];
  const best = (id) => all.filter((h) => h.p.mfl === id).sort((a, b) => b.match.length - a.match.length)[0];
  lead.concat(all).forEach((h) => { if (seen.has(h.p.mfl)) return; seen.add(h.p.mfl); players.push({ mfl: h.p.mfl, name: h.p.name, role: about.has(h.p.mfl) ? "about" : "mention", match: best(h.p.mfl).match }); });
  players.sort((a, b) => (a.role === b.role ? 0 : a.role === "about" ? -1 : 1));
  let kind = kindOf(kindText); if (kind === "other" && !many && moreText) kind = kindOf(moreText);
  if (many) kind = "other";
  return { ...base, kind, priority: many || low ? "low" : about.size && kind !== "other" ? "high" : "normal", roundup: many, players };
}

// ── ESPN's RSS ──
function unxml(t) {
  const c = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(t); if (c) return c[1].trim();
  return s(t).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");
}
export function espnLink(link) {
  let u; try { u = new URL(link); } catch (e) { return false; }
  return u.protocol === "https:" && !u.username && !u.password && !u.port && (u.hostname === "www.espn.com" || u.hostname === "espn.com");
}
export function espnStories(xml, idx) {
  const out = [];
  (String(xml || "").match(/<item[\s>][\s\S]*?<\/item>/g) || []).slice(0, 100).forEach((b) => {
    const tag = (n) => { const m = new RegExp("<" + n + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + n + ">").exec(b); return m ? unxml(m[1]) : ""; };
    const headline = tag("title"), url = tag("link"), sum = tag("description"), when = Date.parse(tag("pubDate"));
    if (!headline || !espnLink(url)) return;
    const page = new URL(url).pathname, slug = page.split("/").pop(), idm = /\/id\/(\d+)/.exec(page);
    // the summary and the link's words help name the player ("Giants' McCarthy" ... "jj-mccarthy"); neither is sent on
    const about = contextOf(headline + ". " + sum), H = findPlayers(headline, idx, { about }), D = findPlayers(sum, idx, { about }), L = findPlayers(slug, idx, { slug: true, about });
    const refused = new Set([...H.refused, ...D.refused]), have = new Set(H.hits.concat(D.hits).map((h) => h.p.mfl));
    const fromLink = L.hits.filter((h) => !have.has(h.p.mfl) && !refused.has(L.tk.slice(h.at, h.to + 1).map((x) => x.w).join(" ")));
    const all = H.hits.concat(D.hits, fromLink), lead = H.hits.slice();
    // named in the headline by last name alone, once the full name is known from the summary or link
    D.hits.concat(fromLink).forEach((h) => {
      if (lead.some((k) => k.p.mfl === h.p.mfl)) return;
      const l = h.p.last.split(" "), at = H.tk.findIndex((x, i) => x.cap && l.every((w, k) => H.tk[i + k] && H.tk[i + k].w === w) && !lead.some((k) => i >= k.at && i <= k.to));
      if (at >= 0 && all.filter((k) => k.p.last === h.p.last && k.p.mfl !== h.p.mfl).length === 0) lead.push({ ...h, at, to: at + l.length - 1, sent: H.tk[at].sent });
    });
    lead.sort((a, b) => a.at - b.at);
    const section = /^\/(fantasy|espn\/betting)\//.test(page), x = " " + H.tk.map((t) => t.w).join(" ") + " ";
    const who = tag("dc:creator");
    out.push(story({ id: "espn:" + (idm ? idm[1] : tag("guid") || url), source: "espn", outlet: "ESPN", author: who, handle: "", headline, url, published: isFinite(when) ? new Date(when).toISOString() : "", time_basis: "listed", teams: about.teams },
      H.tk, lead, all, { kindText: headline, moreText: sum, roundup: section || ROUNDUP.test(x), low: section || LOW.test(x) }));
  });
  return out;
}

// ── Bluesky ──
const HIDE = set("!hide|!takedown|!suspend|!no-unauthenticated");
const hidden = (x) => arr(x && x.labels).some((l) => l && !l.neg && HIDE.has(s(l.val)));
export function blueskyStories(feed, handle, name, idx) {
  return arr(feed && feed.feed).filter((f) => f && f.post && !f.reason && s(f.post.author && f.post.author.handle) === handle && !hidden(f.post) && !hidden(f.post.author)).map((f) => {
    const p = f.post, text = s(p.record && p.record.text), rkey = s(p.uri).split("/").pop(), when = Date.parse(s(p.record && p.record.createdAt)), about = contextOf(text), F = findPlayers(text, idx, { about });
    if (!text || !/^[a-zA-Z0-9._~-]+$/.test(rkey) || (!F.hits.length && !about.teams.length)) return null;   // football only
    const size = {}; F.tk.forEach((x) => { size[x.sent] = (size[x.sent] || 0) + 1; });
    // the subject is in the first real sentence; a line that only introduces it ("BREAKING from the Lions:") is stepped over
    const lines = Object.keys(size).map(Number), says = (k) => { const l = F.tk.filter((x) => x.sent === k); return l.length ? text.slice(l[0].start, l[l.length - 1].end) : ""; };
    const intro = (k) => { const l = F.tk.filter((x) => x.sent === k); return /^\)?\s*:/.test(text.slice(l[l.length - 1].end)) && !F.hits.some((h) => h.sent === k); };
    let at = lines.findIndex((k) => size[k] >= 3); if (at < 0) at = 0; if (intro(lines[at]) && lines[at + 1] != null) at += 1;
    const lead1 = lines[at], first = says(lead1), head = " " + F.tk.filter((k) => k.sent <= lead1).map((k) => k.w).join(" ") + " ", x = " " + F.tk.map((k) => k.w).join(" ") + " ";
    const bullets = new Set(F.hits.map((h) => h.p.mfl)).size > 1 && (text.match(/^\s*([*•▪-]|\p{Extended_Pictographic}|\d+ -)/gmu) || []).length >= 3 || /\bNOTES:/.test(text);
    return story({ id: "bsky:" + s(p.uri), source: "bluesky", outlet: name, author: "", handle, headline: text, url: `https://bsky.app/profile/${handle}/post/${rkey}`, published: isFinite(when) ? new Date(when).toISOString() : "", time_basis: "published", teams: about.teams },
      F.tk, F.hits.filter((h) => h.sent === lead1), F.hits, { kindText: first, moreText: text, roundup: bullets || ROUNDUP.test(head), low: LOW.test(x) });
  }).filter(Boolean);
}

// ── one card per piece of news: the same player, the same matter, close in time ──
const FAMILY = { injury: "health", availability: "health", transaction: "move", role: "role", other: "other" };
const SMALL = set("the|and|for|with|his|her|was|has|have|had|will|that|this|from|after|are|not|but|says|said|per|who|out|off|into|over|per|source|sources|game|week|season|team|nfl|espn|new|back|just|than|been|they|their|its|about|before|during|when|what|how|against|loss|win");
const HOURS = 36;
export function groupStories(list) {
  const sorted = list.slice().sort((a, b) => (a.published < b.published ? -1 : a.published > b.published ? 1 : a.id < b.id ? -1 : 1)), groups = [];
  sorted.forEach((st) => {
    const t0 = Date.parse(st.published), who = st.players.filter((p) => p.role === "about").map((p) => p.mfl), fam = FAMILY[st.kind], names = new Set(st.players.flatMap((p) => words(p.name)));
    const w = new Set(words(st.headline).filter((k) => k.length > 2 && !SMALL.has(k) && !NICK[k] && !names.has(k)));
    const teams = st.teams.slice().sort().join();   // no player: both stories must be on the same teams
    let best = null;
    for (let i = groups.length - 1; i >= 0 && !best; i--) {
      const g = groups[i]; if (st.roundup || g.roundup || !isFinite(t0) || t0 - g.last > HOURS * 36e5) continue;
      const shared = who.some((id) => g.who.has(id)); if (who.length ? !shared : g.who.size || g.teams !== teams) continue;
      if (who.length && fam === g.fam && fam !== "other") { best = g; continue; }
      const like = g.words.some((v) => { let n = 0; w.forEach((k) => { if (v.has(k)) n += 1; }); return n >= (who.length ? 2 : 3) && n / Math.min(w.size, v.size) >= (who.length ? 0.35 : 0.5); });
      if (like && (fam === g.fam || who.length)) best = g;
    }
    // the player set is the first story's: a later story that names someone else as well never pulls his news in
    if (!best) { best = { who: new Set(who), teams, fam, words: [], roundup: st.roundup, items: [], last: t0 }; groups.push(best); }
    best.items.push(st); best.words.push(w); if (isFinite(t0)) best.last = t0;
  });
  const rank = { high: 2, normal: 1, low: 0 };
  const out = groups.map((g) => {
    const id = "g:" + g.items[0].id, news = g.items.slice().reverse(), lead = news.slice().sort((a, b) => rank[b.priority] - rank[a.priority] || (a.published < b.published ? 1 : a.published > b.published ? -1 : a.source === "espn" ? -1 : 1))[0];
    g.items.forEach((x) => { x.group = id; });
    return { id, lead: lead.id, stories: news.map((x) => x.id), players: [...g.who], kind: lead.kind, priority: lead.priority, latest: news[0].published };
  });
  return out.sort((a, b) => (a.latest < b.latest ? 1 : a.latest > b.latest ? -1 : 0));
}

// ── the route ──
export function storiesParams(q) {
  const season = s(q.get("season")), days = s(q.get("days")) || "7";
  if (!/^20\d\d$/.test(season)) return { ok: false, error: "season must be a year like 2026" };
  if (!/^(7|14|28)$/.test(days)) return { ok: false, error: "days must be 7, 14 or 28" };
  return { ok: true, season, days: Number(days) };
}
async function kept(cache, key, make) {
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return hit.json(); }
  const r = await make();
  if (cache && r && r.ok) await cache.put(key, new Response(JSON.stringify(r), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=" + r.refresh_s } })).catch(() => {});
  return r;
}
export async function readStories(p, { fetchImpl = fetch, cache = null, now = Date.now, accounts = REPORTERS, pages = PAGES } = {}) {
  const K = `https://ups-cache.internal/nfl-stories-v1/${p.season}/`, stamp = () => new Date(now()).toISOString();
  let idx = null;
  const index = async () => {
    if (idx) return idx;
    const r = await kept(cache, K + "players", async () => {
      try { const a = await fetchImpl(`https://api.myfantasyleague.com/${p.season}/export?TYPE=players&JSON=1`, UA); if (!a.ok) return { ok: false }; const rows = playersFrom(await a.json()); return rows.length ? { ok: true, refresh_s: PLAYERS_TTL, rows } : { ok: false }; }
      catch (e) { return { ok: false }; }
    });
    return (idx = r && r.ok ? indexFrom(r.rows) : null);
  };
  const NOLIST = { ok: false, error: "MFL's player list could not be read, so no player can be named" };
  const espn = await kept(cache, K + "espn", async () => {
    const I = await index(); if (!I) return NOLIST;
    try {
      const a = await fetchImpl(ESPN_RSS, UA); if (!a.ok) return { ok: false, error: "ESPN's feed answered " + a.status };
      const xml = await a.text(), items = espnStories(xml, I), ttl = Number((/<ttl>\s*(\d+)\s*<\/ttl>/.exec(xml) || [])[1]) * 60;
      return items.length ? { ok: true, read_at: stamp(), refresh_s: Math.min(Math.max(ttl || ESPN_TTL, ESPN_TTL), 7200), items } : { ok: false, error: "ESPN's feed had no stories" };
    } catch (e) { return { ok: false, error: "ESPN's feed could not be reached" }; }
  });
  const bsky = await kept(cache, K + "bluesky", async () => {
    const I = await index(); if (!I) return NOLIST;
    const items = [], missing = []; let partial = 0;
    await Promise.all(accounts.map(async ([h, n]) => {
      let cursor = "", got = 0;
      try {
        for (; got < (pages[h] || 1); ) {
          const a = await fetchImpl(`https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(h)}&limit=100&filter=posts_no_replies${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`, UA);
          if (!a || !a.ok) throw new Error("no answer");
          const d = await a.json(), own = arr(d && d.feed).filter((f) => f && f.post && !f.reason), last = Math.min(...own.map((f) => Date.parse(s(f.post.record && f.post.record.createdAt))).filter(isFinite));
          got += 1; items.push(...blueskyStories(d, h, n, I).filter((x) => !TEAM_BEAT.has(h) || x.players.length || x.kind !== "other")); cursor = s(d && d.cursor);
          if (!cursor || last < now() - WEEK) break;
        }
      } catch (e) { missing.push(n); if (got) partial += 1; }   // an account read only in part is named too; what was read stays
    }));
    return missing.length - partial === accounts.length ? { ok: false, error: "Bluesky could not be reached" } : { ok: true, read_at: stamp(), refresh_s: BSKY_TTL, missing: missing.sort(), items };
  });
  if (!espn.ok && !bsky.ok) return { ok: false, contract: CONTRACT, error: espn.error === bsky.error ? espn.error : "No news source answered" };
  const since = now() - p.days * 864e5, inside = (x) => { const t = Date.parse(x.published); return isFinite(t) && t >= since; };
  const seen = new Set(), stories = arr(espn.items).concat(arr(bsky.items)).filter((x) => inside(x) && !seen.has(x.id) && seen.add(x.id));
  stories.sort((a, b) => (a.published < b.published ? 1 : a.published > b.published ? -1 : 0));
  const groups = groupStories(stories), src = (id, name, r) => ({ id, name, ok: !!r.ok, read_at: r.read_at || null, refresh_s: r.refresh_s || null, stories: stories.filter((x) => x.source === id).length, missing: r.missing || [], error: r.error || null });
  return { ok: true, contract: CONTRACT, season: p.season, days: p.days, sources: [src("espn", "ESPN", espn), src("bluesky", "Bluesky", bsky)], groups, stories };
}
