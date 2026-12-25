// What a server log may say about private data: its layout, never its contents. Every run of digits becomes N and every run of letters becomes A, so
// "13116_4000_12345," reads "N_N_N,": enough to see a format nobody has met, with no player, amount or name in it.
const OWN_WORD = /^[A-Za-z_$][A-Za-z_$]*$/;   // a field name; anything with a digit in it could be a player, a team or an amount
export function shapeOnly(value, depth = 0) {
  if (value === null || value === undefined) return value === null ? "null" : "nothing";
  if (typeof value === "string") return value.slice(0, 200).replace(/\p{L}+|\p{N}+/gu, (run) => (/\p{N}/u.test(run) ? "N" : "A"));
  if (typeof value !== "object") return typeof value;
  if (depth >= 8) return "deeper";
  if (Array.isArray(value)) return { list: value.length, first: value.slice(0, 3).map((v) => shapeOnly(v, depth + 1)) };
  const out = {};
  for (const [k, v] of Object.entries(value).slice(0, 40)) { let name = OWN_WORD.test(k) ? k : "#"; while (name in out) name += "'"; out[name] = shapeOnly(v, depth + 1); }
  return out;
}
