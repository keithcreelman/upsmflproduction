// Two answers about one player in the shapes the player page uses: contracts from earlier seasons, and where the player stands on the NFL team's depth
// chart. Pure: nothing is asked here. Owners' names in an answer are left behind; a season's team is the name this build's own history
// has for that season, never the answer's own word for it (past_team_names.js).
import { pastTeamName } from '../data/past_team_names.js';
const arr = (x) => (Array.isArray(x) ? x : []), text = (x) => (x == null ? '' : String(x).trim());
const whole = (x) => (Number.isInteger(x) ? x : null), amount = (x) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null);

/**
 * The league's contract record, one row a season, newest first (/api/player-bundle, contract_history).
 * -> { seasons: [{ season, team, salary, through, status }] } or null. MFL's contract year is the years left, that season included, so a contract with three
 * left in 2020 ran through 2022. A part that isn't recorded is null, never zero. Season `now` is left out: the page has today's contract.
 */
export function contractsFrom(body, playerId, now, book) {
  if (!body || text(body.player_id) !== String(playerId) || !Array.isArray(body.contract_history)) return null;
  const seen = new Set(), seasons = body.contract_history.map((r) => {
    const season = whole(r?.season), left = whole(r?.contract_year); if (season === null || season >= now || seen.has(season)) return null; seen.add(season);
    return { season, team: pastTeamName({ season, franchiseId: r.franchise_id, name: r.team_name }, book), salary: amount(r.salary), through: left !== null && left >= 1 && left <= 7 ? season + left - 1 : null, status: text(r.contract_status) || null };
  }).filter(Boolean).sort((a, b) => b.season - a.season);
  return { seasons };
}
/**
 * ESPN's depth chart for one NFL team (/api/nfl-depth) -> { team, at, rows: [{ slot, side, players: [{ id, name, injury }] }] } or null.
 * id is the player's MFL number, or null for someone who isn't in the league's list.
 */
export function depthFrom(body, team) {
  if (body?.ok !== true || text(body.team) !== team || !Array.isArray(body.groups)) return null; const at = Date.parse(body.fetched_at);
  return { team, at: Number.isFinite(at) ? at : null, rows: body.groups.flatMap((g) => arr(g.rows).map((r) => ({ slot: text(r.slot), side: text(g.label), players: arr(r.players).filter((p) => text(p?.name)).map((p) => ({ id: text(p.mfl) || null, name: text(p.name), injury: text(p.injury) || null })) }))).filter((r) => r.slot && r.players.length) };
}
const SPECIAL=/^(KR|PR|H|LS|KO)$/;   // jobs on special teams: they never stand in for his place at his own position
/** Every spot on every NFL team's depth chart that isn't a special-teams job: [{ team, slot, ids: [MFL number or null, first string first] }], or null when there is no answer. */
export const depthRows=answer=>answer?.ok!==true||!answer.teams?null:Object.entries(answer.teams).flatMap(([team,groups])=>arr(groups).flatMap(g=>arr(g?.rows).filter(r=>!SPECIAL.test(r.slot)).map(r=>({team,slot:r.slot,ids:arr(r.players).map(p=>text(p?.mfl)||null)}))));
/** Each player's best place on his NFL team's depth chart: Map id -> {slot, place}. A return job shows only for a player listed nowhere else. null when there is no answer; a player it doesn't list is simply absent. */
export function depthPlaces(answer,ids){
 if(answer?.ok!==true||!answer.teams)return null;
 const mine=new Set(ids),out=new Map();
 for(const groups of Object.values(answer.teams))for(const g of arr(groups))for(const row of arr(g?.rows))arr(row?.players).forEach((p,i)=>{const had=p&&out.get(p.mfl),side=x=>SPECIAL.test(x.slot);if(p&&mine.has(p.mfl)&&(!had||(side(had)&&!side(row))||(side(had)===side(row)&&i+1<had.place)))out.set(p.mfl,{slot:row.slot,place:i+1});});
 return out;
}
