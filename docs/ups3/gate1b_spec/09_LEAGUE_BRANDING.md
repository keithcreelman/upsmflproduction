# League branding · UPS

Part of the UPS Desktop 2.0 Gate 1B specification (#1739). Recorded 2026-12-16 from Keith's ruling. **No league logo is approved.**

> **Separate workstream (Keith, 2026-12-16):** league and franchise identity, Franchise Appearance tooling and the future AI-assisted Franchise Design Studio move to an independent **UPS Identity & Design Studio** workstream. It is discovery and future planning only, and **never a dependency for Desktop 2.0**. Desktop 2.0 keeps the placeholder league mark and the existing franchise art, supports flexible artwork and all three themes, and is not redesigned around any proposed logo. This page stays as the record of what Desktop 2.0 found and ruled.

## Name and slogan

- The league is called **UPS**. Never expand it into another name or acronym. Never invent a founding date.
- Product names: **UPS Desktop 2.0**, **UPS Mobile 2.0**, **UPS Center**, **UPS Wire**.
- Slogan: **"What can Brown do for you?"** It is part of the league's personality and history. Use it selectively:
  - **Where it fits:** a welcome screen, the league information page, an occasional editorial treatment, a special league event.
  - **Never:** in every header, dashboard, player profile, matchup screen or event hub, and never forced into the logo.
- **Navigation:** the league mark is the identity in the utility bar. No banner, no slogan and no expanded name.

## Founding year: the sources disagree

| Source | Says |
|---|---|
| MFL message-board captures (2019 onward) | "Est. 2010" |
| League names by season (`docs/MFL_API.md`) | A UPS league existed in 2010 |
| `docs/league_context_v1.md` | 2010 is "pre-history" (one-year auction only); 2011 is "founding dynasty year 1" |

No design shows a year until Keith rules which one, if any, the league uses.

## Existing league art (inventory, 2026-12-16)

- **No approved league logo exists.**
- **"UP$" crest:** the only league mark in use. It is the old phone app icon and the Front Office favicon (`site/m/icons/`).
  - Keep: the **$ for salary cap**.
  - Drop: the metallic shield and the printed year.
- **UPS Wire and UPS Center title cards:** text title cards, not a mark. One Wire hero image (`site/wire/images/hero_2026_forecast.jpg`) carries a small badge that closely resembles the shipping company's shield. Replacing it is a separate published-asset change that needs Keith's go.
- **Legacy art from the 2010s** (private history archive):
  - Brown-and-gold banners and "UPS" badges copy third-party shields.
  - Some pieces use photos of real people.
  - None of it can be reused as-is.
  - The champion pennants are a heritage idea worth carrying forward.

## Logo exploration (in progress)

A private concept sheet shows three directions, each at the sizes it must survive: navigation, 16-pixel favicon, Discord avatar, UPS Center masthead, Light, Dark, High Contrast and one color.

| Direction | Idea |
|---|---|
| A · Block monogram | Heavy forward-leaning capitals with a football seam beneath |
| B · Football emblem | A football silhouette as the container, not a shield |
| C · Heritage pennant | A champion's pennant, with the salary-cap $ in the S |

**Recommendation:**
- Use A as the everyday identity.
- Keep C's pennant for championship and heritage moments.
- Use brown and gold as an optional accent, not the site palette.
- Run a short trademark sanity check before any public use.

After Keith picks a direction, the deliverables are a primary logo, a compact icon and monochrome variants.

**Brown and gold contrast (computed):**

| Pairing | Contrast | Result |
|---|---|---|
| Gold on brown | 6.81:1 | Passes |
| Gold on the Dark theme | 9.91:1 | Passes |
| Brown on the Light theme | 13.52:1 | Passes |
| Brown on the Dark theme | 1.45:1 | **Fails** |
| Gold on white | 1.99:1 | **Fails** |

So a brown-and-gold mark must carry its own brown tile. The Mobile 2.0-derived visual identity remains the foundation.

**Authority:** the league logo is a league-level asset controlled by the commissioner. It is separate from Franchise Appearance, which owners control for their own franchise.
