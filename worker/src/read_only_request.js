// read_only_request.js — what code may reach over the network while a read-only request (GET /api/read/*) is running.
//
// A read already runs on a SELECT-only database handle with no other bindings (desktop_reads.js). That leaves two ways out that every
// file can use without being handed anything: the global fetch, and the edge cache. Both are fenced here, for that request only:
//   • fetch: GET or HEAD to MFL's export and csetup addresses. Anything else throws, and the read then answers "unavailable" even if the
//     code that tried it swallowed the error. Another public answer of this Worker is asked in-process (subRequest), inside this same
//     fence; a network call to our own address would run outside it, so that is refused too.
//   • caches: put and delete do nothing.
// The fence follows the request through every await and waitUntil (AsyncLocalStorage; compatibility flag nodejs_als). Requests that
// aren't reads pass straight through to the fetch and cache they always had.
import { AsyncLocalStorage } from "node:async_hooks";

const running = new AsyncLocalStorage();
const FENCED = Symbol.for("ups.read_only_request");
const MFL_HOST = /^(?:api|www\d*)\.myfantasyleague\.com$/, MFL_READ = /^\/\d{4}\/(?:export|csetup)$/;

/** Is this a request a read may send? */
export function readMaySend(input, init) {
  const req = input && typeof input === "object" && typeof input.url === "string" ? input : null;
  let url;
  try { url = new URL(req ? req.url : String(input)); } catch (_) { return false; }
  const method = String((init && init.method) || (req && req.method) || "GET").toUpperCase();
  return (method === "GET" || method === "HEAD") && url.protocol === "https:" && !url.port && !url.username && MFL_HOST.test(url.hostname) && MFL_READ.test(url.pathname);
}

function fenceFetch() {
  const base = globalThis.fetch;
  if (base[FENCED]) return;
  const fenced = function fetch(input, init) {
    const read = running.getStore();
    if (!read || readMaySend(input, init)) return base.call(globalThis, input, init);
    read.refused.push("fetch");
    return Promise.reject(new Error("read_only: refused a request that is not a read of MFL"));   // no address: it can carry a sign-in
  };
  fenced[FENCED] = true;
  globalThis.fetch = fenced;
  if (globalThis.fetch !== fenced) throw new Error("read_only: fetch could not be fenced");
}

function fenceCache() {
  const cache = typeof caches !== "undefined" && caches ? caches.default : null;
  if (!cache) return;
  for (const name of ["put", "delete"]) {
    let owner = cache;
    while (owner && !Object.prototype.hasOwnProperty.call(owner, name)) owner = Object.getPrototypeOf(owner);
    if (!owner || owner[name][FENCED]) continue;
    const base = owner[name], nothing = name === "put" ? undefined : false;
    const fenced = function (...args) { return running.getStore() ? Promise.resolve(nothing) : base.apply(this, args); };
    fenced[FENCED] = true;
    Object.defineProperty(owner, name, { value: fenced, configurable: true, writable: true });
    if (cache[name] !== fenced) throw new Error("read_only: the cache could not be fenced");
  }
}

/** Runs one read inside the fence. If the fence can't be put up, this throws and nothing runs. */
export function runReadOnly(work) {
  fenceFetch();
  fenceCache();
  return running.run({ refused: [] }, work);
}
export const inReadOnlyRequest = () => !!running.getStore();
/** True when something in this request tried to send what a read may not. Its answer can't be trusted to be whole. */
export const readWasRefused = () => { const r = running.getStore(); return !r || r.refused.length > 0; };
