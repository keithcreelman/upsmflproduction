// One way to round a worked-out figure for the page: an exact half goes away from zero, up or down alike, so 7.45 reads 7.5 and −1.85 reads −1.9.
// UPS points are whole tenths, so an average or a change between two averages is a fraction with a small bottom. Computers hold it a hair under or over;
// the hair is far smaller than the gap to the next possible value, so adding it back never moves a figure that isn't an exact half.
// The change is rounded once, from the full figures. Rounding the two averages first and then their difference would move some changes by a tenth.
const HAIR=1e-9;
/** The rounded number. digits: places after the point. */
export function halfUp(v,digits=1){const by=10**digits,size=Math.floor(Math.abs(v)*by+0.5+HAIR)/by;return v<0&&size?-size:size;}
/** The rounded number as text, with its zero: "7.0". */
export const halfUpText=(v,digits=1)=>halfUp(v,digits).toFixed(digits);
/** A change with its sign. One that rounds to nothing has none. */
export const changeText=(v,digits=1)=>{const r=halfUp(v,digits);return (r>0?'+':r<0?'−':'')+Math.abs(r).toFixed(digits);};
