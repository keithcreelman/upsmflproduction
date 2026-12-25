// Seasons whose owner is still being settled by the commissioner. Until then the register's name for them is not shown and not counted: the page shows that
// season's franchise, and the season belongs to nobody's career. When it is settled, delete the entry and rebuild src/data/past_seasons.js.
export const UNSETTLED=Object.freeze([Object.freeze({franchiseId:'0002',from:2018,to:2018})]);
export const isUnsettled=(season,franchiseId)=>UNSETTLED.some(u=>u.franchiseId===franchiseId&&season>=u.from&&season<=u.to);
/** The owner entry that stands in for those seasons: no name, no team today. */
export const unsettledOwner=franchiseId=>({id:'u'+franchiseId,name:null,now:null,unsettled:true});
