import * as l from "./loader";
export default { fetch() { return new Response(String(l.v)); } };
