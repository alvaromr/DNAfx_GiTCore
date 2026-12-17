# Each user's opinions on their presets live in a git-ignored AGENTS.local.md

**Decided by:** the owner, on 2026-11-24; revisited on 2026-12-16, before publishing the repo.

**Practice set aside:** every versioned artifact is agnostic of the individual developer, and the developer's own
notes never enter the repo, not even as a git-ignored `.local` file (best-software, `references/repository.md`,
«Hygiene»).

**Decision:** how a user hears each of their presets (what they like, what sounds off) may go in `AGENTS.local.md`
at the repo root. `.gitignore` keeps it out of git, and `AGENTS.md` tells agents to read it if it exists, saying that
a fresh clone does not have it.

**Why the value is not at stake:** the rule protects changeability for other contributors and a safe publication.
The file is never versioned, so no clone or history holds anyone's opinions. The slot is the same for every clone,
like `data/`, which holds each user's own presets: an agent tuning a user's presets needs that user's opinions, and a
clone without the file loses nothing, because the guide says it may be missing.

**Revisited on 2026-12-16:** the repo was to be published, and the guide named the file as the owner's, so it pointed
other contributors to a file they do not have. The guide now describes the file as each user's own and optional.
