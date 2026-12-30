# Delayed form checks

Run from the repository root with Node 26. No packages are required.

- `node tests/extension/forms.chrome.mjs` runs the observer on the loopback
  fixture in disposable headless Chrome. Set CHROME_BIN to override
  google-chrome-stable. The harness simulates messaging in the fixture and
  loads no extension. It checks the delayed field, unrelated changes,
  visibility, action categories, multiple forms and removal.
- `node tests/extension/state.test.mjs` exercises the worker with simulated
  Chrome APIs and detector responses. Check that a form can trigger REVIEW
  in the mock, that stale messages are ignored and that a route change
  supersedes a delayed reply without repeating the origin request.

A manual scan reads one permitted top-level HTTP(S) document. The observer runs only when monitoring is enabled.
It batches mutations for 80 ms from the first change. This is a scheduling
choice, not a measured latency guarantee. A visible form has a nonzero
bounding rectangle and visible computed visibility. It may still be offscreen
or obscured. CSS-only changes without a mutation may go unnoticed.

The observer checks neither frames nor shadow trees. More than one form or
an unassociated password input gives incomplete evidence. Declared actions
do not establish scripted submission destinations. No input values or page
text enter the summary. Test only with inert fixtures in an isolated profile.

This is post-load reassessment. It cannot prevent the initial request.
The current FastAPI adapter scores only the origin. Without a form detector,
a new form retains an existing warning or yields UNKNOWN. Live extension
messaging, integrated detector behavior and warning latency remain unverified.
