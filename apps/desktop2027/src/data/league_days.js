// The league's dates as rows: the calendar's own, and the moment the league set for each offseason to open (OPENINGS in cap_season.js, the only place that
// date is written). Opening the offseason opens no kind of move by itself, so nothing here says that tags, extensions or anything else is open.
import {OPENINGS} from './cap_season.js';
import {EVENT_NAMES,calendarGroups,whenLabel} from '../components/standings/calendar_verified.js';
export const OPENS='offseasonOpens';
/** One row for each offseason opening the league has set, in the calendar's own form. */
export const openings=calendar=>Object.entries(OPENINGS).filter(([y])=>calendar.rows.some(r=>r.season===Number(y))).map(([y,o])=>({season:Number(y),key:OPENS,basis:'set',start:o.day,end:null,time:o.time}));
/** The calendar with those rows in it. A calendar that already carries them is left alone. */
export const withOpenings=calendar=>!calendar||calendar.rows.some(r=>r.key===OPENS)?calendar:{...calendar,rows:[...calendar.rows,...openings(calendar)]};
export const dayName=r=>r.key===OPENS?r.season+' offseason opens':EVENT_NAMES[r.key];
/** What is still to come, soonest first, and what has no date: {next, unset}. */
export function daysAhead(calendar){const {next,unset}=calendarGroups(withOpenings(calendar));return {next:[...next].sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0),unset};}
export const dayLine=r=>dayName(r)+' · '+whenLabel(r);
