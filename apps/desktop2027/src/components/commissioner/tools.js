// Every tool the commissioner has today and where it is now. [tool, section, where it stands: here | off | server | current].
//   here: works in full      off: built, and its last step is switched off      server: built, waiting for the league server's answer      current: stays on the current site
export const TOOLS=Object.freeze([
 ['Scheduled jobs: did each one run','System health','server'],['On and off switches','System health','server'],['Discord channel choices','Communications','current'],['MFL settings review','League administration','current'],
 ['League calendar: set, preview and push','League administration','off'],['View a team as its owner','League administration','off'],['Contract moves owners made, and undoing one','Transactions and repairs','server'],['Requests held for you','Transactions and repairs','server'],
 ['Entries that passed over a check','Audit history','server'],['Correct a contract','Transactions and repairs','off'],['Charges MFL hasn’t settled','Transactions and repairs','server'],['Add or reverse a charge','Transactions and repairs','off'],
 ['Cut a retired player with no charge','Transactions and repairs','off'],['Trade review queue','Transactions and repairs','current'],['Repair or cancel a three-team trade','Transactions and repairs','off'],
 ['Rookie Draft: go live, enter a pick for a team, undo a pick','Seasonal events','off'],['Rookie Draft: move a pick, Round 6 drawing','Seasonal events','off'],['Auction: watch every open auction','Seasonal events','here'],['Auction War Room: your own research','Seasonal events','current'],
 ['Missed nominations: excuse or restore','Rules and compliance','off'],['Lineup cases','Rules and compliance','server'],['Rule votes: open, close, record a result','Rules and compliance','off'],['League posts and owner messages','Communications','off'],['Bug report triage','Communications','current'],
 ['Season tools run from the command line','League administration','current']].map(([tool,section,state])=>Object.freeze({tool,section,state})));
export const STANDS=Object.freeze({here:'Here',off:'Here. Sending is off',server:'Here. Waiting for the league server',current:'On the current site'});
