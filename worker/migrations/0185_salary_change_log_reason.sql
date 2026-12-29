-- Every salary write records why it was made. approval_ref: the commissioner's approval, for a correction to a finished
-- season. write_id: the rows of one write. See worker/src/salary_write_guard.js.
-- Old rows keep NULL: their reason was never recorded, and none is made up for them.
ALTER TABLE salary_change_log ADD COLUMN reason TEXT;
ALTER TABLE salary_change_log ADD COLUMN approval_ref TEXT;
ALTER TABLE salary_change_log ADD COLUMN write_id TEXT;
