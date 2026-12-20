// Where the private records live (outside this repository). Overridable for tests. Nothing here is read from or written to the repo.
import { join } from 'node:path';
import { homedir } from 'node:os';
export const PROJECT = 'ups-desktop2-test';
export const privateDir = (env = process.env) => env.UPS_DESKTOP2_PRIVATE_DIR || join(homedir(), 'Code/MFL/ups3_research_private/gate1c/ds');
export const logPath = (env) => join(privateDir(env), 'deploy_log.md');
export const archiveDir = (env) => join(privateDir(env), 'builds');            // last 10 built folders, by commit, for rollback
export const notesDir = (env) => join(privateDir(env), 'release_notes');       // every earlier release note, carried into each new build
export const authorizationPath = (env) => join(privateDir(env), 'a2_standing_authorization.json');
export const tokenDeclarationPath = (env = process.env) => env.UPS_DESKTOP2_TOKEN_DECLARATION || join(homedir(), '.config/ups-desktop2-test/token_declaration.json');
