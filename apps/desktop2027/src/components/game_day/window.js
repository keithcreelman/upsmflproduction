// A Game Day window: the shared dialog with its title and Close on one line, as the approved boards draw it. On a phone it rises from the bottom.
import {openDialog} from '../dialog/dialog.js';
import {Button} from '../controls/controls.js';
/** Same call as openDialog. actions: what stands at the bottom; Close is always at the top right. */
export function openWindow({actions=[],...rest}){
 const w=openDialog({...rest,size:'small',actions});w.dialog.classList.add('gd-window');
 w.dialog.querySelector('.udlg-h').append(Button({label:'Close',onClick:()=>w.close('cancel')}));
 // on a phone the title and the actions stay put and what's between them scrolls: by keyboard too, when nothing in it takes focus
 const body=w.dialog.querySelector('.udlg-b'),reach=()=>body.scrollHeight>body.clientHeight+1&&!body.querySelector('a[href],button,input,select,summary')?body.setAttribute('tabindex','0'):body.removeAttribute('tabindex');
 new ResizeObserver(reach).observe(body);return w;
}
