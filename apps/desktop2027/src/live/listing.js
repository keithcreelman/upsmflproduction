// How MFL's word for a player's status is read: the one place. Case, spaces and punctuation don't count, as in the league server's own check.
const STARTS = [['OUT', 'Out'], ['DOUBT', 'Doubtful'], ['QUEST', 'Questionable'], ['SUSP', 'Suspended'], ['HOLDOUT', 'Holdout'], ['RETIRED', 'RETIRED']], IR = /^(?:IR|INJUREDRESERVE)(R|PUP|NFI)?/;
/** 'Out', 'Doubtful', 'Questionable', 'IR', 'IR-R', 'IR-PUP', 'IR-NFI', 'Suspended', 'Holdout' or 'RETIRED'. Any other word stays as MFL wrote it, and none is null. */
export function listingOf(raw) {
  const said = String(raw ?? '').trim(), letters = said.toUpperCase().replace(/[^A-Z]/g, ''); if (!said) return null;
  const ir = IR.exec(letters); if (ir) return ir[1] ? `IR-${ir[1]}` : 'IR';
  return STARTS.find(([start]) => letters.startsWith(start))?.[1] ?? said;
}
