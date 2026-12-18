#!/usr/bin/env python3
"""Restore a staged OSTree repository without extracting paths outside repo/."""
import sys
import tarfile
from pathlib import Path

if len(sys.argv) != 3:
    raise SystemExit('Expected repository archive and destination directory')
archive_path, destination = sys.argv[1:]
if (Path(destination) / 'repo').exists():
    raise SystemExit('Destination already contains a repository')
with tarfile.open(archive_path, 'r:gz') as archive:
    for member in archive.getmembers():
        if not (member.name == 'repo' or member.name.startswith('repo/')):
            raise SystemExit('Unexpected repository archive member')
        if not (member.isfile() or member.isdir()):
            raise SystemExit('Repository archive contains a link or special file')
    archive.extractall(destination, filter='data')
