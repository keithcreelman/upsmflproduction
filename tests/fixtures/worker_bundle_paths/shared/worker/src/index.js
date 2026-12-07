import { w } from "./lib.js";
import text from "../../docs/ctx.md";
export default { fetch() { return new Response(String(w) + text); } };
