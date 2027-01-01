// The league already works out clinching and elimination in one place: site/shared/standings_clinch.js, checked against every way small seasons can end
// (tests/standings_clinch_backtest.test.mjs). This makes src/components/standings/clinch_core.js from it, so the rule isn't written a second time.
//
//   node scripts/lib/clinch_copy.mjs            write the copy
//   node scripts/lib/clinch_copy.mjs --check    exit 1 if it is out of date
//
// Only comments are taken out, and it is wrapped as a module. Nothing else may differ.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
export const CLINCH_SOURCE=path.resolve(here,'../../../../site/shared/standings_clinch.js'),CLINCH_FILE=path.resolve(here,'../../src/components/standings/clinch_core.js');
export function clinchModule(source){
 const code=source.replace(/\/\*[\s\S]*?\*\//g,'').split('\n').map(l=>l.replace(/(^|\s)\/\/.*$/,'').trimEnd()).filter(Boolean).join('\n');
 if(/['"`][^'"`\n]*\/[/*]/.test(code))throw new Error('Clinching: a string in the source looks like a comment, so read it before copying.');
 return '// COPY, do not edit: site/shared/standings_clinch.js without its comments. Made by scripts/lib/clinch_copy.mjs.\n// source sha256 '+crypto.createHash('sha256').update(source).digest('hex')+'\nconst window = {}, module = { exports: {} };\n'+code+'\nexport const analyze = module.exports.analyze;\n';
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const text=clinchModule(fs.readFileSync(CLINCH_SOURCE,'utf8'));
 if(process.argv.includes('--check')){if(fs.readFileSync(CLINCH_FILE,'utf8')!==text){console.error('clinch_core.js is out of date. Run: node scripts/lib/clinch_copy.mjs');process.exit(1);}console.log('The clinching copy is up to date.');}
 else{fs.writeFileSync(CLINCH_FILE,text);console.log('Wrote src/components/standings/clinch_core.js');}
}
