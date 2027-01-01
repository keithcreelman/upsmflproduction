// What is published about one prospect: where the NFL drafted the player, the college and the rest. Facts only, never a grade. Shared by the Draft Room and Prospects.
import {DRAFT_BOOK} from '../../data/draft_book.js';
const FACTS=new Map((DRAFT_BOOK?.rookies?.rows??[]).map(p=>[String(p.id),p]));
/** The published facts of the latest class, or null for a player it doesn't list. */
export const prospectFacts=id=>FACTS.get(String(id))??null;
export const factsYear=DRAFT_BOOK?.rookies?.year??null;
/** "Round 1, pick 30", or null: nobody drafted the player, or we don't know. nflWords says which. */
export const nflSpot=p=>p?.nfl?'Round '+p.nfl[0]+', pick '+p.nfl[1]:null;
export const nflWords=p=>nflSpot(p)??(p?'Not drafted':'Not available');
/** The order the NFL took them in. A player nobody drafted, then a player we have no record of, come last. */
export const nflOrder=p=>p?.nfl?p.nfl[0]*1000+p.nfl[1]:p?90000:99000;
/** An owner's ranks among the players still there: a taken player has none, and the rest close up. -> Map(id -> number or null) */
export function ranksLeft(book,gone){let n=0;return new Map(book.order.map(id=>[id,gone(id)?null:++n]));}
const NFL_NAMES={ARI:'Arizona Cardinals',ATL:'Atlanta Falcons',BAL:'Baltimore Ravens',BUF:'Buffalo Bills',CAR:'Carolina Panthers',CHI:'Chicago Bears',CIN:'Cincinnati Bengals',CLE:'Cleveland Browns',DAL:'Dallas Cowboys',DEN:'Denver Broncos',DET:'Detroit Lions',GB:'Green Bay Packers',HOU:'Houston Texans',IND:'Indianapolis Colts',JAX:'Jacksonville Jaguars',KC:'Kansas City Chiefs',LAC:'Los Angeles Chargers',LAR:'Los Angeles Rams',LV:'Las Vegas Raiders',MIA:'Miami Dolphins',MIN:'Minnesota Vikings',NE:'New England Patriots',NO:'New Orleans Saints',NYG:'New York Giants',NYJ:'New York Jets',PHI:'Philadelphia Eagles',PIT:'Pittsburgh Steelers',SEA:'Seattle Seahawks',SF:'San Francisco 49ers',TB:'Tampa Bay Buccaneers',TEN:'Tennessee Titans',WAS:'Washington Commanders'};
/** The NFL team in full for its standard code; the code itself when it isn't one of the 32. */
export const nflName=code=>NFL_NAMES[code]??code;
