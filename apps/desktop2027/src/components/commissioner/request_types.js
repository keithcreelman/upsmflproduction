// Every kind of off-season request an owner could make, and whether it is taken here. None is: the commissioner opens each kind separately, and none has been
// opened. A closing day is read from the league calendar; "Not decided" is what the league's rules say today, not a gap this site may fill.
export const REQUEST_TYPES=Object.freeze([
 {id:'tag',name:'Franchise tag',closes:'ups_tag_deadline',opening:'Not opened for this kind'},{id:'untag',name:'Take back a tag',closes:'ups_tag_deadline',opening:'Not opened for this kind'},
 {id:'rookie_extension',name:'Extend an expiring rookie',closes:'ups_tag_deadline',opening:'Open on the current site, not here'},{id:'veteran_extension',name:'Extend a veteran',closes:'ups_contract_deadline',opening:'Not decided'},
 {id:'restructure',name:'Restructure',closes:'ups_contract_deadline',opening:'Not decided: two dates are written'},{id:'rookie_option',name:'Rookie option',closes:'ups_contract_deadline',opening:'Not decided'}].map(t=>Object.freeze({...t,on:false})));
/** An owner's ordinary moves never wait for approval. This is the one exception the league's rules name. */
export const EXCEPTIONS=Object.freeze([Object.freeze({id:'retired',name:'Cut a retired player with no charge',why:'The commissioner confirms the retirement first: an official announcement or a credible report. An injury doesn’t count.'})]);
