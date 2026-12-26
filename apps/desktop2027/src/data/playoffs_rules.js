// UPS playoff rules by season: formats, what each last game decides, and payouts. Facts only, from the league's own records.
// Seeding follows the December 10, 2026 ruling: All-Play %, then Points For. Nothing here settles a tie after that, because the league hasn't.
/** First-round place each last game gives, winner then loser. The same table held for every recorded draft since 2012. */
export const PICKS=Object.freeze({
 championship:Object.freeze({final:[12,11],third:[10,9],placement:[7,8]}),
 hawktuah:Object.freeze({final:[1,2],third:[3,4],placement:[5,6]})});
/** Where a first-round place says the team finished in its own bracket. */
export const RANK=Object.freeze({12:1,11:2,10:3,9:4,7:5,8:6,1:1,2:2,3:3,4:4,5:5,6:6});
export const SIDES=Object.freeze({
 championship:Object.freeze({name:'UPS Championship',final:'Championship game',mark:'',aim:'Six teams for the title'}),
 hawktuah:Object.freeze({name:'Hawktuah Bowl',final:'Hawktuah Bowl final',mark:'H',aim:'Six teams for pick 1.01'})});
/** How the brackets were set up. from/to are seasons. seeds: which brackets have recorded seeds. */
export const FORMATS=Object.freeze([
 {from:2010,to:2010,firstWeek:14,draft:false,note:'Seeds for 2010 haven’t been checked, so they aren’t shown. No 5th-place or 3rd-place game is saved.',other:'In 2010 the losing team moved on in this bracket, so no overall winner is marked.'},
 {from:2011,to:2013,firstWeek:14,draft:true,note:'From 2011 to 2013 teams were seeded inside two conferences, so seeds 1 to 6 don’t apply.',other:'This bracket used an older format. Its games are listed by week, and no overall winner is marked.'},
 {from:2014,to:2015,firstWeek:14,draft:true,note:null,other:'This bracket used an older format. Its games are listed by week, and no overall winner is marked.'},
 {from:2016,to:2020,firstWeek:14,draft:true,note:null,other:null},
 {from:2021,to:2026,firstWeek:15,draft:true,note:null,other:null}].map(Object.freeze));
export const formatOf=season=>FORMATS.find(f=>season>=f.from&&season<=f.to)??null;
/** 2022 to 2024: the league's August 12, 2022 change raised the top three to these amounts. It also added a prize in the other bracket, whose amount was never written down. */
const OVERHAUL=Object.freeze({final:[900,450],third:[150,null],hawktuah:Object.freeze({amount:null,why:'The league’s records don’t give this amount'})});
/** Money by season. A season that isn't here has no settled payout list. records: amounts the league's records disagree on. */
export const PAYOUTS=Object.freeze({
 2026:Object.freeze({final:[1080,530],third:[150,null],hawktuah:Object.freeze({amount:0,why:'Gets what’s left in the pot, nothing this year'}),weeklyHigh:Object.freeze({amount:30,through:17})}),
 2024:OVERHAUL,2023:OVERHAUL,2022:OVERHAUL,
 2025:Object.freeze({final:[900,450],third:[150,null],hawktuah:Object.freeze({records:[86.58,90],why:'The league’s records disagree on this amount'})})});
export const payoutsOf=season=>PAYOUTS[season]??null;
