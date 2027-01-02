# UPS (MFL 74598) scoring rules: raw diff by season

Source: MFL `TYPE=rules` export per season. 2021-2025 from the league's history database copy; 2026 fetched 2026-12-16 from the public export.
Rows are (positions, MFL event code, range, points) exactly as MFL publishes them; number formats normalized only.

| Season | Rules | SHA-256 of raw export |
|---|---|---|
| 2021 | 72 | `825d56815a6cc976839b98e8bf974c0875ec925f9af76d6cb88bad2a059699b2` |
| 2022 | 72 | `65c3cb13a5a08185544d4094c1c94606e6f2bbf1e01b49b4822a6a3fc780fd5e` |
| 2023 | 72 | `7b7c106913e07ff89ecf72161954124cdc749a03da6cd745d2e0e4afdbaff2b7` |
| 2024 | 72 | `dc484142ad192eee27a8f6f0724a4ddd6968680a605e6b81170ffd6dc4bee617` |
| 2025 | 78 | `734cbaff643be4bd8c3b1c60ea5bb3a52ecd648b143673df0db52a27e1ab62a0` |
| 2026 | 78 | `7443de359d1c62f3e267ab90a380e3280b1dcd5a295a080dcfbdfecf1fc78525` |

## 2021 → 2022

| Change | Positions | Event | Range | Points |
|---|---|---|---|---|
| removed | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | FD | 1-999 | 0.2/1.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | FD | 1-999 | *0.2 |

## 2022 → 2023

No differences (72 identical rules).

## 2023 → 2024

No differences (72 identical rules).

## 2024 → 2025

| Change | Positions | Event | Range | Points |
|---|---|---|---|---|
| removed | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | DR | 0-84 | 6.0 |
| removed | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | DR | 85-110 | 7.0 |
| removed | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | IR | 0-84 | 6.0 |
| removed | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | IR | 85-110 | 7.0 |
| removed | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | KO | 0-90 | 6.0 |
| removed | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | KO | 91-110 | 7.0 |
| removed | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | PR | 0-59 | 6.0 |
| removed | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | PR | 60-110 | 7.0 |
| removed | QB|WR|TE|PK|PN|DT|DE|LB|CB|S | CC | 0-100 | *1.0 |
| added | QB|PK|PN|DT|DE|LB|CB|S|WR | CC | 0-99 | *1.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | D2 | 0-10 | *2.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | DR | 0-49 | 6.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | DR | 50-110 | 7.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | FR | 0-49 | 6.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | FR | 50-110 | 7.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | IR | 0-49 | 6.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | IR | 50-110 | 7.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | KO | 0-49 | 6.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | KO | 50-110 | 7.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | MF | 0-49 | 6.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | MF | 50-110 | 7.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | PR | 0-49 | 6.0 |
| added | QB|RB|WR|TE|PK|PN|DT|DE|LB|CB|S | PR | 50-110 | 7.0 |
| added | TE | CC | 0-99 | *1.5 |

## 2025 → 2026

No differences (78 identical rules).
