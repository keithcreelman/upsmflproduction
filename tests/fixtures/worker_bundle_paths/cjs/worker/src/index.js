import r from "./loader.cjs";
export default { fetch() { return new Response(String(r.w)); } };
