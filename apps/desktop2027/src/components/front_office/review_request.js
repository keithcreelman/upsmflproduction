// A private request to have one posted ruling looked at again. It is written, checked and reviewed here; sending it is off until the league's server can keep it.
// Nothing written here is kept, on this device or anywhere else. A request never pauses or changes a penalty.
import {h} from '../../lib/dom.js';
import {openDialog} from '../dialog/dialog.js';
import {openAction} from '../kit/kit.js';
export const REVIEW_RULES=['Only you and the commissioner can see a request, its status and the decision.','It doesn’t pause or change the penalty by itself.','One open request for each ruling.'];
const MOST=2000;
/** What is wrong with a request before it can be reviewed, or null. request: {ruling, why, sure}. */
export function reviewProblem({ruling,why,sure}){
 if(!ruling)return 'Choose the ruling.';
 if(!why?.trim())return 'Say what should be looked at.';
 return sure?null:'Tick the box first.';
}
/** rulings: [{value, words}], or null when they can't be read. blocked: why this person can't ask, or null. */
export function openReviewRequest({rulings,blocked=null,opener}){
 const now={ruling:rulings?.length===1?rulings[0].value:'',why:'',more:'',sure:false},wrong=h('p',{class:'fo-warn',role:'alert'}),can=rulings?.length&&!blocked;
 const area=(id,label,key,hint)=>h('label',{class:'fo-field',for:id},label,h('textarea',{id,class:'field fo-area',rows:4,maxlength:MOST,'aria-describedby':hint?id+'-hint':null,on:{input:e=>{now[key]=e.target.value;}}}),hint?h('small',{id:id+'-hint',class:'muted'},hint):null);
 const body=h('div',{class:'fo-request'},
  blocked?h('p',null,h('strong',null,blocked)):null,
  rulings?.length?h('label',{class:'fo-field',for:'fo-review-which'},'Which ruling',h('select',{id:'fo-review-which',class:'field',on:{change:e=>{now.ruling=e.target.value;}}},rulings.length>1?h('option',{value:''},'Choose one'):null,rulings.map(r=>h('option',{value:r.value},r.words))))
   :h('p',null,h('strong',null,rulings?'No ruling has been posted against your lineups this season, so there is nothing to ask about.':'Your posted rulings can’t be read here yet, so none can be chosen.')),
  area('fo-review-why','What should be looked at','why'),area('fo-review-more','Anything that supports it (optional)','more','Text and links only.'),
  h('ul',{class:'fo-rulings'},REVIEW_RULES.map(t=>h('li',null,t))),
  h('label',{class:'fo-sure'},h('input',{type:'checkbox',id:'fo-review-sure',on:{change:e=>{now.sure=e.target.checked;}}}),' I understand this doesn’t pause or change the penalty.'),wrong);
 const dlg=openDialog({title:'Ask for a review',returnFocus:opener,body,actions:[{label:'Cancel',reason:'cancel'},{label:'Review request',variant:'pri',keepOpen:true,onClick:()=>{
  const why=reviewProblem(now);wrong.textContent=why??'';if(why)return;
  dlg.close('go');
  openAction({title:'Ask for a review',confirm:'Send request',opener,run:async()=>({outcome:'sending_off',message:'Your request wasn’t kept. If you need a ruling looked at now, message the commissioner.'}),
   review:[h('ul',{class:'kit-lines'},[rulings.find(r=>r.value===now.ruling).words,'What should be looked at: '+now.why.trim(),now.more.trim()?'Supporting information: '+now.more.trim():'No supporting information.',...REVIEW_RULES].map(t=>h('li',null,t))),h('p',{class:'muted'},'Sending is switched off in this version, so the last step changes nothing.')]});
 }}]});
 if(!can){const b=[...dlg.dialog.querySelectorAll('.udlg-f button')].at(-1);b.disabled=true;}
 return dlg;
}
