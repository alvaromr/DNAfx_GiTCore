# The owner's presets, backups and notes live in data/, outside git

**Decided by:** the owner, on 2026-11-25.

**Decision:** git holds only the app: the code, its tests, its tools and the factory backup the app loads
(`src/factory/`). The owner's presets, backups, research notes and reports go to `data/`, which `.gitignore` ignores;
so does the owner's test riff, `data/riff.wav`, since 2026-12-03.
`data/` is a git repository of its own, local and with no remote, so that a preset can still be taken back to an
earlier version. The history before 2026-11-25 held the files that were committed then. The repo is published from
a single squashed commit (decided on 2026-12-17), and the earlier history was not kept, so no copy holds those files.

**Why:**

- A clone, or a publication, carries none of the owner's material, nor the presets adapted from guitarpatches.com,
  whose licence was not checked.
- The gate gives the same result in any clone: the tests read only `test/fixtures/`, and `pnpm check:data` checks
  `data/` apart.
- The local repository with no remote keeps the owner's undo without adding a copy that could leak.

**Rejected alternatives:**

- Ignoring `presets/` and `backup/` where they were: git overwrites an ignored file that an old commit tracks when
  that commit is checked out (`git checkout`, `git bisect`), and deletes it when going back. `data/` was never
  tracked, so this cannot happen to it.
- A data folder outside the repo, set by a variable: more code and tests while `data/` is enough.
- Copying some of the owner's presets into the test fixtures: they would stay in git.

**Risk:** `git clean -X` deletes what git ignores, `data/` included (`README.md`, «Your data»).
