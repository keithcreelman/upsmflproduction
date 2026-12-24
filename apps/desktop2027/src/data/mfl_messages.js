// What MFL's own published import commands take for a post and an email (its API page lists them): nothing else is added, and nothing here sends.
// What MFL answers, and what its board looks like to a program, isn't published, so the board itself is read on MFL.
const said = (v) => typeof v === 'string' && v.trim().length > 0;
/** A post on the league's message board. thread: an existing one to answer, or null for a new one. */
export const boardPost = ({ subject, body, thread = null }) => (said(body) && (thread || said(subject)) ? Object.freeze({ TYPE: 'messageBoard', ...(thread ? { THREAD: String(thread) } : { SUBJECT: subject.trim() }), BODY: body.trim() }) : null);
/** An email MFL sends to one team. to: its franchise number. */
export const ownerEmail = ({ to, subject, body }) => (/^00(?:0[1-9]|1[0-2])$/.test(to ?? '') && said(subject) && said(body) ? Object.freeze({ TYPE: 'emailMessage', SEND_TO: to, SUBJECT: subject.trim(), BODY: body.trim() }) : null);
