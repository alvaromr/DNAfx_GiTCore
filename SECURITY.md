# Security policy

## Reporting a vulnerability

Report it privately through GitHub's private vulnerability reporting: the **Security** tab of this repository, then
**Report a vulnerability**. Please do not open a public issue for it.

Say what an attacker can do, and how to reproduce it. This is a personal project kept in spare time, so there is no
promised response time.

## Supported versions

Only the latest commit of `main`.

## Scope

The dashboard is a page served by `scripts/serve.js` on 127.0.0.1, which answers only requests addressed to it, and
it changes the pedal's memory over USB only after a second click. Relevant reports include a way for another machine
or a web page to read what the server serves, to drive the pedal without the user's action, or to run code through a
`.phb`, a backup or another file the page reads.
