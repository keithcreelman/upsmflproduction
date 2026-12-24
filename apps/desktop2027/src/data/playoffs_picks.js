// How one first-round pick moved, from the league's recorded trades. Used where past seasons are put together and by the page.
// A trail counts only when it is whole: it starts with the team that earned the pick, every trade was made by the team holding it at that moment,
// and it ends with the team that used it. Otherwise nobody can say who held it, and nothing here guesses.
/** trades: [[at, ref, from, to]], oldest first. -> the pick's own moves [[at, from, to]], or null when the trail isn't whole. */
export function trailOf({earnedBy,refs,usedBy,trades}){
 let holder=earnedBy;const moves=[];
 if(!earnedBy||!usedBy)return null;
 for(const [at,ref,from,to] of trades){if(!refs.includes(ref))continue;if(from!==holder||to===holder)return null;holder=to;moves.push([at,from,to]);}
 return holder===usedBy?moves:null;
}
/** Who held a pick at a moment (seconds). moves null means the records can't say. */
export function holderAt(pick,at){
 if(!pick.earnedBy||!pick.moves)return null;
 let holder=pick.earnedBy;for(const [when,,to] of pick.moves)if(when<=at)holder=to;return holder;
}
// The league's weeks end on Monday night. Labor Day is the first Monday of September, and Week 1 ends the Monday after it.
const DAY=86400,laborDay=year=>{const first=new Date(Date.UTC(year,8,1)).getUTCDay();return Date.UTC(year,8,1+(8-first)%7)/1000;};
/** The Thursday a week begins and the Tuesday morning after it ends, as moments in seconds. */
export const weekStarts=(season,week)=>laborDay(season)+DAY*(3+7*(week-1))+DAY/2;
export const weekEnds=(season,week)=>laborDay(season)+DAY*(7*week+1)+DAY/2;
