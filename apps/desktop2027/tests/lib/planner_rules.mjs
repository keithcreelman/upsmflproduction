// The league's rules as worked cases, for tests/planner_golden.check.mjs. This is a table to read beside docs/league_context_v1.md.
//
// Every expected number was worked out by hand from the words quoted here, never from the planner. If a case and the planner disagree, read the rule first:
// change a number here only when the rule changed. `from: 'ruling'` marks a commissioner ruling newer than the document (December 23 and 24, 2026), given in
// summary.
//   where, quote   the section and its words. The test checks that a quoted rule is still in the document.
//   math           the arithmetic, written out
//   team, o, moves the made-up team (see league() in planner_world.mjs; 28 more players at $2,000 end this season), and the plan
//   want           ok: which moves count · room: cap room for 2027, 2028, 2029 · pen: 2027 penalties · stop, warn, why: words it must say
//                  (stop: [] means nothing is broken) · lim: counts by season
const K=n=>n*1000,k=(...list)=>list.map(K);
const vet=(id,left,o={})=>({id,pos:'WR',type:'Vet-FAA',left:k(...left),...o,...(o.paid?{paid:k(...o.paid)}:{})});
const rookie=(id,left,o={})=>vet(id,left,{type:'Rookie-Draft',paid:Array(3-left.length).fill(left[0]),draft:{year:2023+left.length,round:2},...o});
const many=(n,make)=>Array.from({length:n},(_,i)=>make(String(100+i)));
/** Came in a trade on November 20, so it can be extended through December 18. */
const TRADED={got:{kind:'trade',on:'2026-11-20T12:00:00-05:00'}};
/** Won on waivers December 9, so an MYM is open through December 23. */
const CLAIMED={type:'Vet-WW',got:{kind:'blindBid',on:'2026-12-09T09:00:00-05:00'}};
const cut=(id,when)=>({k:'cut',id,at:when??'end'}),ext=(id,years,first)=>({k:'ext',id,years,...(first?{first}:{})}),tag=id=>({k:'tag',id}),mym=(id,years)=>({k:'mym',id,years}),opt=id=>({k:'opt',id}),up=id=>({k:'up',id}),rs=(id,...to)=>({k:'rs',id,to:k(...to)});
const swap=(out,get,o={})=>({k:'trade',tid:'t1',fid:'0002',out,in:get,po:[],pi:[],cs:0,cg:0,...o});
const day=text=>Date.parse(text);

// ---------- what a cut costs, priced one contract at a time ----------
// weeks: finished weeks of the 17. start: the week the contract began.
const price=(id,where,quote,math,contract,o,cost)=>({id,where,quote,math,contract,o,cost});
const deal=(type,left,paid=[])=>({contractStatus:type,currentSalary:K(left[0]),remainingYears:left.length,term:left.length+paid.length,tcv:K([...paid,...left].reduce((a,b)=>a+b,0)),salarySchedule:k(...left)});
export const CUTS=[
 price('CUT-01','§6.C4.7','Penalty = (75% × $25K) − $7,692 = $18,750 − $7,692 = $11,058','4/13 × 25,000 = 7,692; 18,750 − 7,692',deal('Vet-WW',[25]),{weeks:8,start:5},11058),
 price('CUT-02','§1.D1','One owner all season | 12 of 17 | $17,647 | $1,103','12/17 × 25,000 = 17,647; 18,750 − 17,647',deal('Vet-FAA',[25]),{weeks:12},1103),
 price('CUT-03','§6.C1','Front-loaded $40K Y1, cut after Week 5 (5 completed weeks of 17 eligible): 5/17 × $40K = $11,765 earned (NOT 5/17 × $30K AAV)','75% × 90,000 = 67,500; 67,500 − 11,765',deal('Vet-FAA-FL',[40,30,20]),{weeks:5},55735),
 price('CUT-04','§6.C1','Same contract Y2 = $30K, cut after Week 5 of Y2: 5/17 × $30K = $8,824 earned.','earned 40,000 + 8,824 = 48,824; 67,500 − 48,824',deal('Vet-FAA-FL',[30,20],[40]),{weeks:5},18676),
 price('CUT-05','§6.B1','Auction acquisition, dropped before Week 1 (preseason cut): 0/17 = 0%.','75% × 20,000 − 0',deal('Vet-FAA',[20]),{weeks:0},15000),
 price('CUT-06','§6.B1','Auction acquisition, dropped at season end (Week 17 complete): 17/17 = 100%.','75% × 20,000 = 15,000, less than the 20,000 earned: never below 0',deal('Vet-FAA',[20]),{weeks:17},0),
 price('CUT-07','§1.D2','1-year original-length contracts under $5K (Veteran or WW): 0% guarantee.','one year at 4,000: free',deal('Vet-FAA',[4]),{weeks:0},0),
 price('CUT-08','§1.D2','1-year original-length contracts under $5K (Veteran or WW): 0% guarantee.','5,000 is not under 5,000, so the formula stands: 75% × 5,000 = 3,750',deal('Vet-FAA',[5]),{weeks:0},3750),
 price('CUT-09','§1.D1','years_remaining ≥ 2 → fixed $1K cap penalty.','two years at 2,000 is a 4,000 total with two years left: a flat 1,000',deal('Vet-FAA',[2,2]),{weeks:14},1000),
 price('CUT-10','§1.D1','years_remaining ≤ 1 (final year drop) → $0','the same contract in its last year',deal('Vet-FAA',[2],[2]),{weeks:0},0),
 price('CUT-11','§1.D1','for any contract with TCV ≤ $4K (multi-year or otherwise)','2,000 + 3,000 = 5,000 is over the line: 75% × 5,000 = 3,750, nothing earned',deal('Vet-FAA',[2,3]),{weeks:0},3750),
 price('CUT-12','§6.C2','Taxi-eligible player (eligible immediately before the cut — taxi squad, active roster or call-up) | $0','free, whatever is left on the contract',deal('Rookie-Draft',[5,5,5]),{weeks:14,taxi:true},0)
];
/** The higher of the group price and 110% of last September's average. */
export const TAGS=[
 {id:'TAG-01',where:'§1.C8',quote:'max(lowest-tier salary for the position, prior-season AAV × 1.10 rounded up to $1K)',math:'35,000 × 1.10 = 38,500, up to 39,000, and that beats 16,000',average:35000,group:16000,price:39000},
 {id:'TAG-02',where:'§1.C8',quote:'max(lowest-tier salary for the position, prior-season AAV × 1.10 rounded up to $1K)',math:'6,000 × 1.10 = 6,600, up to 7,000; the group price of 16,000 is higher',average:6000,group:16000,price:16000},
 {id:'TAG-03',where:'§1.C8',quote:'max(lowest-tier salary for the position, prior-season AAV × 1.10 rounded up to $1K)',math:'50,000 × 1.10 = 55,000 exactly, so there is nothing to round',average:50000,group:16000,price:55000},
 {id:'TAG-04',where:'§1.C8-A',quote:'A player absent from the deadline snapshot has no bump baseline at all',math:'no average on record, so the group price stands',average:null,group:16000,price:16000}
];

