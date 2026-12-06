# 2012 inaugural new-owner dispersal

**Basis: the forum draft thread "New owners draft" (structured fields only, from D1 `ups_dispersal_draft_picks`), tied to the MFL transaction log's commissioner LOAD_ROSTERS rows.** It is *not* derived from trades.
The forum draft says who picked what and from whom; the MFL load rows (65 of them, 2012-05-17 23:23:28 to 2012-05-27 23:01:50 ET) are the evidence that MFL actually placed the player on the drafter's roster. Forum free text is deliberately not copied.

**What happened.** Four franchises changed hands before the 2012 season. Each new owner drafted, in a snake order (Derrick Whitman, Kevin Bousquet, Josh Martel, Steve Bousquet), from the departing owners' players and rookie picks.

| Franchise | Owner out | Owner in | Effective (UTC) | Basis |
|---|---|---|---|---|
| 0002 | Jeff LaChapelle | Derrick Whitman | 2012-05-12T20:29:00Z | order post 2012-05-12 4:29 PM ET |
| 0006 | David Murray | Steve Bousquet | 2012-05-12T20:29:00Z | order post 2012-05-12 4:29 PM ET |
| 0007 | Tom Roussin | Josh Martel | 2012-05-17T20:28:00Z | order post edited 2012-05-17 4:28 PM ET ('Martel replaced Gray') |
| 0003 | Jon Jacques | Kevin Bousquet | 2012-05-12T20:29:00Z | order post 2012-05-12 4:29 PM ET (dispersal owner; Jon Jacques has no 2012 log row). Kevin was removed during the 2012 FA Auction; Kris Lake owns the 0003 moves from 2012-08-18 (handoff 2012/0003, txn 618 is Kevin's last). |

Counts: 63 forum posts = 42 players, 18 rookie picks, 2 cap-free cuts, 1 invalid post. Each new owner could cut one inherited contract cap-free. Posted: Whitman Felix Jones, Steve Bousquet Michael Turner, Josh Martel Rashard Mendenhall. None was posted for Kevin Bousquet.

### Derrick Whitman (franchise 0002)

| Draft # | Player | Pos | Taken from franchise | Salary | MFL log match |
|---|---|---|---|---|---|
| 1 | Cam Newton | QB | 0006 (David Murray's roster) | 5000 | load_add |
| 9 | Maurice Jones-Drew | RB | 0003 (Jon Jacques's roster) | 35000 | load_add |
| 16 | Miles Austin | WR | 0003 (Jon Jacques's roster) | 40000 | load_add |
| 17 | Jason Witten | TE | 0006 (David Murray's roster) | 22000 | load_add |
| 47 | Stephen Tulloch | LB | 0007 (Tom Roussin's roster) | n/a | load_add |
| 48 | Terrell Suggs | DE | 0002 (Jeff LaChapelle's roster) | 4000 | same_franchise_no_move |
| 55 | Felix Jones | RB | 0002 (Jeff LaChapelle's roster) | 0 | same_franchise_no_move |
| 56 | Alex Henery | PK | 0006 (David Murray's roster) | n/a | load_add |

Rookie picks taken: 1.1, 2.10, 3.1, 3.2, 5.1, 5.2

### Kevin Bousquet (franchise 0003)

| Draft # | Player | Pos | Taken from franchise | Salary | MFL log match |
|---|---|---|---|---|---|
| 2 | Calvin Johnson | WR | 0006 (David Murray's roster) | 60000 | load_add |
| 7 | Marshawn Lynch | RB | 0002 (Jeff LaChapelle's roster) | 3000 | load_add |
| 10 | Dez Bryant | WR | 0003 (Jon Jacques's roster) | 34000 | same_franchise_no_move |
| 15 | Percy Harvin | WR | 0002 (Jeff LaChapelle's roster) | 32000 | load_add |
| 18 | Matt Ryan | QB | 0006 (David Murray's roster) | 31000 | load_add |
| 26 | LaRon Landry | S | 0007 (Tom Roussin's roster) | 0 | load_add |
| 31 | Roman Harper | S | 0007 (Tom Roussin's roster) | 0 | load_add |
| 41 | Christian Ponder | QB | 0007 (Tom Roussin's roster) | 0 | load_add |
| 46 | T.J. Ward | S | 0006 (David Murray's roster) | n/a | load_add |
| 54 | Anquan Boldin | WR | 0007 (Tom Roussin's roster) | 0 | load_add |
| 57 | Brandon Fields | PN | 0006 (David Murray's roster) | 0 | load_add |

Rookie picks taken: 2.2, 3.7

invalid (draft #25): Chad Greenway

### Josh Martel (franchise 0007)

| Draft # | Player | Pos | Taken from franchise | Salary | MFL log match |
|---|---|---|---|---|---|
| 3 | Ryan Mathews | RB | 0006 (David Murray's roster) | 32000 | load_add |
| 6 | AJ Green | WR | 0006 (David Murray's roster) | 20000 | load_add |
| 14 | Rob Gronkowski | TE | 0003 (Jon Jacques's roster) | 40000 | load_add |
| 27 | Justin Tuck | DE | 0006 (David Murray's roster) | n/a | load_add |
| 30 | Tyvon Branch | S | 0006 (David Murray's roster) | n/a | load_add |
| 50 | Daniel Thomas | RB | 0007 (Tom Roussin's roster) | 0 | same_franchise_no_move |
| 53 | Michael Vick | QB | 0007 (Tom Roussin's roster) | n/a | same_franchise_no_move |
| 58 | Nick Novak | PK | 0002 (Jeff LaChapelle's roster) | n/a | load_add |
| 61 | Rashard Mendenhall | RB | 0002 (Jeff LaChapelle's roster) | 6000 | load_add |

Rookie picks taken: 1.2, 1.8, 1.10, 3.10, 4.7, 5.7, 5.10

cut exemption (draft #63): Rashard Mendenhall

### Steve Bousquet (franchise 0006)

| Draft # | Player | Pos | Taken from franchise | Salary | MFL log match |
|---|---|---|---|---|---|
| 4 | Aaron Rodgers | QB | 0002 (Jeff LaChapelle's roster) | 55000 | load_add |
| 5 | Jimmy Graham | TE | 0006 (David Murray's roster) | 21000 | same_franchise_no_move |
| 12 | Julio Jones | WR | 0007 (Tom Roussin's roster) | 25000 | load_add |
| 13 | Antonio Brown | WR | 0002 (Jeff LaChapelle's roster) | 11000 | load_add |
| 20 | Jared Allen | DE | 0002 (Jeff LaChapelle's roster) | n/a | load_add |
| 28 | London Fletcher | LB | 0007 (Tom Roussin's roster) | n/a | load_add |
| 29 | Steven Jackson | RB | 0003 (Jon Jacques's roster) | 0 | load_add |
| 43 | James Harrison | LB | 0003 (Jon Jacques's roster) | n/a | load_add |
| 44 | Emmanuel Sanders | WR | 0007 (Tom Roussin's roster) | 5000 | load_add |
| 49 | Peyton Manning | QB | 0003 (Jon Jacques's roster) | n/a | None |
| 51 | Mario Manningham | WR | 0007 (Tom Roussin's roster) | 0 | load_add |
| 52 | Stephen Gostkowski | PK | 0007 (Tom Roussin's roster) | 0 | load_add |
| 59 | Michael Turner | RB | 0006 (David Murray's roster) | 0 | same_franchise_no_move |
| 60 | Donnie Jones | PN | 0002 (Jeff LaChapelle's roster) | n/a | load_add |

Rookie picks taken: 2.1, 4.1, 4.2

cut exemption (draft #62): Michael Turner

**How to read "MFL log match":** `load_add` = a commissioner load added this player to the drafter's roster; `same_franchise_no_move` = the owner re-took a player from the franchise he inherited, so no load is expected; `load_drop` = the cap-free cut; `not_a_roster_move` = a rookie pick or an invalid post; none = the log shows no such load (not guessed; currently Peyton Manning, flagged).

**Limits.** The local MFL copy has no 2012 weekly roster snapshots, so this record cannot be checked against a later roster; the MFL load rows are the log evidence. The departing owners' rosters before the draft are not reconstructed here. Pick slots are never inferred from standings. Kevin Bousquet's season record for 0003 in 2012 is ruled to him (#1329); Kris Lake owns the 0003 transactions from 2012-08-18 (handoff 2012/0003).
