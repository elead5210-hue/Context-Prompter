#!/usr/bin/env python3
"""Remove stray "// FILE: ..." marker lines from the top of project files.

Run from the repository root:

    python3 remove_file_markers.py --dry-run   # show what would change
    python3 remove_file_markers.py             # apply the change

Only the FIRST line of a file is touched, and only when it starts with
"// FILE:". Everything else in the file is left byte-for-byte as it was
(including line endings and any UTF-8 BOM). Binary files are skipped.
"""

import argparse
import os
import sys

MARKER = b"// FILE:"
BOM = b"\xef\xbb\xbf"

SKIP_DIRS = {
    ".git",
    "node_modules",
    "dist",
    "storybook-static",
    "coverage",
    ".yalc",
}


def strip_marker(data):
    """Return the data without its marker first line, or None if no marker."""
    bom = BOM if data.startswith(BOM) else b""
    body = data[len(bom):]

    if not body.startswith(MARKER):
        return None

    # Drop the first line, whatever its line ending (\n or \r\n).
    newline = body.find(b"\n")
    rest = b"" if newline == -1 else body[newline + 1:]
    return bom + rest


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="list the files that would change without modifying them",
    )
    parser.add_argument(
        "root",
        nargs="?",
        default=".",
        help="directory to scan (default: current directory)",
    )
    args = parser.parse_args()

    root = os.path.abspath(args.root)
    script_path = os.path.abspath(__file__)

    changed = []
    errors = []

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]

        for name in filenames:
            path = os.path.join(dirpath, name)
            if os.path.abspath(path) == script_path:
                continue

            try:
                with open(path, "rb") as handle:
                    data = handle.read()
            except OSError as exc:
                errors.append((path, str(exc)))
                continue

            if b"\x00" in data[:1024]:
                continue  # binary file

            updated = strip_marker(data)
            if updated is None:
                continue

            if not args.dry_run:
                try:
                    with open(path, "wb") as handle:
                        handle.write(updated)
                except OSError as exc:
                    errors.append((path, str(exc)))
                    continue

            changed.append(os.path.relpath(path, root))

    changed.sort()
    verb = "Would fix" if args.dry_run else "Fixed"
    for rel in changed:
        print(f"{verb}: {rel}")

    print()
    print(f"{verb} {len(changed)} file(s).")

    if errors:
        print(f"\n{len(errors)} file(s) could not be processed:", file=sys.stderr)
        for path, message in errors:
            print(f"  {os.path.relpath(path, root)}: {message}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())