// ---------- whole plans, from the league's data to the answer ----------
export const CASES=[
 // cuts
 {id:'CUT-20',where:'§6.C4.1',quote:'Penalty = (75% × $90K) − $30K = $67.5K − $30K = $37.5K',math:'2027: 300,000 − 37,500 = 262,500. 2028: nothing left',team:[vet('1',[30,30,30])],moves:[cut('1')],want:{ok:[true],pen:37500,room:[262500,300000,300000]}},
 {id:'CUT-21',where:'§6.C4.3',quote:'Penalty = (75% × $90K) − $40K = $67.5K − $40K = $27.5K',math:'2027: 300,000 − 27,500',team:[vet('1',[40,30,20],{type:'Vet-FAA-FL',average:30000})],moves:[cut('1')],want:{ok:[true],pen:27500,room:[272500,300000,300000]}},
 {id:'CUT-22',where:'§6.C4.6',quote:'Penalty = (75% × $60K) − $25K = $45K − $25K = $20K',math:'2027: 300,000 − 20,000',team:[vet('1',[25,35],{type:'Vet-Ext1',average:25000})],moves:[cut('1')],want:{ok:[true],pen:20000,room:[280000,300000,300000]}},
 {id:'CUT-23',where:'§1.D1',quote:'Penalty incurred from auction start through end of season → applies to following season cap.',math:'14/17 × 30,000 = 24,706; 67,500 − 24,706 = 42,794, all on 2027: 300,000 − 42,794',team:[vet('1',[30,30,30])],moves:[cut('1','now')],want:{ok:[true],pen:42794,pen0:0,room:[257206,300000,300000]}},
 {id:'CUT-24',where:'§1.D2',quote:'is cut cap-free, whether he is on the taxi squad, on the active roster, in a temporary call-up or in any other status that has not ended his eligibility',math:'a drafted taxi player costs nothing to keep and nothing to cut',team:[rookie('1',[5,5,5],{st:'TAXI_SQUAD',draft:{year:2026,round:3}})],o:{scores:true},moves:[cut('1','now')],want:{ok:[true],pen:0,room:[300000,300000,300000]}},

 {id:'CUT-25',where:'§1.D1',quote:'years_remaining ≤ 1 (final year drop) → $0',math:'two years at 2,000; when contracts roll over one year is left, so the cut is free: 300,000',team:[vet('1',[2,2])],moves:[cut('1')],want:{ok:[true],pen:0,room:[300000,300000,300000],ask:[/before contracts roll over in March.*\$1,000/]}},
 {id:'CUT-26',where:'§1.D1',quote:'years_remaining ≥ 2 → fixed $1K cap penalty.',math:'1,000 a year with three years left; after the rollover two are left, so it costs 1,000: 300,000 − 1,000',team:[vet('1',[1,1,1])],moves:[cut('1')],want:{ok:[true],pen:1000,room:[299000,300000,300000],ask:[]}},
 {id:'CUT-27',where:'§1.D1',quote:'years_remaining ≥ 2 → fixed $1K cap penalty.',math:'the same two-year deal cut now still has two years left: 300,000 − 1,000',team:[vet('1',[2,2])],moves:[cut('1','now')],want:{ok:[true],pen:1000,room:[299000,300000,300000]}},

 // extensions
 {id:'EXT-01',where:'§1.C4',quote:'1yr remaining at $17K AAV → extend 1yr (Ext1) → AAV for the extension year = $27K. Current year stays at $17K.',math:'2027: 300,000 − 27,000',team:[vet('1',[17],{...TRADED,paid:[17]})],moves:[ext('1',1)],want:{ok:[true],room:[273000,300000,300000],room0:'same',stop:[]}},
 {id:'EXT-02',where:'§1.C4',quote:'1yr remaining at $30K AAV → extend 2yr Schedule 1 (Ext2) → AAV for both extension years = $50K each.',math:'2027 and 2028: 300,000 − 50,000',team:[vet('1',[30],{...TRADED,paid:[30]})],moves:[ext('1',2)],want:{ok:[true],room:[250000,250000,300000],stop:[]}},
 {id:'EXT-03',where:'§1.C4',quote:'Schedule 2 (DL / LB / DB / K / P): +$3K (1yr) / +$5K (2yr)',math:'10,000 + 3,000 = 13,000',team:[vet('1',[10],{...TRADED,pos:'LB',paid:[10]})],moves:[ext('1',1)],want:{ok:[true],room:[287000,300000,300000]}},
 {id:'EXT-04',where:'§1.C4',quote:'Schedule 2 (DL / LB / DB / K / P): +$3K (1yr) / +$5K (2yr)',math:'a kicker is on this schedule too: 2,000 + 5,000 = 7,000 a year',team:[vet('1',[2],{...TRADED,pos:'PK',paid:[2]})],moves:[ext('1',2)],want:{ok:[true],room:[293000,293000,300000]}},
 {id:'EXT-05',where:'§1.C4',quote:'2-year extension at $50K TCV / $25K AAV. Owner chose Y1-$10K / Y2-$40K',math:'5,000 + 20,000 = 25,000 a year, 50,000 in all; 20% of it is 10,000, so 10,000 then 40,000 is allowed',team:[vet('1',[5],{...TRADED,pos:'TE',paid:[5]})],moves:[ext('1',2,10000)],want:{ok:[true],room:[290000,260000,300000],lim:{loaded:[1,1,1]}}},
 {id:'EXT-06',where:'§1.C4',quote:'Same TCV-preservation + 20%-of-TCV-minimum-Y1 rules as the C2 MYAC loading rules apply.',math:'9,000 is under 20% of 50,000',team:[vet('1',[5],{...TRADED,pos:'TE',paid:[5]})],moves:[ext('1',2,9000)],want:{ok:[false],why:/at least \$10,000, 20% of the \$50,000 total/,room:[300000,300000,300000]}},
 {id:'EXT-07',where:'§1.C4',quote:'1-year extension (Ext1): FL/BL NOT allowed.',math:'one added year can’t be split',team:[vet('1',[5],{...TRADED,paid:[5]})],moves:[{...ext('1',1),first:10000}],want:{ok:[false],why:/Only a two-year extension can be split unevenly/}},
 {id:'EXT-08',where:'§1.C4',quote:'Player in final year of contract (contract_year=1).',math:'three years left is not the last year',team:[vet('1',[17,17,17])],moves:[ext('1',1)],want:{ok:[false],why:/last contract year/,room:[283000,283000,300000]}},
 {id:'EXT-09',where:'§1.C4',quote:'extend within 4 weeks of acquisition.',math:'November 20 plus 28 days is December 18 at noon: a minute before is in time',team:[vet('1',[17],{...TRADED,paid:[17]})],moves:[ext('1',1)],o:{now:day('2026-12-18T11:59:00-05:00')},want:{ok:[true],room:[273000,300000,300000]}},
 {id:'EXT-10',where:'§1.C4',quote:'extend within 4 weeks of acquisition.',math:'a minute after is too late',team:[vet('1',[17],{...TRADED,paid:[17]})],moves:[ext('1',1)],o:{now:day('2026-12-18T12:01:00-05:00')},want:{ok:[false],why:/extension window closed/,room:[300000,300000,300000]}},
 {id:'EXT-11',where:'§1.C4',quote:'Expired rookies also extension-eligible up to the rookie extension deadline (before Rookie Draft in May).',math:'on the deadline day itself: 5,000 + 10,000 = 15,000',team:[rookie('1',[5])],moves:[ext('1',1)],o:{now:day('2027-05-20T20:00:00-04:00')},want:{ok:[true],room:[285000,300000,300000]}},
 {id:'EXT-12',where:'§1.C4',quote:'Expired rookies (no extension by deadline): lose extension right → Expired Rookie Auction.',math:'the day after the deadline',team:[rookie('1',[5])],moves:[ext('1',1)],o:{now:day('2027-05-21T08:00:00-04:00')},want:{ok:[false],why:/Rookie extensions closed/,room:[300000,300000,300000]}},

 // restructures
 {id:'RS-01',where:'§1.C2',quote:'Year 1 salary < AAV. Min 20% of TCV in Year 1.',math:'48,000 + 47,000 = 95,000; 20% is 19,000. 19,000 then 76,000 is exactly the least',team:[vet('1',[40,48,47],{average:45000})],moves:[rs('1',19,76)],want:{ok:[true],room:[281000,224000,300000],lim:{loaded:[1,1,1]}}},
 {id:'RS-02',where:'§1.C2',quote:'Year 1 salary < AAV. Min 20% of TCV in Year 1.',math:'18,000 is $1,000 under the least; the contract stays 48,000 and 47,000',team:[vet('1',[40,48,47],{average:45000})],moves:[rs('1',18,77)],want:{ok:[false],why:/at least \$19,000/,room:[252000,253000,300000]}},
 {id:'RS-03',where:'§1.C2',quote:'Total split must equal TCV.',math:'20,000 + 76,000 = 96,000, not 95,000',team:[vet('1',[40,48,47],{average:45000})],moves:[rs('1',20,76)],want:{ok:[false],why:/add up to \$95,000/}},
 {id:'RS-04',where:'§1.C5',quote:'Player must have 2+ years remaining on contract',math:'one year is left in 2027',team:[vet('1',[20,20])],moves:[rs('1',20)],want:{ok:[false],why:/two years left/}},
 {id:'RS-05',where:'§1.C5',quote:'Per-team annual limit: 3 restructures per season per team.',math:'three is the limit, so three is fine',team:many(3,id=>vet(id,[10,10,10])),moves:many(3,id=>rs(id,8,12)),want:{ok:[true,true,true],room:[276000,264000,300000],stop:[]}},
 {id:'RS-06',where:'§1.C5',quote:'Per-team annual limit: 3 restructures per season per team.',math:'four is one over',team:many(4,id=>vet(id,[10,10,10])),moves:many(4,id=>rs(id,8,12)),want:{stop:[/4 restructures/]}},

 // MYMs
 {id:'MYM-01',where:'§1.C3',quote:'Convert an existing 1-year contract into a multi-year deal at the SAME salary (no raise).',math:'7,000 in 2027 and nothing after',team:[vet('1',[7],CLAIMED)],moves:[mym('1',2)],want:{ok:[true],room:[293000,300000,300000],stop:[]}},
 {id:'MYM-02',where:'§1.C3',quote:'owner’s choice — 2 or 3 years.',math:'7,000 in 2027 and in 2028; three years left now, so it is a three-year contract',team:[vet('1',[7],CLAIMED)],moves:[mym('1',3)],want:{ok:[true],room:[293000,293000,300000],lim:{three:[1,0,0],loaded:[0,0,0]}}},
 {id:'MYM-03',where:'§2.G6',quote:'MYM events per team per season ≤ 4.',math:'three used and this one makes four',team:[vet('1',[7],CLAIMED)],moves:[mym('1',2)],o:{used:3},want:{ok:[true],stop:[]}},
 {id:'MYM-04',where:'§2.G6',quote:'MYM events per team per season ≤ 4.',math:'four used and this one makes five',team:[vet('1',[7],CLAIMED)],moves:[mym('1',2)],o:{used:4},want:{stop:[/5 MYMs/]}},
 {id:'MYM-05',where:'§1.C3',quote:'14-day MYM window from acquisition.',math:'December 9 plus 15 days is December 24: too late',team:[vet('1',[7],CLAIMED)],moves:[mym('1',2)],o:{now:day('2026-12-24T09:00:00-05:00')},want:{ok:[false],why:/mid-year/i,room:[300000,300000,300000]}},
 {id:'MYM-06',where:'§2.G15',quote:'MYM 14-day clock from acquisition does not reset on trade.',math:'claimed November 25 and traded December 10: the 14 days ran out December 9',team:[vet('1',[7],{type:'Vet-WW',got:[{kind:'blindBid',on:'2026-11-25T09:00:00-05:00'},{kind:'trade',on:'2026-12-10T09:00:00-05:00'}]})],moves:[mym('1',2)],want:{ok:[false],why:/mid-year/i}},

 // tags
 {id:'TAG-10',where:'§2.G8',quote:'Tag events per team per season ≤ 2 (1 offense + 1 defense/ST).',math:'one on each side',team:[vet('1',[9]),vet('2',[9],{pos:'LB'})],moves:[tag('1'),tag('2')],want:{ok:[true,true],stop:[]}},
 {id:'TAG-11',where:'§1.C8',quote:'OFFENSE tag side: QB, RB, WR, TE.',math:'two on offense is one too many',team:[vet('1',[9]),vet('2',[9],{pos:'QB'})],moves:[tag('1'),tag('2')],want:{stop:[/2 offense tags/]}},
 {id:'TAG-12',where:'§1.C8',quote:'they count against the single Defense/ST tag, not Offense',math:'a kicker and a linebacker share one tag',team:[vet('1',[3],{pos:'PK'}),vet('2',[9],{pos:'LB'})],moves:[tag('1'),tag('2')],want:{stop:[/2 defense tags/]}},
 {id:'TAG-13',where:'§1.C8',quote:'Once tagged, the player CANNOT be tagged again, extended, MYM’d or given a preseason multi-year deal (MYAC) by ANY team until he completes an FA Auction.',math:'the 2026 tag ends the contract; 2027 stays empty',team:[vet('1',[20],{type:'Tag'})],moves:[ext('1',1),mym('1',2),tag('1')],want:{ok:[false,false,false],room:[300000,300000,300000]}},
 {id:'TAG-14',where:'§1.C8',quote:'Tag candidates are players whose contract is set to expire heading into the upcoming season',math:'a contract that runs through 2027 isn’t expiring',team:[vet('1',[9,9])],moves:[tag('1')],want:{ok:[false],why:/contract is ending/,room:[291000,300000,300000]}},

 // the rookie option
 {id:'OPT-01',where:'§1.C6',quote:'Salary = original Year-3 salary + $5K',math:'15,000 + 5,000 = 20,000 in 2028; 2027 stays 15,000',team:[rookie('1',[15,15],{draft:{year:2025,round:1}})],moves:[opt('1')],want:{ok:[true],room:[285000,280000,300000]}},
 {id:'OPT-02',where:'§1.A1',quote:'1st-Round Rookie Option (effective 2025 draft+): a 4th option year tacked on.',math:'a second-round pick has none',team:[rookie('1',[5,5])],moves:[opt('1')],want:{ok:[false],why:/first-round pick from 2025/,room:[295000,300000,300000]}},

 // draft picks
 {id:'PICK-01',where:'§1.A1',quote:'| 1.04 | $12K | $36K |',math:'12,000 for 1.04, 5,000 for round 2, 2,000 for round 3, 1,000 for the team’s own round 6: 20,000',team:[],o:{picks:[[1],[2],[3]]},pk:{'2027-1-0001':{slot:4},'2027-2-0001':{taxi:false},'2027-3-0001':{taxi:false},'2027-6-0001':{taxi:false}},moves:[],want:{after:280000}},
 {id:'PICK-02',where:'§1.B2',quote:'Salary on taxi: does NOT count against the cap.',math:'only 1.01 counts: 15,000',team:[],o:{picks:[[1],[2]]},pk:{'2027-1-0001':{slot:1},'2027-2-0001':{taxi:true},'2027-6-0001':{taxi:true}},moves:[],want:{after:285000}},
 {id:'PICK-03',where:'§1.A1',quote:'Round 1 — must stay on active roster. NOT taxi-eligible.',math:'a round 1 pick counts even when the plan puts it on taxi: 1.12 is 5,000',team:[],o:{picks:[[1]]},pk:{'2027-1-0001':{slot:12,taxi:true},'2027-6-0001':{taxi:true}},moves:[],want:{after:295000}},

 // the cap
 {id:'CAP-01',where:'§6.A1',quote:'Hard ceiling of $300K total committed salary.',math:'27 players at 10,000 = 270,000, less 30,000 of charges: exactly 0 left, and exactly at the limit is allowed',team:many(27,id=>vet(id,[10,10])),o:{filler:0,charges:30000},pk:{'2027-6-0001':{taxi:true}},moves:[],want:{room:[0,300000,300000],after:0,stop:[]}},
 {id:'CAP-02',where:'§6.A1',quote:'Hard ceiling of $300K total committed salary.',math:'one more dollar of charges: 1 over',team:many(27,id=>vet(id,[10,10])),o:{filler:0,charges:30001},pk:{'2027-6-0001':{taxi:true}},moves:[],want:{room:[-1,300000,300000],after:-1,stop:[/2027 is \$1 over the cap/]}},
 {id:'CAP-03',where:'§6.A1',quote:'50% of IR’d player’s salary refunds against the ceiling.',math:'a 20,000 player on injured reserve counts 10,000 now, so a cut frees 10,000 this season',team:[vet('1',[20],{st:'INJURED_RESERVE'})],moves:[cut('1','now')],want:{ok:[true],freed0:10000}},
 {id:'CAP-04',from:'ruling',where:'Ruling, December 24, 2026',quote:'Confirmed charges reduce effective cap room before they are on MFL.',math:'20,000 of salary and 3,000 of charges',team:[vet('1',[20,20])],o:{charges:3000},moves:[],want:{room:[277000,300000,300000]}},
 {id:'CAP-05',from:'ruling',where:'Ruling, December 24, 2026',quote:'An unknown amount is never $0.',math:'3,000 is confirmed and one more isn’t priced: at most 277,000, and no least',team:[vet('1',[20,20])],o:{charges:3000,waiting:1},moves:[],want:{room1:[null,277000]}},

 // roster size
 {id:'ROS-01',where:'§1.B1',quote:'Size: 27 (min) – 30 (max, after contract deadline).',math:'28 active, one cut: 27 is enough',team:[],moves:[cut('901','now')],want:{ok:[true],lim:{players:[27,0,0]},stop:[]}},
 {id:'ROS-02',where:'§1.B1',quote:'Size: 27 (min) – 30 (max, after contract deadline).',math:'28 active, two cut: 26 is one short',team:[],moves:[cut('901','now'),cut('902','now')],want:{lim:{players:[26,0,0]},stop:[/leaves 26 on the active roster/]}},
 {id:'ROS-03',where:'§1.B1',quote:'Size: 27 (min) – 30 (max, after contract deadline).',math:'29 active and one called up: 30 is allowed',team:[rookie('1',[1],{st:'TAXI_SQUAD'}),rookie('2',[1,1],{st:'TAXI_SQUAD',pos:'LB'})],o:{filler:29},moves:[up('1')],want:{lim:{players:[30,0,0]},stop:[]}},
 {id:'ROS-04',where:'§1.B1',quote:'Size: 27 (min) – 30 (max, after contract deadline).',math:'30 active and one called up: 31',team:[rookie('1',[1],{st:'TAXI_SQUAD'})],o:{filler:30},moves:[up('1')],want:{stop:[/31 on the active roster/]}},
 {id:'ROS-05',where:'§1.B3',quote:'IR players do NOT count against active roster max — and do NOT count toward the 27 minimum either',math:'27 active and one on injured reserve: a cut leaves 26',team:[vet('1',[2],{st:'INJURED_RESERVE'})],o:{filler:27},moves:[cut('901','now')],want:{lim:{players:[26,0,0]},stop:[/leaves 26/]}},
 {id:'ROS-06',where:'§1.B1',quote:'Size: 27 (min) – 30 (max, after contract deadline).',math:'30 signed for 2027 is allowed',team:many(30,id=>vet(id,[1,1])),o:{filler:0},pk:{'2027-6-0001':{taxi:true}},moves:[],want:{lim:{players:[30,30,0]},stop:[]}},
 {id:'ROS-07',where:'§1.B1',quote:'Size: 27 (min) – 30 (max, after contract deadline).',math:'the same 30 with the round 6 pick on the active roster: 31',team:many(30,id=>vet(id,[1,1])),o:{filler:0},pk:{'2027-6-0001':{taxi:false}},moves:[],want:{stop:[/31 players for 2027/]}},

 // taxi
 {id:'TAXI-01',where:'§1.B2',quote:'Salary on taxi: does NOT count against the cap.',math:'5,000 a year on taxi counts 0; called up it counts 5,000 this season and next',team:[rookie('1',[5,5],{st:'TAXI_SQUAD'})],moves:[up('1')],want:{ok:[true],before1:300000,freed0:-5000,room:[295000,300000,300000]}},
 {id:'TAXI-02',where:'§1.B2',quote:'Size: Max 10 players, min 1 IDP.',math:'ten is allowed',team:many(10,id=>rookie(id,[2,2],{st:'TAXI_SQUAD',pos:'LB'})),moves:[],want:{lim:{taxi:[10,10,0]},stop:[]}},
 {id:'TAXI-03',where:'§1.B2',quote:'Size: Max 10 players, min 1 IDP.',math:'eleven is one over',team:many(11,id=>rookie(id,[2,2],{st:'TAXI_SQUAD',pos:'LB'})),moves:[],want:{stop:[/11 on the taxi squad/]}},

 {id:'TAXI-04',where:'§1.B2',quote:'Size: Max 10 players, min 1 IDP.',math:'ten and a round 2 pick sent to taxi: eleven',team:many(10,id=>rookie(id,[2,2],{st:'TAXI_SQUAD',pos:'LB'})),o:{picks:[[2]]},pk:{'2027-2-0001':{taxi:true},'2027-6-0001':{taxi:false}},moves:[],want:{lim:{taxi:[10,11,0]},stop:[/11 on the taxi squad for 2027, counting 1 rookie/]}},
 {id:'TAXI-05',where:'§1.B2',quote:'Size: Max 10 players, min 1 IDP.',math:'nine and one pick sent to taxi: ten is allowed',team:many(9,id=>rookie(id,[2,2],{st:'TAXI_SQUAD',pos:'LB'})),o:{picks:[[2]]},pk:{'2027-2-0001':{taxi:true},'2027-6-0001':{taxi:false}},moves:[],want:{lim:{taxi:[9,10,0]},stop:[]}},
 {id:'TAXI-06',where:'§1.B2',quote:'Size: Max 10 players, min 1 IDP.',math:'one defender and one receiver on taxi, the defender called up: none left',team:[rookie('1',[2,2],{st:'TAXI_SQUAD',pos:'DL'}),rookie('2',[2,2],{st:'TAXI_SQUAD'})],o:{filler:27},moves:[up('1')],want:{ok:[true],lim:{taxiIdp:[0,0,0]},stop:[/leaves no defender on the taxi squad this season/]}},
 {id:'TAXI-07',where:'§1.B2',quote:'Size: Max 10 players, min 1 IDP.',math:'two defenders, one called up: one is enough',team:[rookie('1',[2,2],{st:'TAXI_SQUAD',pos:'DL'}),rookie('2',[2,2],{st:'TAXI_SQUAD',pos:'DB'})],moves:[up('1')],want:{ok:[true],lim:{taxiIdp:[1,1,0]},stop:[]}},

 // loaded contracts
 {id:'LOAD-01',where:'§2.G4',quote:'Loaded contracts on roster ≤ 5 at all times (front + back combined).',math:'four and this one: five is allowed',team:[...many(4,id=>vet(id,[8,12],{type:'Vet-FAA-BL',average:10000})),vet('1',[5],{...TRADED,paid:[5]})],moves:[ext('1',2,20000)],want:{ok:[true],lim:{loaded:[5,5,1]},stop:[]}},
 {id:'LOAD-02',where:'§2.G4',quote:'Loaded contracts on roster ≤ 5 at all times (front + back combined).',math:'five and this one: six',team:[...many(5,id=>vet(id,[8,12],{type:'Vet-FAA-BL',average:10000})),vet('1',[5],{...TRADED,paid:[5]})],moves:[ext('1',2,20000)],want:{stop:[/6 loaded contracts in 2026/,/6 loaded contracts in 2027/]}},
 {id:'LOAD-03',where:'§1.C2',quote:'A loaded contract on Injured Reserve still counts toward the 5',math:'four healthy, one on injured reserve and this one: six',team:[...many(4,id=>vet(id,[8,12],{type:'Vet-FAA-BL',average:10000})),vet('2',[8,12],{type:'Vet-FAA-BL',average:10000,st:'INJURED_RESERVE'}),vet('1',[5],{...TRADED,paid:[5]})],moves:[ext('1',2,20000)],want:{stop:[/6 loaded contracts/]}},
 {id:'LOAD-04',where:'§1.C4',quote:'Flat distribution (Y1 = Y2) stays plain EXT2 with no suffix.',math:'five loaded and an even extension: still five',team:[...many(5,id=>vet(id,[8,12],{type:'Vet-FAA-BL',average:10000})),vet('1',[5],{...TRADED,paid:[5]})],moves:[ext('1',2)],want:{ok:[true],lim:{loaded:[5,5,0]},stop:[]}},

 // three-year contracts
 {id:'THREE-01',where:'§2.G5',quote:'3-year contracts on roster ≤ 6 (excluding rookie 3-year deals).',math:'five and a three-year MYM: six is allowed',team:[...many(5,id=>vet(id,[3,3,3])),vet('1',[7],CLAIMED)],moves:[mym('1',3)],want:{ok:[true],lim:{three:[6,0,0]},stop:[]}},
 {id:'THREE-02',where:'§2.G5',quote:'3-year contracts on roster ≤ 6 (excluding rookie 3-year deals).',math:'six and one more: seven',team:[...many(6,id=>vet(id,[3,3,3])),vet('1',[7],CLAIMED)],moves:[mym('1',3)],want:{stop:[/7 three-year contracts in 2026/]}},
 {id:'THREE-03',from:'ruling',where:'Ruling, December 23, 2026',quote:'A two-year extension of a non-rookie in the last season counts at once.',math:'this season plus two added years is three years left today: six and this one is seven',team:[...many(6,id=>vet(id,[3,3,3])),vet('1',[5],{...TRADED,paid:[5]})],moves:[ext('1',2)],want:{stop:[/7 three-year contracts in 2026/]}},
 {id:'THREE-04',from:'ruling',where:'Ruling, December 23, 2026',quote:'A contract counts toward the six only while it has three years left, season by season.',math:'six signed this year have two years left in 2027, so none counts then',team:many(6,id=>vet(id,[3,3,3])),moves:[],want:{lim:{three:[6,0,0]},stop:[]}},
 {id:'THREE-05',from:'ruling',where:'Ruling, December 23, 2026',quote:'A rookie contract issued in the NFL rookie season never counts, however the player was acquired.',math:'six veterans, a drafted rookie and a rookie won at auction: still six',team:[...many(6,id=>vet(id,[3,3,3])),rookie('1',[5,5,5]),vet('2',[4,4,4],{type:'Rookie-FAA'})],moves:[],want:{lim:{three:[6,0,0]},stop:[]}},
 {id:'THREE-06',from:'ruling',where:'Ruling, December 23, 2026',quote:'A rookie contract issued in the NFL rookie season never counts, however the player was acquired.',math:'six veterans and a rookie claimed on waivers, given a three-year MYM: still six',team:[...many(6,id=>vet(id,[3,3,3])),vet('1',[7],{...CLAIMED,type:'Rookie-WW'})],moves:[mym('1',3)],want:{ok:[true],lim:{three:[6,0,0]},stop:[]}},

 // trades
 {id:'TRD-01',where:'§6.E4',quote:'Owner B could send up to 50% × $8K = $4K (based on Player Y)',math:'2027: 300,000 − 8,000 coming in + 4,000 received = 296,000. The other side: 300,000 − 10,000 − 4,000 = 286,000',team:[vet('1',[10,10]),vet('2',[8,8],{fid:'0002'})],moves:[swap(['1'],['2'],{cg:4000})],want:{ok:[true],room:[296000,300000,300000],partner:[286000,300000,300000]}},
 {id:'TRD-02',where:'§6.E4',quote:'So Owner B can send Owner A AT MOST $4K in cap money — NOT $5K.',math:'5,000 is over half of 8,000, even though the other player makes 10,000',team:[vet('1',[10,10]),vet('2',[8,8],{fid:'0002'})],moves:[swap(['1'],['2'],{cg:5000})],want:{ok:[false],why:/they can send is \$4,000/,room:[290000,300000,300000]}},
 {id:'TRD-03',where:'§6.E4',quote:'Owner A could send up to 50% × $10K = $5K (based on Player X)',math:'5,000 is exactly half: 300,000 − 8,000 − 5,000',team:[vet('1',[10,10]),vet('2',[8,8],{fid:'0002'})],moves:[swap(['1'],['2'],{cs:5000})],want:{ok:[true],room:[287000,300000,300000]}},
 {id:'TRD-04',where:'§6.E4',quote:'Owner A could send up to 50% × $10K = $5K (based on Player X)',math:'6,000 is over',team:[vet('1',[10,10]),vet('2',[8,8],{fid:'0002'})],moves:[swap(['1'],['2'],{cs:6000})],want:{ok:[false],why:/you can send is \$5,000/}},
 {id:'TRD-05',where:'§6.E1',quote:'max cap-money sent = 50% of the SUM of all traded-away player salaries',math:'half of 10,000 + 6,000 is 8,000: 300,000 − 8,000 − 8,000',team:[vet('1',[10,10]),vet('3',[6,6]),vet('2',[8,8],{fid:'0002'})],moves:[swap(['1','3'],['2'],{cs:8000})],want:{ok:[true],room:[284000,300000,300000]}},
 {id:'TRD-06',where:'§6.E1',quote:'Cannot send only money — must include at least one non-salary asset (player or pick).',math:'nothing but money goes out',team:[vet('1',[10,10]),vet('2',[8,8],{fid:'0002'})],moves:[swap([],['2'],{cs:1000})],want:{ok:[false],why:/player or a pick you send/}},
 {id:'TRD-07',where:'§1.A1',quote:'Pick is NOT tradeable (forces every team to make at least one IDP selection per year).',math:'round 6 stays home',team:[vet('2',[8,8],{fid:'0002'})],moves:[swap([],['2'],{po:['2027-6-0001']})],want:{ok:[false],why:/Round 6/}},
 {id:'TRD-08',where:'§6.E2',quote:'Contract goes with the player as-is. No re-negotiation at trade time.',math:'20,000 in 2027 and 30,000 in 2028 come over; the 10,000 player goes',team:[vet('1',[10,10]),vet('2',[10,20,30],{type:'Vet-FAA-BL',average:20000,fid:'0002'})],moves:[swap(['1'],['2'])],want:{ok:[true],room:[280000,270000,300000],lim:{loaded:[0,1,1]}}},
 {id:'TRD-09',where:'§1.A6',quote:'Expired rookies can be traded up to the extension deadline',math:'on the deadline day itself, May 20: allowed; 8,000 comes in',team:[rookie('1',[5]),vet('2',[8,8],{fid:'0002'})],moves:[swap(['1'],['2'])],o:{now:day('2027-05-20T20:00:00-04:00')},want:{ok:[true],room:[292000,300000,300000]}},
 {id:'TRD-10',where:'§1.A6',quote:'Expired rookies can be traded up to the extension deadline',math:'the day after, the trade doesn’t count',team:[rookie('1',[5]),vet('2',[8,8],{fid:'0002'})],moves:[swap(['1'],['2'])],o:{now:day('2027-05-21T08:00:00-04:00')},want:{ok:[false],why:/Player 1’s rookie contract is up\. The last day to trade the player was May 20, 2027/,room:[300000,300000,300000]}},
 {id:'TRD-11',where:'§1.A6',quote:'Expired rookies can be traded up to the extension deadline',math:'the same for one coming the other way',team:[vet('2',[8,8]),rookie('1',[5],{fid:'0002'})],moves:[swap(['2'],['1'])],o:{now:day('2027-05-21T08:00:00-04:00')},want:{ok:[false],why:/Player 1’s rookie contract is up/,room:[292000,300000,300000]}}
];

/** The rules don't settle these, so no case above decides them. Each needs a ruling before a golden case can be written. */
export const UNCLEAR=[
 'Whether the week a player was picked up counts as earned: §1.D1 counts it (5 of 13 weeks, $9,135), §6.C3 doesn’t (4 of 13, $11,058).',
 'What the 20% is measured on when a veteran’s two added years are uneven: the two years, or the whole contract.',
 'Whether a rookie contract can be restructured.',
 'When off-season restructures open, and which season’s three they use.',
 'Whether an even contract is still loaded after a restructure, and whether uneven later years make a contract loaded when the first year is the average.',
 'Whether extending a taxi player puts that player on the active roster at once.',
 'Whether a player can be extended twice before one season.',
 'Whether the last day of the 14-day mid-year window is day 14 or the same hour 14 days later (§1.C3’s example ends a day sooner).',
 'What a small multi-year deal costs when it is cut after the season and before the March roll-forward: the flat $1,000 or $0.',
 'Whether trades made in January count against the old season’s limits.',
 'Whether a two-year extension of a drafted rookie counts toward the six in the season it is signed.',
 'Whether taxi and injured reserve salary counts toward the half that limits traded salary.',
 'When the one-defender minimum on the taxi squad is checked.'
];
