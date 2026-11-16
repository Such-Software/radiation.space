"""Shared fixtures for the engine tests.

The tests run from a checkout without installing the package: the engine directory is put on
``sys.path`` here. Tests that need AP8/AE8 or IGRF through IRBEM carry the ``irbem`` marker and
skip, with the reason stated, when SpacePy is not installed.
"""
import os
import sys
from datetime import datetime, timezone

import pytest

ENGINE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO_DIR = os.path.dirname(ENGINE_DIR)
if ENGINE_DIR not in sys.path:
    sys.path.insert(0, ENGINE_DIR)

from spacerad import geomag, trapped   # noqa: E402


def pytest_configure(config):
    config.addinivalue_line('markers', 'irbem: needs SpacePy (IRBEM) for AP8/AE8, IGRF or SHIELDOSE-2')


def pytest_collection_modifyitems(config, items):
    if geomag.HAVE_IRBEM and trapped.HAVE_IRBEM:
        return
    skip = pytest.mark.skip(reason='SpacePy (IRBEM) is not installed: AP8/AE8, IGRF L shells and SHIELDOSE-2 '
                                   'are unavailable (pip install spacepy)')
    for item in items:
        if 'irbem' in item.keywords:
            item.add_marker(skip)


@pytest.fixture(scope='session')
def date():
    """Fixed evaluation date, so that planet positions and field epochs do not drift with the clock."""
    return datetime(2025, 1, 1, tzinfo=timezone.utc)


@pytest.fixture(scope='session')
def engine_dir():
    return ENGINE_DIR


@pytest.fixture(scope='session')
def repo_dir():
    return REPO_DIR
