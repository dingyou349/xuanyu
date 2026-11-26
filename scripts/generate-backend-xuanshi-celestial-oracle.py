#!/usr/bin/env python3
"""Record celestial RPC results from the reference Python and its complete SQLite bundle.

Usage: python scripts/generate-backend-xuanshi-celestial-oracle.py --reference-root PATH

The reference database is opened by its own immutable, read-only connector. The
fixture records source hashes so changes to either the code or data are visible.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import sys


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("rust/horosa-core/tests/fixtures/xuanshi-celestial-oracle.json"),
    )
    args = parser.parse_args()
    root = args.reference_root.resolve()
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(root / "astropy"))
    from astrostudy.xuanshi import celestial, textquery

    # The public service maps these payload fields to the domain functions.
    cases = [
        ("celestial_first_page", "celestial", {"page_size": 3},
         lambda: celestial.list_events(page_size=3)),
        ("celestial_southern_song", "celestial",
         {"dynasty": "南宋", "omen": "日食", "page": 2, "pageSize": 3},
         lambda: celestial.list_events(dynasty="南宋", omen="日食", page=2, page_size=3)),
        ("celestial_year_and_crosswalk", "celestial",
         {"yearFrom": 1000, "yearTo": 1010, "hasCrosswalk": True, "page_size": 3},
         lambda: celestial.list_events(year_from=1000, year_to=1010, has_crosswalk=True, page_size=3)),
        ("celestial_search_alternatives", "celestial",
         {"q": "月食", "q_any": ["日有食之"], "history": "宋史", "page_size": 3},
         lambda: celestial.list_events(keyword=textquery.merge("月食", ["日有食之"]), history="宋史", page_size=3)),
        ("celestial_empty_chapter", "celestial", {"in_chapter": True, "page": 0},
         lambda: celestial.list_events(in_chapter=True, page=0)),
        ("celestial_corrected_era", "celestial_event", {"event_id": "SJY-METEOR-00067"},
         lambda: celestial.get_event("SJY-METEOR-00067")),
        ("celestial_date_display_fallback", "celestial_event", {"event_id": "SONG-TW-00192"},
         lambda: celestial.get_event("SONG-TW-00192")),
        ("celestial_missing_event", "celestial_event", {"id": "no-such-event"},
         lambda: celestial.get_event("no-such-event")),
        ("micro_canonical_and_limit", "microchronology",
         {"history": "宋史", "omenType": "日食", "decade": 1100, "limit": 2},
         lambda: celestial.microchronology(history="宋史", omen_type="日食", decade=1100, limit=2)),
        ("micro_free_text", "microchronology", {"omen_type": "彗", "decade": 1000, "limit": 2},
         lambda: celestial.microchronology(omen_type="彗", decade=1000, limit=2)),
        ("micro_duplicate_ids_keep_distinct_text", "microchronology",
         {"history": "宋史", "omen_type": "羽林軍", "decade": 1160, "limit": 21},
         lambda: celestial.microchronology(history="宋史", omen_type="羽林軍", decade=1160, limit=21)),
        ("micro_negative_decade", "microchronology", {"omen": "其他", "decade": -140, "limit": 3},
         lambda: celestial.microchronology(omen_type="其他", decade=-140, limit=3)),
        ("micro_zero_limit", "microchronology", {"history": "宋史", "decade": 1100, "limit": 0},
         lambda: celestial.microchronology(history="宋史", decade=1100, limit=0)),
        ("decade_omens", "decade_omens", {}, celestial.decade_omens),
        ("term_profile", "celestial_term_profile", {"label": "日食"},
         lambda: celestial.term_profile("日食")),
        ("term_profile_empty", "celestial_term_profile", {"omen": "不存在"},
         lambda: celestial.term_profile("不存在")),
    ]
    sources = [
        "astropy/astrostudy/xuanshi/data/public_data.sqlite",
        "astropy/astrostudy/xuanshi/celestial.py",
        "astropy/astrostudy/xuanshi/omen.py",
        "astropy/astrostudy/xuanshi/fmt.py",
        "astropy/astrostudy/xuanshi/period.py",
        "astropy/astrostudy/xuanshi/textquery.py",
        "astropy/websrv/webxuanshisrv.py",
    ]
    fixture = {
        "reference": {"sha256": {name: sha256(root / name) for name in sources}},
        "cases": [
            {"name": name, "action": action, "payload": payload, "expected": invoke()}
            for name, action, payload, invoke in cases
        ],
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(fixture, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(cases)} reference cases to {args.output}")


if __name__ == "__main__":
    main()
