"""Shared path handling for the scripts in this directory.

The scripts run straight from a checkout (no install needed): importing this module puts the
engine directory on ``sys.path`` so that ``import spacerad`` resolves to the package next to it.
"""
import os
import sys

ENGINE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO_DIR = os.path.dirname(ENGINE_DIR)
DATA_DIR = os.path.join(REPO_DIR, 'data')
SHIELD_DIR = os.path.join(ENGINE_DIR, 'spacerad', 'data', 'shield')

if ENGINE_DIR not in sys.path:
    sys.path.insert(0, ENGINE_DIR)


def output_path(out, default_name):
    """Resolve ``--out``: None means ``<repo>/data/<default_name>``; a directory gets the default
    file name appended. The parent directory is created."""
    path = os.path.join(DATA_DIR, default_name) if out is None else os.path.expanduser(out)
    if os.path.isdir(path):
        path = os.path.join(path, default_name)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    return path
