// Tags by season. 2026 is the league's contract record, under the team that tagged each player. 2017 to 2025 come from the league's tag record
// (site/ccc/tag_submissions.json), which was made from Week 1 rosters: a player traded after he was tagged is under the team that had him in Week 1. One row of
// that file is there twice (2018) and is kept once. It has no row for 2019 or 2020 and misses some in 2017, 2021 and 2022: those are at the end, under the team that
// tagged each player. Pure.
export const TAG_SOURCE=Object.freeze({log:'From the league’s contract record, under the team that tagged him.',week1:'From the league’s tag record, made from Week 1 rosters, so a tagged player who was traded is under the team that had him then.',requests:'From the league’s tag requests and MFL’s auction results, under the team that tagged each player.',both:'From the league’s tag record, the tag requests and MFL’s auction results. A tagged player who was traded can be under the team that had him in Week 1.'});
const ROWS=[   // [season, team, player ID, name, position, tag salary]
 [2026, "0001", "15287", "Amon-Ra St. Brown", "WR", 51000],
 [2026, "0001", "15001", "Kamren Curl", "DB", 4000],
 [2026, "0003", "15253", "Travis Etienne", "RB", 19000],
 [2026, "0004", "13198", "Myles Garrett", "DL", 10000],
 [2026, "0005", "15256", "Javonte Williams", "RB", 30000],
 [2026, "0006", "15237", "Trevor Lawrence", "QB", 37000],
 [2026, "0006", "16241", "Devon Witherspoon", "DB", 3000],
 [2026, "0007", "13130", "Christian McCaffrey", "RB", 62000],
 [2026, "0009", "15762", "George Pickens", "WR", 51000],
 [2026, "0010", "12616", "Jacoby Brissett", "QB", 16000],
 [2025, "0001", "14777", "Joe Burrow", "QB", 46000],
 [2025, "0001", "15365", "Trevon Moehrig", "DB", 3000],
 [2025, "0002", "14802", "Jonathan Taylor", "RB", 38000],
 [2025, "0003", "14249", "Andrew Van Ginkel", "DL", 7000],
 [2025, "0005", "14073", "Josh Jacobs", "RB", 50000],
 [2025, "0006", "14893", "Zack Baun", "LB", 5000],
 [2025, "0006", "13700", "Harold Landry", "DL", 3000],
 [2025, "0008", "13593", "Lamar Jackson", "QB", 46000],
 [2025, "0009", "13589", "Josh Allen", "QB", 46000],
 [2025, "0010", "13604", "Saquon Barkley", "RB", 61000],
 [2024, "0001", "11150", "Geno Smith", "QB", 17000],
 [2024, "0001", "14225", "Maxx Crosby", "DL", 6000],
 [2024, "0001", "13737", "Jessie Bates", "DB", 5000],
 [2024, "0008", "14797", "D'Andre Swift", "RB", 23000],
 [2024, "0011", "13164", "Cooper Kupp", "WR", 46000],
 [2023, "0002", "12801", "Tyreek Hill", "WR", 51000],
 [2023, "0005", "12186", "Stefon Diggs", "WR", 58000],
 [2023, "0005", "13319", "Aaron Jones", "RB", 41000],
 [2023, "0006", "11675", "Davante Adams", "WR", 72000],
 [2023, "0007", "13404", "Austin Ekeler", "RB", 63000],
 [2023, "0007", "15850", "Jalen Pitre", "DB", 4000],
 [2023, "0010", "13189", "Evan Engram", "TE", 17000],
 [2023, "0010", "15452", "Talanoa Hufanga", "DB", 3000],
 [2022, "0001", "13214", "T.J. Watt", "LB", 11000],
 [2022, "0012", "13163", "Chris Godwin", "WR", 43000],
 [2021, "0004", "11671", "Mike Evans", "WR", 59000],
 [2021, "0005", "12164", "Mike Davis", "RB", 35000],
 [2021, "0006", "13404", "Austin Ekeler", "RB", 61000],
 [2021, "0010", "11232", "DeAndre Hopkins", "WR", 70000],
 [2018, "0002", "9925", "Jimmy Graham", "TE", 30000],
 [2018, "0005", "10261", "A.J. Green", "WR", 70000],
 [2018, "0005", "10700", "Kirk Cousins", "QB", 28000],
 [2018, "0007", "11757", "Aaron Donald", "DL", 7000],
 [2018, "0012", "9448", "LeSean McCoy", "RB", 55000],
 [2017, "0009", "12250", "Landon Collins", "DB", 5000],
 [2017, "0010", "9448", "LeSean McCoy", "RB", 54000],
 // Found on Dec 26, 2026, and missing from that file: each has the owner's own tag request and MFL's tag auction result, except 2017's, which is MFL's contract record.
 [2022, "0002", "13131", "Joe Mixon", "RB", 51000],
 [2022, "0001", "12151", "Melvin Gordon", "RB", 16000],
 [2022, "0001", "13198", "Myles Garrett", "DL", 11000],
 [2022, "0006", "13714", "Derwin James", "DB", 6000],
 [2022, "0006", "14171", "Brian Burns", "DL", 5000],
 [2021, "0006", "13403", "Younghoe Koo", "PK", 2000],
 [2021, "0005", "13832", "Jason Sanders", "PK", 2000],
 [2021, "0007", "14912", "Rodrigo Blankenship", "PK", 2000],
 [2020, "0010", "12151", "Melvin Gordon", "RB", 42000],
 [2020, "0007", "13404", "Austin Ekeler", "RB", 42000],
 [2020, "0008", "12447", "Raheem Mostert", "RB", 38000],
 [2020, "0007", "12620", "Dak Prescott", "QB", 15000],
 [2020, "0011", "13251", "Budda Baker", "DB", 12000],
 [2020, "0002", "13214", "T.J. Watt", "LB", 8000],
 [2019, "0008", "10271", "Julio Jones", "WR", 76000],
 [2019, "0010", "9662", "Julian Edelman", "WR", 54000],
 [2019, "0001", "11660", "Devonta Freeman", "RB", 34000],
 [2019, "0008", "10272", "J.J. Watt", "DL", 17000],
 [2019, "0005", "12788", "Blake Martinez", "LB", 10000],
 [2019, "0005", "12688", "DeForest Buckner", "DL", 9000],
 [2019, "0002", "9051", "Calais Campbell", "DL", 9000],
 [2017, "0007", "9902", "Rob Gronkowski", "TE", 61000]
];
const FIRST=2017,LAST=2026,LOGGED=2026;
const side=pos=>['QB','RB','WR','TE'].includes(pos)?'offense':'defense';
export const TAG_SEASONS=Object.freeze(Array.from({length:LAST-FIRST+1},(_,i)=>LAST-i));
/** -> {rows: [{season, franchiseId, playerId, name, position, side, salary}], source}, or null when nothing at all is on record for that season. */
export function tagsOf(season){
 const rows=ROWS.filter(r=>r[0]===season).map(([y,franchiseId,playerId,name,position,salary])=>({season:y,franchiseId,playerId,name,position,side:side(position),salary}));
 return rows.length?{rows,source:season>=LOGGED?TAG_SOURCE.log:[2019,2020].includes(season)?TAG_SOURCE.requests:[2017,2021,2022].includes(season)?TAG_SOURCE.both:TAG_SOURCE.week1}:null;
}
/** Every time one player was tagged, newest first. */
export const tagsOfPlayer=id=>ROWS.filter(r=>r[2]===String(id)).map(([season,franchiseId,,,,salary])=>({season,franchiseId,salary}));
