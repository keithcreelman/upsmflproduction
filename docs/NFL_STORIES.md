# Shared NFL news answer: `GET /api/nfl-stories` (draft, not released)

One answer for Desktop and Mobile from ESPN's **public RSS** and reporters' **Bluesky** posts. Code: `worker/src/nfl_stories.js`. It sits beside `/api/nfl-news` and `/api/nfl-reported`, which are unchanged. No D1, no cookie, no sign-in. No app reads it yet.

## Request
`GET /api/nfl-stories?season=2026&days=7`. `season` is required. `days` is 7 (default), 14 or 28; anything else answers 400.

## Answer
A full made-up example is the `answer` in [`tests/fixtures/nfl_stories_sample.json`](../tests/fixtures/nfl_stories_sample.json). A test fails if the code stops matching it.

| Field | Meaning |
|---|---|
| `ok` | `false` (with `error`, status 502) only when neither source could be read |
| `contract` | `ups.nfl_stories.v1`. Fields may be added within v1; a changed or removed field means v2 |
| `sources[]` | `id` (`espn`, `bluesky`), `name`, `ok`, `read_at`, `refresh_s` (how long the server keeps it), `stories` (count in the window), `missing` (accounts that didn't answer, or answered only in part), `error` |
| `groups[]` | One card per piece of news, newest first: `id`, `lead` (the story to show), `stories` (all ids, newest first), `players` (MFL ids it is about), `kind`, `priority`, `latest` |
| `stories[]` | Newest first; fields below |

| Story field | Meaning |
|---|---|
| `id` | `espn:<number>` or `bsky:<post address>`. Stable: compare apps on this |
| `source`, `outlet`, `author`, `handle` | `espn` or `bluesky`; the name to credit; ESPN's writer if given; the Bluesky account (empty for ESPN) |
| `headline` | ESPN's headline or the post's **whole** text, exactly as published. A post can have line breaks |
| `url` | The source's own link |
| `published`, `time_basis` | ISO time. `published` = the post's own time. `listed` = when ESPN last listed the story, which can be hours after it was written, so don't label it "published" |
| `kind` | `injury`, `availability`, `role`, `transaction`, `other` |
| `priority` | `high` (about a player, and not `other`), `normal`, `low` (rankings, odds, fantasy, roundups) |
| `roundup` | A list or many-player story. It is about nobody |
| `teams` | NFL teams named (`KC`, `SF`, `JAX`, `LV` style) |
| `players[]` | `mfl`, `name`, `role` (`about` or `mention`), `match` (what proved it) |
| `group` | The group's id. A group's id can change as old stories leave the window, so don't store it |

`priority` and `kind` only sort and label news. They must never set a player's status: injury status keeps coming from the sources with exact ids.

## Which reporters
Today's nine accounts plus 22 more, listed in `REPORTERS`. Each added account was checked by hand on 2026-12-29: the profile names the newsroom or team, the account is public with no warning label, and it posted football that week. Most profiles are not verified by Bluesky, and none was confirmed on the newsroom's own site.
- **Older pages:** ProFootballTalk (up to 4 pages of 100) and Rotoworld (3) post too often for one page to reach back 7 days. All others are read once. At most 38 outside reads per refresh; Cloudflare's Free plan allows 50.
- **Game chat:** an added reporter's post that names no player is kept only when it reads as injury, availability, move or role news.
- **Left out:** mirrors, bots, aggregators, fan pages, signed-in-only accounts, and accounts silent for weeks. Pro Football Rumors is held because its own site doesn't link to its Bluesky account.
- **No active reporter found:** ATL, CIN, DAL, HOU, KC, LAC, LV, TB, TEN. NO and PIT have one who posts little; NYJ has none on the list. These teams still get national news.

## How a player is matched
Neither source sends player ids, so names are matched against MFL's list. **Uncertain means no match.**
- A full name must be written together, with capitals. Suffixes and initials don't block it.
- **Two players with one name:** his own team or position must sit right beside the name. A team elsewhere in the sentence may be the opponent, so it proves nothing.
- **One player with the name:** a different team or position beside it rules him out, except a team during a move.
- Hall of Fame, Ring of Honor, retired and college stories need the player's own team.
- A last name alone counts only as "Lions safety Branch": team and position beside it, and one player fits. In an ESPN headline it also counts when the summary or link gives the full name.

**Known limits:** nicknames ("CMC") and bare last names ("Flowers totals 59 yards") are missed. A retired or college player who shares a current player's name is still matched when nothing nearby says so.

A post that opens with a coach's quote may be labeled `mention` when the player is really its subject.

## Sources checked and not used (2026-12-29)
| Source | Why |
|---|---|
| Fox Sports RSS | Its RSS page allows non-commercial use, but the feed's host, `api.foxsports.com`, disallows all automated reading in its robots file, and Fox's general terms bar scraping |
| Yahoo Sports RSS | Terms allow display, but its robots file excludes Anthropic's crawlers. Not read again; open for Keith |
| Team sites | Only Denver's RSS page states permission |

**ESPN has the same robots question as Yahoo:** `www.espn.com/robots.txt` excludes `anthropic-ai`, though it doesn't block the RSS path for other readers. The UPS server is not that crawler, but the choice to rely on this feed is Keith's. Claude sessions should not read it.

## What the source terms ask (read 2026-12-29; a cautious reading, not legal advice)

| | ESPN RSS | Bluesky |
|---|---|---|
| Read | [RSS terms](https://www.espn.com/espn/news/story?page=rssinfo) (page dated Jan 28, 2020); [Disney terms](https://disneytermsofuse.com/english/) (May 24, 2024) | [Terms](https://bsky.social/about/support/tos) (Aug 14, 2025); [developer guidelines](https://github.com/bluesky-social/bsky-docs/blob/main/docs/support/developer-guidelines.md) and [rate limits](https://github.com/bluesky-social/bsky-docs/blob/main/docs/advanced-guides/rate-limits.md) (copies archived Aug 18, 2026; the live pages could not be read) |
| Allows | Showing the feed on a website or app | Public reads through `public.api.bsky.app` |
| We must | Credit ESPN, link with the feed's URL, change nothing, show only what the feed has, put no ads in it | Remove deleted content; give a way to report content and block abusive accounts; publish a contact that is watched |
| Not settled | Disney's general terms bar automated access and say more specific terms win; neither page names the other. Choosing which items to show isn't mentioned | Attribution, display and scraping aren't mentioned. Whether showing reporters' posts makes us a "user content" app isn't stated |

Built in: headlines and links untouched, summary never sent, ESPN kept at least 30 minutes (its own `<ttl>`), Bluesky kept 10, hidden or signed-in-only posts dropped.

**Each app must still:** show "ESPN" or the reporter's name with the link; keep ads out; drop its own copy within 5 minutes; and offer "Report a post" with a contact address before release.
