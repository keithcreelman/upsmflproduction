// The saved MFL files behind the 2026 replay, each by the hash of its content at one commit. Made once: the season is over, so they never move.
export const REPLAY_COMMIT='b8ab40e6343145b96d350f5fc4cc8e641c7b16ab';
export const REPLAY_FILES=Object.freeze({
 '2026-04-21/rosters':'c23f74f6b6f15fb80e9e969ffebf9535fbe852a28996d1a4b1ef5e5997198fb4',
 '2026-05-24/draftResults':'ed1f1809d10db419a1e9fc7db88140012eaf0c551b5a37b7dd02fd4dc9ea19df',
 '2026-05-24/rosters':'edf14dc22782db616e668475a5e769a5e6f689a14d80ce0a22dcdce7155cfa3b',
 '2026-07-25/freeAgents':'92eb2e162af503b1e3b93b4014865ec9bc0d0146cacac6f0b41ded35daaee67d',
});
// One read a morning while the Free Agent Auction ran: [day, rosters, team salary totals].
export const REPLAY_DAYS=Object.freeze([
 ['2026-07-25','9ee5c5ac9254fd9fdc50cd56ed94d22c37765521b65cc126719cfcf43e277908','cb20d1ea9eeb1021f186d2eaed9c7c870a6150ce86025e87fdd5ea19dbca37b3'],
 ['2026-07-26','9ee5c5ac9254fd9fdc50cd56ed94d22c37765521b65cc126719cfcf43e277908','cb20d1ea9eeb1021f186d2eaed9c7c870a6150ce86025e87fdd5ea19dbca37b3'],
 ['2026-07-27','9f7e684bb4c7591f4c4e25081952af73447d961e6e42409b3524434d2e1ac8a5','897cbd610ee082afab5fe33789de28333bfd9c0519fe1124fbd1e1c84c105066'],
 ['2026-07-28','678a570fe21574e0393a88d2aae76cec8e6844128c585e0dc49a85f9ce11c3ea','c81e135584024b80493db679090286bfb16e7f275a54f1d481807f9e3b797d34'],
 ['2026-07-29','c6e6d172c5934151d5f88b072ff01f13295ccd2e2e49cb8acb87fdb6fbd2a717','9d0de55e67184cf956d5d196a94175faa63f8cc2384882bd2f057805cf3672ab'],
 ['2026-07-30','cecd13c1c3799d9e2756b3656ec42d5c2da3f813602faf4d1dfad644ed584e3b','381fce0baf032349eb94ea26b465cabc7a09f99f405598066460450a3cf95148'],
 ['2026-07-31','2e542889e8f8bb13b327947eeb1ede94d16b38bbb367f5b4b96f1fb00b5941c1','70b88ba12ebfc67f568656319c57e27f9cb132dce7eb197bc58991ef487f3c92'],
 ['2026-08-01','c76a7d57fa4d5c4fff405999dbb2348fce3a875ff9a44637877afaa794b6897a','55ceddd11bf97bd4ba7fc7e9f5fa256a30f3a0c47b624244cfc244b970c2b9a3'],
 ['2026-08-02','5d3a54ea5bb886da4ce1b41d93be0597c24c04b35d2f850a5a918ce00f01477a','2feb4220af956289b72835381832522f374ed9a53a418cb807427704fcf20af2'],
 ['2026-08-03','12292f302c5f3d80b2b475bf4cd4f1be0dbf6f9ce1904b4aaeb32ba63f34ca3c','5ac83c32e195c6e4a0cd157c37ef7428c29a92dfd10d89ab3aca267a2fb1ebe2'],
 ['2026-08-04','f6e287d334297db515f8dac2752d4f135364a468f72c800fdda8449087482536','94a181342bbef96fc30da5fd914fa24c3c8f051f40f56ba7bf2f6a896aa23e35'],
 ['2026-08-05','b7d347c181f62b085a3bb8b2d728710aab0d3e8a2a3e89243fa423d564e3a9c8','4214aea969a2731df5cd5457b0c65b3a645d5d3d32dc3c75418efbaa77486cf9'],
].map(Object.freeze));
// When each morning's read was saved. A change it shows happened after the read before it and no later than this.
export const REPLAY_SAVED=Object.freeze({
 '2026-07-25':'2026-07-25T10:39:49Z','2026-07-26':'2026-07-26T10:48:17Z','2026-07-27':'2026-07-27T12:33:27Z','2026-07-28':'2026-07-28T11:24:24Z','2026-07-29':'2026-07-29T11:30:38Z','2026-07-30':'2026-07-30T11:16:44Z',
 '2026-07-31':'2026-07-31T11:32:49Z','2026-08-01':'2026-08-01T10:44:58Z','2026-08-02':'2026-08-02T10:45:45Z','2026-08-03':'2026-08-03T12:33:14Z','2026-08-04':'2026-08-04T11:30:39Z','2026-08-05':'2026-08-05T11:26:04Z'});
// The league's own list of contracts as they were submitted, each to the second.
export const REPLAY_CONTRACTS=Object.freeze({path:'site/rosters/contract_submissions/contract_activity_2026.json',sha256:'04a682fc7d1137548fde40032b58571fc5f6e6bb5571043ff2ed3ae6e771948a'});
// On August 2 MFL showed four salaries wrongly. All were right again by the time the commissioner noted it, at 1:57 PM Eastern; the minute of the repair isn't on record.
export const REPLAY_REPAIR=Object.freeze({seen:'2026-08-03',by:'2026-08-02T17:57:33Z',players:Object.freeze(['13116','13593','14073','14777'])});
