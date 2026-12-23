// The league's calendar day (Eastern) and clock for a moment in time.
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const CLOCK = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
export const etDay = (ms) => DAY.format(new Date(ms));
export const etClock = (ms) => `${CLOCK.format(new Date(ms)).replace(/\u202f/g, ' ')} ET`;
