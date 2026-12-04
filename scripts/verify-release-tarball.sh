#!/usr/bin/env bash
#
# Structural checks on a release tarball, run before it is compared with the
# tagged source and published. Called by .github/workflows/publish.yml and
# exercised against crafted tarballs by evals/test-agentic-surfaces.js.
#
# npm installs a tarball by stripping the first path component of every
# entry, whatever that component is called, and a later entry overwrites an
# earlier one. The publish workflow compares only package/ with the tag, so
# every entry must:
#   - have a name of printable ASCII with no backslash
#   - sit under package/
#   - have no empty, "." or ".." path segment
#   - appear exactly once
#   - be a regular file or a directory
# Anything else could install files the comparison never read.
#
# Usage: bash scripts/verify-release-tarball.sh path/to/package.tgz
# Exit:  0 accepted, 1 rejected, 2 usage error or unreadable archive.
#
# Works with GNU tar (CI) and bsdtar (macOS). The two print unusual names
# differently (GNU tar escapes them with backslashes, bsdtar prints raw
# bytes), which is why names are limited to printable ASCII without
# backslashes: both forms are then rejected.

set -euo pipefail
export LC_ALL=C

if [ "$#" -ne 1 ] || [ ! -f "$1" ]; then
  echo "usage: verify-release-tarball.sh <tarball.tgz>" >&2
  exit 2
fi

TARBALL="$1"
NAME=$(basename "$TARBALL")
# An explicit template makes BSD and GNU mktemp agree on honoring TMPDIR.
if ! WORK=$(mktemp -d "${TMPDIR:-/tmp}/verify-release-tarball.XXXXXX"); then
  echo "cannot create a working directory under ${TMPDIR:-/tmp}" >&2
  exit 2
fi
trap 'rm -rf "$WORK"' EXIT

if ! tar -tzf "$TARBALL" > "$WORK/entries" 2> /dev/null; then
  echo "$NAME cannot be listed as a gzip tar archive" >&2
  exit 2
fi
if ! tar -tvzf "$TARBALL" > "$WORK/listing" 2> /dev/null; then
  echo "$NAME cannot be listed as a gzip tar archive" >&2
  exit 2
fi

reject() {
  echo "$NAME $1:"
  cat "$WORK/rejected"
  exit 1
}

# Run grep with the given arguments, writing matches to $WORK/rejected.
# Succeeds when at least one line matched. A grep failure stops the script
# instead of passing as "no match".
found() {
  local status=0
  grep "$@" > "$WORK/rejected" || status=$?
  if [ "$status" -gt 1 ]; then
    echo "grep failed while checking $NAME" >&2
    exit 2
  fi
  [ "$status" -eq 0 ]
}

if [ ! -s "$WORK/entries" ]; then
  echo "$NAME has no entries"
  exit 1
fi
if found -vE '^[ -~]+$' "$WORK/entries" || found -F '\' "$WORK/entries"; then
  reject "has entry names that are not printable ASCII or contain a backslash"
fi
if found -vE '^package/' "$WORK/entries"; then
  reject "has entries outside package/"
fi
if found -E '//|(^|/)\.\.?(/|$)' "$WORK/entries"; then
  reject "has entries with empty, . or .. path segments"
fi
sort "$WORK/entries" | uniq -d > "$WORK/rejected"
if [ -s "$WORK/rejected" ]; then
  reject "lists entries more than once"
fi
if found -vE '^[-d]' "$WORK/listing"; then
  reject "has entries that are not regular files or directories"
fi

echo "$NAME: $(wc -l < "$WORK/entries" | tr -d ' ') entries, all regular files or directories under package/"
