// Files an owner saves from a table or brings back: plain CSV text both ways. Pure data, no page code.
// Text a spreadsheet could run as a formula is saved with an apostrophe in front, which a spreadsheet shows as plain text, and read back without it.
const RISKY=/^[=+\-@\t\r]/;
export const isFormula=v=>typeof v==='string'&&RISKY.test(v);
/** One CSV field. */
export const csvCell=v=>{if(v===null||v===undefined)return '';if(typeof v==='number')return String(v);const t=isFormula(v)?"'"+v:String(v);return /[",\r\n]/.test(t)?'"'+t.replaceAll('"','""')+'"':t;};
/** Rows of fields as one file. It starts with a byte order mark so a spreadsheet reads accents. */
export const csvText=rows=>'\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';
/** The fields of a CSV file: [[…], …]. A quoted field may hold commas, quotes and line breaks. null when a quote is never closed. */
export function parseCsv(text){
 const rows=[[]];let field='',quoted=false;const s=String(text).replace(/^\ufeff/,''),end=()=>{rows.at(-1).push(/^'[=+\-@\t\r]/.test(field)?field.slice(1):field);field='';};
 for(let i=0;i<s.length;i++){
  const c=s[i];
  if(quoted){if(c!=='"')field+=c;else if(s[i+1]==='"'){field+='"';i++;}else quoted=false;}
  else if(c==='"'&&!field)quoted=true;
  else if(c===',')end();
  else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;end();rows.push([]);}
  else field+=c;
 }
 if(quoted)return null;
 if(field||rows.at(-1).length)end();
 return rows.filter(r=>r.some(v=>v!==''));
}
