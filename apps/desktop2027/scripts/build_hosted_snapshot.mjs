#!/usr/bin/env node
// Separate private candidate path, deliberately incapable of uploading anything.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkedInputs,readPinnedProjection,readPinnedArticles,privateTemp,assertPrivateCandidate,buildCandidate,verifyCandidate,candidateServer} from './lib/hosted_snapshot.mjs';
import {everyFile,heldMarks,refuseHeld} from './lib/held_names.mjs';
import {readRooms} from './lib/live_rooms_snapshot.mjs';
import {readPlayoffHistory} from './lib/playoffs_history_snapshot.mjs';
import {readDraftBook} from './lib/draft_book_snapshot.mjs';
import {readCallups} from './lib/taxi_callups.mjs';
import {readContractHistory} from './lib/contract_history_snapshot.mjs';
import {readExpectedPoints,statusLine} from './lib/expected_points_snapshot.mjs';
import {readStatistics} from './lib/statistics_snapshot.mjs';
import {readPrimeReplay} from './lib/prime_replay_snapshot.mjs';
import {readLeagueHistory} from './lib/league_history_snapshot.mjs';
import {readOwnerNames} from './lib/owner_names_snapshot.mjs';
// League › History names past and present owners. That file stays out of every hosted build: a signed-in league member's page gets the names from the site's own
// server instead (owner_names_snapshot.mjs), and everyone else sees champions by team name.
export const LEAGUE_HISTORY_NAMES_APPROVED=false;
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
let created;
try{
 const args=process.argv.slice(2);
 if(args.length&&!(args.length===2&&['--verify','--preview'].includes(args[0])))throw Error('Use no arguments to build or --verify <private candidate folder> to compare every byte, or --preview <folder> to view locally. No upload option.');
 const options=checkedInputs(ROOT);
 const snapshot=readPinnedProjection(ROOT);options.articles=readPinnedArticles(ROOT,snapshot);options.history=readPlayoffHistory(ROOT);options.draftBook=readDraftBook(ROOT);options.statistics=readStatistics(ROOT);options.primeReplay=readPrimeReplay();options.rooms=readRooms(ROOT);options.callups=readCallups(process.env.UPS_CALLUP_HISTORY);options.contractHistory=readContractHistory(process.env.UPS_CONTRACT_HISTORY);options.expectedPoints=readExpectedPoints(process.env.UPS_EXPECTED_POINTS);options.ownerNames=readOwnerNames(ROOT);if(LEAGUE_HISTORY_NAMES_APPROVED)options.leagueHistory=readLeagueHistory(ROOT);
 const dir=args.length?assertPrivateCandidate(args[1],options.repo):(created=privateTemp(options.repo));
 if(!args.length)buildCandidate(ROOT,dir,snapshot,options);
 const {stamp,manifestSha256}=verifyCandidate(ROOT,dir,snapshot,options);
 const looked=refuseHeld(everyFile(dir),heldMarks(ROOT));   // a team name that waits for the commissioner, in any file: the build isn't finished
 console.log('PRIVATE CANDIDATE ONLY — nothing uploaded.\nTeam names that wait: in none of '+looked+' files\nFolder: '+dir+'\nBuild: '+stamp.buildId+'\nContent digest: '+stamp.digest+'\nExact manifest SHA-256: '+manifestSha256+'\nSnapshot module SHA-256: '+stamp.snapshotSha256+'\nUPS Center issues SHA-256: '+stamp.articlesSha256+'\nPast playoffs SHA-256: '+stamp.historySha256+'\nPast drafts SHA-256: '+stamp.draftBookSha256+'\nStatistics SHA-256: '+stamp.statisticsSha256+'\nPrime Time replay SHA-256: '+stamp.primeReplaySha256+'\nPast seasons SHA-256: '+stamp.leagueHistorySha256+'\n2026 replay SHA-256: '+stamp.roomsSha256+'\nExpected points SHA-256: '+stamp.expectedPointsSha256+'\nExpected points status: '+statusLine(options.expectedPoints)+'\nSource date: '+stamp.sourceDate+'\nAll candidate bytes match reconstruction. Separate deployment approval required.');
 if(args[0]==='--preview'){
  const server=candidateServer(dir);
  server.on('error',e=>{console.error('Candidate preview:',e.message);process.exitCode=1;});
  server.listen(8832,'127.0.0.1',()=>console.log('Exact candidate, loopback only: http://127.0.0.1:8832/#/home (Ctrl-C to stop).'));
 }
}catch(e){if(created)fs.rmSync(created,{recursive:true,force:true});console.error('Candidate not ready: '+String(e.message).split('\n')[0]);process.exitCode=1;}
