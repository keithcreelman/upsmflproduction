// Only exact, preflighted exports from the private return package. Never extract the ZIP wholesale or publish its notes/references.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {sha256} from './dist_manifest.mjs';
import {REVIEW_ASSETS} from '../../src/data/identity_review.js';
export const REVIEW_PACKAGE_SHA = 'eeaad9803999a77f0b2c09b3cd267261d1265e7157e8160b56ae8700b58547be';
export const reviewFiles = Object.keys(REVIEW_ASSETS);
export function stageReview(dist,zip) {
 if(sha256(readFileSync(zip))!==REVIEW_PACKAGE_SHA) throw new Error('Identity review ZIP does not match the frozen return package.');
 for(const [dest,asset] of Object.entries(REVIEW_ASSETS)){
  const b=execFileSync('unzip',['-p',zip,asset.entry],{maxBuffer:4*1024*1024});
  if(b.length!==asset.bytes||sha256(b)!==asset.sha256)throw new Error('Identity export mismatch: '+dest);
  const out=join(dist,dest);mkdirSync(dirname(out),{recursive:true});writeFileSync(out,b);
 }
}
export function reviewMatches(files,read) {
 const actual=files.filter(f=>f.startsWith('identity/'));
 return actual.length===reviewFiles.length && reviewFiles.every(f=>actual.includes(f)&&sha256(read(f))===REVIEW_ASSETS[f].sha256);
}
