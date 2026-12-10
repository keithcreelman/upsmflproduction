# UPS Center weekly runbook

How one weekly issue is produced, from final scores to the #ups-wire post. Every step follows the **[reporting standard](ups_center_reporting_standard.md)**. The reviewer packet uses the **[review checklist](ups_center_review_checklist.md)**. How the draft builder works is in **[the generation instructions](ups_center_automation.md)**.

The steps below do not change any automation schedule and never publish on their own.

## 1. Build the draft
- Run the builder or the replay (`pipelines/etl/wire/ups_center_auto.py`; see the generation instructions). Its validator checks the claim ledger, which covers scores, odds, quotes, Elias, the Survival Line gate and reader language.
- Record the source cutoff: MFL and D1 fetch times, the forecast run, and the projection capture.

## 2. Edit the issue
- Keep the work in a private build folder outside the repo, with a build script, the evidence files and a living issue log.
- Edit to the standard:
  - each segment answers the four questions, starting from what is undecided (§1, §3);
  - the show format and Boomer (§2);
  - facts, injuries and measures (§4–§6);
  - rules and forecasts (§7).
- **Research before calling anything unknown** (§5): check official team inactive posts, NFL reports and contemporaneous news. Record the searches.
- **Use one forecast snapshot.** If the forecast is re-run (for example under a new ruling that the code does not have yet), record which file the article uses and why.

## 3. Check the edition
Run the edition checker on the reader edition:

```
python3 pipelines/etl/wire/ups_center_edition_check.py <reader.html> --data <dir with that week's MFL exports and clinch flags>
```

- Fix every ERROR. Each WARN either gets fixed or gets a reason in the packet.
- Take phone screenshots at 320 and 375 px; nothing may scroll sideways.

## 4. Review
- Fill in the [review checklist](ups_center_review_checklist.md). Send Keith the packet:
  - a private phone preview;
  - the PDF;
  - the corrections;
  - what remains unverified.
- Add each of Keith's notes to the week's issue log, with:
  - the claim;
  - the correction;
  - the evidence;
  - whether code is affected;
  - the prevention step.
- Lasting lessons go into the standard in their own PR. Never leave them only in session memory or an unpushed document.

## 5. Publish (Keith's explicit go)
1. Generate the publish copy from the reviewed edition. The only allowed changes are `status: live`, `publishedAt`, the title without "(draft)" and removal of the draft notice. Then run `wire.py index`.
2. Confirm nothing reverted:

   ```
   python3 pipelines/etl/wire/ups_center_edition_check.py <publish.html> --reviewed <reader.html>
   ```

3. Push, open the PR, and wait for CI, including the safe tests. Merge with `--match-head-commit`; merging publishes the page.
4. Confirm the live Pages copy is byte-identical to `origin/main`.

## 6. Announce (a separate explicit go)
- Run from an `origin/main` checkout: `pipelines/etl/wire/announce_weekly.py --week N --text-file <approved text with {url}>`.
- Do the dry run first, then add `--send`.
- The post goes to #ups-wire only. The script carries the live link and the duplicate guard.
- Record the message id. Publication and announcement status are recorded separately.

## 7. Close
- Update the issue or PR with:
  - the merge commit;
  - the live URL;
  - the announcement id;
  - open items such as unmerged rule corrections (for example #1740).
