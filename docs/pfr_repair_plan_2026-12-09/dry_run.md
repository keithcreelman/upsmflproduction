# Dry run: 20 player-games from 10 thin sides

Before = what the feed (and, for pressures, completions and missed tackles, D1: checked) holds today. After = NULL (unavailable).

| # | Player | MFL id | Game | Week | def_pressures | targets | cmp allowed | yds allowed | missed tkl | missed tkl % | rating |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Alim McNeill | 15390 | 2026_12_CHI_DET | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 2 | Derrick Moore | 17587 | 2026_12_CHI_DET | 12 | 2 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 3 | Malcolm Rodriguez | 15914 | 2026_12_CHI_DET | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 4 | Nik Bonitto | 15861 | 2026_12_DEN_PIT | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 5 | Cameron Heyward | 10266 | 2026_12_DEN_PIT | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 6 | Nick Herbig | 16303 | 2026_12_DEN_PIT | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 7 | Micah Parsons | 15350 | 2026_12_GB_LA | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 8 | Byron Young | 16276 | 2026_12_GB_LA | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 9 | Gregory Rousseau | 15346 | 2026_12_KC_BUF | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 10 | Mansoor Delane | 17562 | 2026_12_KC_BUF | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 11 | Nick Bolton | 15355 | 2026_12_KC_BUF | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 12 | Xavier Nwankpa | 17755 | 2026_12_KC_BUF | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 13 | DeMarvion Overshown | 16283 | 2026_12_PHI_DAL | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 14 | Donovan Ezeiruaku | 17135 | 2026_12_PHI_DAL | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 15 | Quinnen Williams | 14157 | 2026_12_PHI_DAL | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 16 | Rashan Gary | 14149 | 2026_12_PHI_DAL | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 17 | Shemar James | 17201 | 2026_12_PHI_DAL | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 18 | Jalen Carter | 16233 | 2026_12_PHI_DAL | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 19 | Jeremiah Trotter Jr. | 16664 | 2026_12_PHI_DAL | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |
| 20 | Ty Robinson | 17176 | 2026_12_PHI_DAL | 12 | 1 -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL | 0 -> NULL | 0 -> NULL | NULL -> NULL |

Rows written if applied: 20 (weekly) + 20 (ext) = 40. Rows read: about 40 (primary-key lookups; the backup SELECT adds about 260).

## Uncharted rushing, receiving and passing values: 94 players

