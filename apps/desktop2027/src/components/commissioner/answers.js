// What the league server can tell the commissioner, read strictly from the shapes its own code sends. This site's door offers none of these yet, so every one
// answers "not connected" until a source is given. A list that couldn't be read whole is never shown as "none".
// Only what a page draws is taken. Discord names and addresses, owners' private questions about a vote and anything unexpected stay out.
import {isCommissioner,forgetWith} from './access.js';
const list=v=>{if(!Array.isArray(v))throw Error('not a list');return v;},text=v=>typeof v==='string'?v:v===null||v===undefined?'':String(v),num=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
const team=v=>{const t=text(v).padStart(4,'0');if(!/^\d{4}$/.test(t))throw Error('no team');return t;},time=v=>{const t=typeof v==='number'?v*1000:Date.parse(v);return Number.isFinite(t)?t:null;};
const sure=b=>{if(!b||typeof b!=='object'||b.ok===false&&!Array.isArray(b.items))throw Error('no answer');return b;};
const terms=o=>o&&typeof o==='object'?{salary:num(o.salary),years:num(o.contract_year),status:text(o.contract_status),info:text(o.contract_info)}:null;
/** name -> {path, what, fields, read(body)}. read gives {data, whole}; whole false: part of it couldn't be read, so an empty list means nothing. */
export const ANSWERS=Object.freeze({
 submissions:{path:'/admin/contract-submissions',what:'contract moves owners made',fields:'submissions[] table, id, kind, player_id, player_name, franchise_id, source, submitted_at_utc, prior, new, revertable, voided_at_utc; held_requests[] or held_requests_error; commish_entries[] or commish_entries_error',
  read:b=>{sure(b);const held=b.held_requests_error||!Array.isArray(b.held_requests)?null:b.held_requests,entries=b.commish_entries_error||!Array.isArray(b.commish_entries)?null:b.commish_entries;return {whole:held!==null&&entries!==null,data:{
   moves:list(b.submissions).map(r=>({key:text(r.table)+':'+text(r.id),kind:text(r.kind),playerId:text(r.player_id),name:text(r.player_name),team:team(r.franchise_id),at:time(r.submitted_at_utc),before:terms(r.prior),after:terms(r.new),canUndo:r.revertable===true,undone:!!r.voided_at_utc})),
   held:held?.map(r=>({key:text(r.kind)+':'+text(r.player_id),playerId:text(r.player_id),name:text(r.player_name),kind:text(r.kind),team:team(r.franchise_id),at:time(r.received_at_utc)}))??null,
   entries:entries?.map(r=>({name:text(r.player_name),team:team(r.franchise_id),passed:list(r.waived??[]).map(w=>text(w.rule)),reason:text(r.reason),at:time(r.recorded_at_utc)}))??null}};}},
 charges:{path:'/admin/salary-adjustments/unresolved',what:'charges MFL hasn’t settled',fields:'items[] kind_label, charge_id, franchise_id, label, season, recorded_season, amount, amount_now, voided, sent_at, state, state_label, note; errors[]; lists_unread[]; ok (false when a list is missing)',
  read:b=>{sure(b);return {whole:b.ok===true&&!list(b.errors??[]).length&&!list(b.lists_unread??[]).length,data:list(b.items).map(r=>({key:text(r.charge_id),kind:text(r.kind_label),team:team(r.franchise_id),label:text(r.label),season:num(Number(r.season)),amount:num(r.amount),now:num(r.amount_now),state:text(r.state),word:CHARGE_WORDS[text(r.state)]??'Not confirmed',note:text(r.note),at:time(r.sent_at)}))};}},
 nominations:{path:'/admin/auction/nom-compliance',what:'your nomination rulings and fines',fields:'days[] fid, et_day, noms_used, noms_required, total_deficit, voided, void_reason, penalties[] (applies_to_season, amount_k, offense_no, posted_to_mfl, voided); fine_schedule_k; penalties_armed',
  read:b=>{sure(b);return {whole:true,data:{fines:b.penalties_armed===true?'on':b.penalties_armed===false?'off':null,days:list(b.days).map(d=>({key:team(d.fid)+':'+text(d.et_day),team:team(d.fid),day:text(d.et_day),made:num(Number(d.noms_used)),needed:num(Number(d.noms_required)),excused:Number(d.voided)===1,reason:text(d.void_reason),
   fines:list(d.penalties??[]).filter(p=>!p.voided).map(p=>({season:num(Number(p.applies_to_season)),amount:num(Number(p.amount_k))===null?null:Number(p.amount_k)*1000,posted:Number(p.posted_to_mfl)===1}))}))}};}},
 lineups:{path:'/admin/lineup/cases',what:'lineup cases',fields:'cases[] fid, week, reasons_json, needs_review, voided, void_reason, ruling, status, hold_reason, sanction_status, penalty_stage, preview_offense_no',
  read:b=>{sure(b);return {whole:true,data:list(b.cases).map(c=>({key:team(c.fid)+':w'+c.week,team:team(c.fid),week:num(Number(c.week)),excused:Number(c.voided)===1,ruled:text(c.ruling),status:text(c.status),held:text(c.hold_reason),stage:text(c.penalty_stage),nth:num(Number(c.preview_offense_no))}))};}},
 votes:{path:'/admin/rule-proposals',what:'rule votes',fields:'proposals[] proposal_id, round_status, title, tldr, category, voting_deadline_utc, final_outcome, test_only, yes, no, abstain. Not qa_log: those are owners’ private questions',
  read:b=>{sure(b);return {whole:true,data:list(b.proposals).filter(p=>!p.test_only).map(p=>{const open=!p.final_outcome;return {key:text(p.proposal_id),title:text(p.title),short:text(p.tldr),closes:time(p.voting_deadline_utc),open,result:open?null:text(p.final_outcome),counts:open?null:{yes:num(p.yes),no:num(p.no),abstain:num(p.abstain)}};})};}},
 health:{path:'/admin/health-summary',what:'the league server’s health',fields:'heartbeats{name: last_ts, age_sec, status}; flags[] key, label, value, unknown; flags_readable; calendar_updated_at; errors[]',
  read:b=>{sure(b);const errors=list(b.errors??[]);return {whole:b.flags_readable!==false&&!errors.length,data:{jobs:Object.entries(b.heartbeats??{}).map(([key,v])=>({key,name:JOBS[key]??key.replace(/_/g,' '),at:time(v?.last_ts),status:text(v?.status)})),flags:list(b.flags??[]).map(f=>({key:text(f.key),name:text(f.label)||text(f.key),on:f.unknown===false&&typeof f.value==='boolean'?f.value:null}))}};}},
 settings:{path:'/admin/config-health',what:'the league server’s settings',fields:'checked, present_count, missing[] key, category, silent_fallback (names only, never a value)',
  read:b=>{sure(b);return {whole:true,data:{checked:num(b.checked),missing:list(b.missing).map(m=>({key:text(m.key),group:text(m.category)}))}};}}});
