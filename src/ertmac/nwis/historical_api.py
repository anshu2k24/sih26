"""
eRTMAC NWIS Historical API wrapper.
Re-exports NWISHistoricalAPI from scripts/nwis_api.py into the ertmac package namespace.
"""
import sys
from pathlib import Path

# Ensure scripts directory is on sys.path
_REPO_ROOT = Path(__file__).resolve().parent.parent.parent.parent
_SCRIPTS_DIR = _REPO_ROOT / "scripts"
if str(_SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS_DIR))
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

try:
    from scripts.nwis_api import NWISHistoricalAPI, EVENT_COLUMNS
except ImportError:
    try:
        from nwis_api import NWISHistoricalAPI, EVENT_COLUMNS  # type: ignore[import-not-found]
    except ImportError:
        # Fallback definition if scripts/nwis_api.py is not reachable
        EVENT_COLUMNS = [
            'event_episode_id', 'well_id', 'wellbore_id', 'organization_id',
            'event_type', 'event_domain', 'onset_timestamp', 'onset_md',
            'onset_tvd', 'primary_evidence', 'mitigation_text', 'resolution_text',
            'primary_source_record', 'is_verified'
        ]
        class NWISHistoricalAPI:  # type: ignore
            def __init__(self, verified_events_path=None):
                self.df_events = None

__all__ = ["NWISHistoricalAPI", "EVENT_COLUMNS"]
