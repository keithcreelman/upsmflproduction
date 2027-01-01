// The phone presentation approved on January 1, 2027 applies below this width and nowhere else.
export const PHONE_UNDER = 600;
const NEVER = Object.freeze({ matches: false, addEventListener() {} });   // where there is no window, nothing is a phone
export const phoneSize = () => globalThis.matchMedia?.('(width < ' + PHONE_UNDER + 'px)') ?? NEVER;
export const isPhone = () => phoneSize().matches;