export const CHARGE_WORDS=Object.freeze({outcome_unknown:'Not confirmed',sending_now:'Sending',mfl_refused:'MFL said no',refused_due:'MFL said no, still owed',posted_missing:'Posted, then missing from MFL',on_other_season:'On another season',possible:'May already be on MFL',changed_on_mfl:'Changed on MFL'});
const JOBS={auction_poll:'Auction watch',trade_roast:'Trade posts',cron_cf:'Scheduled jobs',fa_report_morning:'Morning free agent report',fa_report_evening:'Evening free agent report',trade_sentinel:'Trade watch'};
let source=null,kept=new Map();
/** f(name, path) -> Promise of {status, body}. null: this copy can't ask. */
export function useAnswers(f){source=f;kept=new Map();}
forgetWith(()=>{kept=new Map();});
export const answersConnected=()=>source!==null;
const none=Object.freeze({state:'not_connected',data:null,whole:false});
/** What is known now, without asking. */
export const answer=name=>!isCommissioner()?none:source?kept.get(name)??Object.freeze({state:'loading',data:null,whole:false}):none;
/** Asks for everything once. The answer to a question asked before a sign-out is thrown away. */
export async function askAll(){
 if(!source||!isCommissioner())return false;const mine=kept,from=source;
 const got=await Promise.all(Object.entries(ANSWERS).map(async([name,a])=>{
  try{const r=await from(name,a.path);if(r?.status!==200)return [name,{state:r?.status===401||r?.status===403?'refused':'failed',data:null,whole:false}];return [name,{state:'ready',...a.read(r.body)}];}catch{return [name,{state:'failed',data:null,whole:false}];}}));
 if(mine!==kept||!isCommissioner())return false;
 for(const [name,v] of got)kept.set(name,Object.freeze(v));return true;
}
