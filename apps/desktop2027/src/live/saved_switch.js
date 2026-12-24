// Whether this build may keep an owner's private plans, watch list and settings on their own UPS account. Off.
// It is not the send switch (src/live/actions.js), and neither one turns the other on: saving a private plan changes nothing in the league.
// The site's relay has a switch of its own (hosted-live/read_relay.js), and the league server a third. All three have to be on.
export const SAVED_ITEMS_ENABLED = false;
