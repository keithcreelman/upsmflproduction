// Pull the REAL source text of a function or const out of a site file, so a test can run the code that ships
// rather than a copy. Brace matching ignores braces inside strings and comments well enough for these files.
import fs from 'fs';

export function sliceBlock(src, startIdx) {
  let i = src.indexOf('{', startIdx), depth = 0, q = null, lc = false, bc = false;
  for (; i < src.length; i++) {
    const c = src[i], n = src[i + 1];
    if (lc) { if (c === '\n') lc = false; continue; }
    if (bc) { if (c === '*' && n === '/') { bc = false; i++; } continue; }
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '/' && n === '/') { lc = true; continue; }
    if (c === '/' && n === '*') { bc = true; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return src.slice(startIdx, i + 1); }
  }
  throw new Error('unbalanced block');
}

export function extractFunction(path, name) {
  const src = fs.readFileSync(path, 'utf8');
  const m = new RegExp('\\n\\s*(?:async\\s+)?function\\s+' + name + '\\s*\\(').exec(src);
  if (!m) throw new Error(name + ' not found in ' + path);
  return sliceBlock(src, m.index + 1);
}

// `const NAME = { ... };` or `var NAME = { ... };`
export function extractConstObject(path, name) {
  const src = fs.readFileSync(path, 'utf8');
  const m = new RegExp('\\n\\s*(?:const|var)\\s+' + name + '\\s*=\\s*\\{').exec(src);
  if (!m) throw new Error(name + ' not found in ' + path);
  const decl = sliceBlock(src, m.index + 1);
  return decl + ';';
}
