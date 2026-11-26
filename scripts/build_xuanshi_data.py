import sqlite3
import os
import json
import gzip
import sys

sys.stdout.reconfigure(encoding='utf-8')

src_dir = r'.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/astropy/astrostudy/xuanshi/data'
ed_conn = sqlite3.connect(os.path.join(src_dir, 'editorial.sqlite'))
pub_conn = sqlite3.connect(os.path.join(src_dir, 'public_data.sqlite'))
ed_conn.row_factory = sqlite3.Row
pub_conn.row_factory = sqlite3.Row

# 1. Techniques (12 rows)
techniques = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, pinyin, alt_names, category, one_liner, body_md, cover_icon, accent_color FROM technique ORDER BY id").fetchall()]

# 2. Celestial terms (14 rows)
celestial_terms = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, alt_names, one_liner, body_md, cover_icon, accent_color, catalog_omen_canonical FROM celestial_term ORDER BY id").fetchall()]

# 3. Dynasty terms (22 rows)
dynasty_terms = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, span_start, span_end, one_liner, body_md, cover_icon, accent_color, catalog_macro FROM dynasty_term ORDER BY span_start").fetchall()]

# 4. Stories (50 rows)
stories = [dict(r) for r in ed_conn.execute("SELECT id, slug, title, subtitle, summary, body_md, cover_icon, accent_color, channel_id, primary_figure_slug, primary_technique_slug, dynasty, period_label, reading_minutes FROM story ORDER BY id").fetchall()]

# 5. Daily picks (6 rows)
daily_picks = [dict(r) for r in ed_conn.execute("SELECT date_key, pick_kind, pick_ref, title, blurb, note FROM daily_pick ORDER BY date_key DESC").fetchall()]

# 6. Figures (3469 rows)
# We can take all figures with basic info, and top featured figures with full biography
all_figures = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, pinyin, alt_names, dynasty, birth_year, death_year, one_liner, biography_md, cover_icon, accent_color, catalog_tag_value, status FROM figure ORDER BY id").fetchall()]

# 7. Translations map for events
trans_map = {}
for r in ed_conn.execute("SELECT source_ref, modern_text FROM translation WHERE source_kind='event_card' AND status='published'").fetchall():
    trans_map[r['source_ref']] = r['modern_text']

# 8. Events (7921 rows)
raw_events = pub_conn.execute("SELECT event_id, tradition, history, volume_no, citation, title, period, region, dynasty, operators, targets, techniques, trigger, procedure, outcome, evidence, original_text FROM xuanxue_event").fetchall()
events = []
for r in raw_events:
    ev = dict(r)
    if ev['event_id'] in trans_map:
        ev['modern_text'] = trans_map[ev['event_id']]
    events.append(ev)

# 9. Celestial events (27196 rows)
raw_ce = pub_conn.execute("SELECT event_id, history, volume_no, citation, date_phrase, era, year, dynasty, omen, subject, action, target, original, modern, modern_date, modern_date_disp, modern_precision FROM celestial_event").fetchall()
celestial_events = [dict(r) for r in raw_ce]

print(f"Loaded: {len(techniques)} techniques, {len(celestial_terms)} terms, {len(dynasty_terms)} dynasties, {len(stories)} stories, {len(all_figures)} figures, {len(events)} events, {len(celestial_events)} celestial events")
