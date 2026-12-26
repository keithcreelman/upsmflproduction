// The league's reviewed list of 31 cut charges whose MFL entry carries no player ID. Frozen: copied row for row from
// apps/mobile2027/src/lib/reviewed_names.js at commit 6180ab9d. A name is used only when the source token, the team, the season AND the amount
// all match, so a new charge never inherits a name. The token is never shown. [token, team, season, amount, player ID, name, day he was cut]
const ROWS=[
 ["adddrop2025_114.1", "0010", 2026, 1000, "13713", "Fitzpatrick, Minkah", "2025-08-13"],
 ["adddrop2025_129.1", "0009", 2026, 1000, "13668", "Chark, D.J.", "2025-08-17"],
 ["adddrop2025_141.2", "0007", 2026, 3500, "16152", "Richardson, Anthony", "2025-08-23"],
 ["adddrop2025_192.2", "0006", 2026, 1000, "16693", "Sweat, T'Vondre", "2025-09-12"],
 ["adddrop2025_231.2", "0001", 2026, 1000, "14210", "Pratt, Germaine", "2025-09-25"],
 ["adddrop2025_266.2", "0001", 2026, 1000, "17097", "Felton, Tai", "2025-10-02"],
 ["adddrop2025_276.2", "0002", 2026, 4000, "14322", "Edwards, T.J.", "2025-10-02"],
 ["adddrop2025_298.2", "0010", 2026, 1000, "17105", "Helm, Gunnar", "2025-10-04"],
 ["adddrop2025_333.2", "0006", 2026, 2500, "17054", "Martinez, Damien", "2025-10-11"],
 ["adddrop2025_336.1", "0001", 2026, 6300, "14358", "Browning, Jake", "2025-10-12"],
 ["adddrop2025_364.2", "0007", 2026, 1000, "14303", "Elliss, Kaden", "2025-10-16"],
 ["adddrop2025_369.2", "0008", 2026, 1000, "15337", "Gray, Noah", "2025-10-17"],
 ["adddrop2025_370.2", "0008", 2026, 1000, "13737", "Bates, Jessie", "2025-10-17"],
 ["adddrop2025_371.2", "0008", 2026, 1000, "14153", "Allen, Zach", "2025-10-17"],
 ["adddrop2025_380.1", "0007", 2026, 4000, "16262", "White, Keion", "2025-10-18"],
 ["adddrop2025_382.1", "0003", 2026, 2000, "16688", "Guerendo, Isaac", "2025-10-19"],
 ["adddrop2025_391.2", "0003", 2026, 2000, "16643", "Sanders, Ja'Tavion", "2025-10-19"],
 ["adddrop2025_399.2", "0005", 2026, 2500, "13837", "Franklin, Zaire", "2025-10-23"],
 ["adddrop2025_425.2", "0001", 2026, 750, "13681", "Chubb, Bradley", "2025-10-25"],
 ["adddrop2025_426.2", "0010", 2026, 1000, "17269", "Chism, Efton", "2025-10-25"],
 ["adddrop2025_427.2", "0010", 2026, 2000, "15806", "Thibodeaux, Kayvon", "2025-10-25"],
 ["adddrop2025_490.1", "0012", 2026, 3000, "12187", "Lockett, Tyler", "2025-11-04"],
 ["adddrop2025_549.2", "0004", 2026, 1000, "16679", "Nubin, Tyler", "2025-11-16"],
 ["adddrop2025_594.1", "0005", 2026, 3250, "15254", "Harris, Najee", "2025-11-26"],
 ["adddrop2025_595.1", "0001", 2026, 2500, "13189", "Engram, Evan", "2025-11-27"],
 ["adddrop2025_596.2", "0005", 2026, 1000, "14909", "Winfield, Antoine", "2025-11-27"],
 ["adddrop2025_634.1", "0012", 2026, 3500, "12140", "Winston, Jameis", "2025-12-04"],
 ["adddrop2025_651.2", "0001", 2026, 1000, "14882", "Greenard, Jonathan", "2025-12-11"],
 ["adddrop2025_657.2", "0008", 2026, 2450, "16215", "Musgrave, Luke", "2025-12-11"],
 ["adddrop2025_692.2", "0005", 2026, 2800, "13189", "Engram, Evan", "2025-12-20"],
 ["adddrop2025_698.1", "0011", 2026, 2100, "15240", "Lance, Trey", "2025-12-21"]
];
const BY=new Map(ROWS.map(([token,team,season,amount,id,name,cutDate])=>[[token,team,season,amount].join('|'),Object.freeze({id,name,cutDate})]));
export const REVIEWED_COUNT=ROWS.length;
export function reviewedName(token,team,season,amount){
 if(typeof token!=='string'||typeof team!=='string'||typeof season!=='number'||typeof amount!=='number')return null;
 return BY.get([token,team,season,amount].join('|'))??null;
}
