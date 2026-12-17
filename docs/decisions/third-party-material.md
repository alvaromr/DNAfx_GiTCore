# Two manufacturer drawings and the factory presets stay in the public repo, without a licence

**Decided by:** the owner, on 2026-12-16, before publishing the repo.

**Practice set aside:** third-party material is used only under a licence compatible with the repo's (best-software,
`references/repository.md`, «Hygiene»).

**Decision:** these files stay in git with no licence from their owners, credited in `NOTICE.md` and excluded from
the MIT licence there and in `README.md`, «Licence»:

- `src/mixer-panel.png`, the mixer's panel from the Behringer Xenyx 802S quick start guide, drawn under the «Mesa»
  tab.
- `src/pedal-panel.svg`, the pedal's top view from the DNAfx GiT Core user manual, drawn under «Sistema de la
  pedalera».
- `src/factory/dnafx-backup-de-fabrica.json`, the 200 factory presets, which the page shows without a pedal and
  restores to go back to factory, and the three factory presets of `test/fixtures/presets/` the tests read.

**Value at stake:** truth. The practice keeps the repo's licence from claiming rights its author lacks, and keeps a
borrowed mark from suggesting who stands behind the project.

**Why it is not at stake:** `NOTICE.md` and `README.md` say that these files are not covered by the MIT licence and
belong to their owners, so the licence claims nothing over them, and `NOTICE.md` says the project is not affiliated
with those brands. The repo is public only so that the people who use it can get it; in practice one person besides
the owner will. Replacing the drawings with new ones and the factory backup with each user's own would cost work that
this audience does not need.

**Risk:** the owners keep their rights, and may ask for the files to be removed. Removing them then means redrawing
both panels, and dropping the factory backup: the page would show nothing without a pedal until the user downloads
their own backup, and the tests would need fixtures of their own.

**Revisit:** if the repo gets other users or contributors, or an owner asks.