| Player | MFL id | Game | Fields (before -> after) |
|---|---|---|---|
| Kalif Raymond | 13066 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Jared Goff | 12611 | 2026_12_CHI_DET | rushing_yards_before_contact 10 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL, passing_bad_throws 0 -> NULL, passing_bad_throw_pct 0 -> NULL, passing_times_pressured 1 -> NULL, passing_pressure_pct 0.026 -> NULL, passing_hurries 0 -> NULL |
| Tyler Conklin | 13675 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Stephen Carlson | 14488 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Salvon Ahmed | 14811 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 50 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| D'Andre Swift | 14797 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 65 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Brock Wright | 15626 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Amon-Ra St. Brown | 15287 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Jameson Williams | 15756 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 12 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Sam LaPorta | 16214 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Jahmyr Gibbs | 16162 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 205 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Sione Vaki | 16678 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 19 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Caleb Williams | 16579 | 2026_12_CHI_DET | rushing_yards_before_contact 15 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL, passing_bad_throws 0 -> NULL, passing_bad_throw_pct 0 -> NULL, passing_times_pressured 4 -> NULL, passing_pressure_pct 0.08 -> NULL, passing_hurries 0 -> NULL |
| Rome Odunze | 16616 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Colston Loveland | 17104 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Kyle Monangai | 17066 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 15 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Jahdae Walker | 17353 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Isaac TeSlaa | 17157 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Luther Burden | 17070 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 1 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Sam Roush | 17549 | 2026_12_CHI_DET | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Evan Engram | 13189 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Courtland Sutton | 13630 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Mason Rudolph | 13595 | 2026_12_DEN_PIT | passing_bad_throws 0 -> NULL, passing_bad_throw_pct 0 -> NULL, passing_times_pressured 1 -> NULL, passing_pressure_pct 0.063 -> NULL, passing_hurries 0 -> NULL |
| D.K. Metcalf | 14102 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Rico Dowdle | 14823 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 71 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Michael Pittman Jr. | 14842 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Adam Trautman | 14870 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Jaylen Waddle | 15284 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Adam Prentice | 15650 | 2026_12_DEN_PIT | rushing_yards_before_contact 4 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Pat Freiermuth | 15331 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Tyler Badie | 15718 | 2026_12_DEN_PIT | rushing_yards_before_contact 11 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Jaylen Warren | 15742 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 46 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Nate Adkins | 16474 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Marvin Mims | 16189 | 2026_12_DEN_PIT | rushing_yards_before_contact -2 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Cody Schrader | 16600 | 2026_12_DEN_PIT | rushing_yards_before_contact 27 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Bo Nix | 16582 | 2026_12_DEN_PIT | rushing_yards_before_contact 7 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL, passing_bad_throws 0 -> NULL, passing_bad_throw_pct 0 -> NULL, passing_times_pressured 3 -> NULL, passing_pressure_pct 0.068 -> NULL, passing_hurries 0 -> NULL |
| Roman Wilson | 16629 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Troy Franklin | 16619 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Pat Bryant | 17082 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Germie Bernard | 17503 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Jonah Coleman | 17477 | 2026_12_DEN_PIT | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 26 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Matthew Stafford | 9431 | 2026_12_GB_LA | rushing_yards_before_contact 0 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL, passing_bad_throws 0 -> NULL, passing_bad_throw_pct 0 -> NULL, passing_times_pressured 1 -> NULL, passing_pressure_pct 0.042 -> NULL, passing_hurries 0 -> NULL |
| Tyler Higbee | 12678 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Colby Parkinson | 14871 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Jordan Love | 14782 | 2026_12_GB_LA | rushing_yards_before_contact 7 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL, passing_bad_throws 0 -> NULL, passing_bad_throw_pct 0 -> NULL, passing_times_pressured 1 -> NULL, passing_pressure_pct 0.032 -> NULL, passing_hurries 0 -> NULL |
| Bo Melton | 15785 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 3 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Kyren Williams | 15710 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 46 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Christian Watson | 15789 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Xavier Smith | 16428 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 11 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Chris Brooks | 16387 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 4 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Tucker Kraft | 16222 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Davis Allen | 16219 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Blake Corum | 16593 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 184 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| MarShawn Lloyd | 16604 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 10 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Savion Williams | 17096 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 18 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Kaleb Johnson | 17048 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 13 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Konata Mumpfield | 17254 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Matthew Golden | 17075 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| J. Michael Sturdivant | 17707 | 2026_12_GB_LA | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Travis Kelce | 11244 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Patrick Mahomes | 13116 | 2026_12_KC_BUF | rushing_yards_before_contact 2 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL, passing_bad_throws 0 -> NULL, passing_bad_throw_pct 0 -> NULL, passing_times_pressured 1 -> NULL, passing_pressure_pct 0.032 -> NULL, passing_hurries 0 -> NULL |
| D.J. Moore | 13635 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Josh Allen | 13589 | 2026_12_KC_BUF | rushing_yards_before_contact 43 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL, passing_bad_throws 0 -> NULL, passing_bad_throw_pct 0 -> NULL, passing_times_pressured 2 -> NULL, passing_pressure_pct 0.077 -> NULL, passing_hurries 0 -> NULL |
| Ty Johnson | 14095 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Dawson Knox | 14143 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Noah Gray | 15337 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| James Cook | 15715 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 117 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Khalil Shakir | 15761 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Dalton Kincaid | 16213 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Josh Downs | 16187 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Rashee Rice | 16194 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Ray Davis | 16603 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 6 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Xavier Worthy | 16620 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Keon Coleman | 16617 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Jalen Royals | 17086 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Cyrus Allen | 17518 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Emmett Johnson | 17474 | 2026_12_KC_BUF | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 72 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Dak Prescott | 12620 | 2026_12_PHI_DAL | rushing_yards_before_contact 19 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL, passing_bad_throws 0 -> NULL, passing_bad_throw_pct 0 -> NULL, passing_times_pressured 3 -> NULL, passing_pressure_pct 0.091 -> NULL, passing_hurries 0 -> NULL |
| Dallas Goedert | 13674 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Saquon Barkley | 13604 | 2026_12_PHI_DAL | rushing_yards_before_contact 7 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| CeeDee Lamb | 14832 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| DeVonta Smith | 15282 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Elijah Moore | 15288 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Javonte Williams | 15256 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 101 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| George Pickens | 15762 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Jashaun Corbin | 15729 | 2026_12_PHI_DAL | rushing_yards_before_contact 21 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| KaVontae Turpin | 15981 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 10 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Hunter Luepke | 16391 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Joe Milton | 16585 | 2026_12_PHI_DAL | rushing_yards_before_contact 15 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL, passing_bad_throws 0 -> NULL, passing_bad_throw_pct 0 -> NULL, passing_times_pressured 5 -> NULL, passing_pressure_pct 0.132 -> NULL, passing_hurries 0 -> NULL |
| Brevyn Spann-Ford | 16647 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Will Shipley | 16601 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL, rushing_yards_before_contact 46 -> NULL, rushing_yards_after_contact 0 -> NULL, rushing_broken_tackles 0 -> NULL |
| Darius Cooper | 17333 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Makai Lemon | 17499 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
| Camden Brown | 17750 | 2026_12_PHI_DAL | receiving_drops 0 -> NULL, receiving_drop_pct 0 -> NULL, receiving_broken_tackles 0 -> NULL |
