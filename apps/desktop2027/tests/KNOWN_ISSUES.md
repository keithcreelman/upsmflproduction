# Known test issues

## Open: a browser test file failed although every test in it passed (cause unknown)

- **When:** December 24, 2026, about 9:29 AM ET, commit `b1be5d84e`, full run.
- **What:** "behavior, the rest" reported 14 of 14 tests passed, but the file itself ended as failed. The run's total was 759 passed, 1 failed.
- **Since then:** the same file passed three times alone, the next full run of the same commit passed (759, 0 failed), and the full run of `11580594f` passed (789, 0 failed).
- **Treat it as:** an intermittent problem in the test runner or this computer, until a cause is found. The clean reruns don't explain it.
- **Lead, not a cause:** an error thrown just after the last test ends gives exactly this result (all tests pass, the file fails). Tried on purpose with a throwaway test. Nothing shows that it is what happened here.
- **What is missing:** the file's own output. The runner printed only "test failed" and kept nothing else.
- **Fixed for next time:** when any part fails, `scripts/test_all.mjs` keeps everything it printed in `.test_failures/`, with the commit and exit code.
- **If it happens again:** keep that file, note the date and commit here, and look at the end of the output first: a leftover browser, a port in use or an error after the last test.

It doesn't block other development. Close it only with a cause.
