# ETL Inputs

Place runtime input files in this folder before running ingestion jobs.

## Expected Filenames
- `discord_contract_activity.csv`
- `discord_slack_history.csv`
- `2019_contract_transaction_log.xlsx`
- `2020_contract_transaction_log.xlsx`
- `2021_contract_transaction_log.xlsx`
- `historical_tags.csv` (checked in; tags carried out in finished seasons, source of `site/ccc/tag_submissions.json`)
- `tag_tracking.json` (optional for projection workflow)
- `tagging_2026_exclusions.json` (optional for projection workflow)
- `salary_adjustments_special_cases.json` (optional manual cap-free retirement/jail-bird flags for salary adjustments)

Use CLI flags to override any default filename.
