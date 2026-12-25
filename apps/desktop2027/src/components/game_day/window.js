// A Game Day window: the shared dialog with its title and Close on one line, as the approved boards draw it. On a phone it rises from the bottom.
import {openDialog} from '../dialog/dialog.js';
import {Button} from '../controls/controls.js';
/** Same call as openDialog. actions: what stands at the bottom; Close is always at the top right. */
export function openWindow({actions=[],...rest}){
 const w=openDialog({...rest,size:'small',actions});w.dialog.classList.add('gd-window');
 w.dialog.querySelector('.udlg-h').append(Button({label:'Close',onClick:()=>w.close('cancel')}));return w;
}
