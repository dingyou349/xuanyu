import sqlite3
import os
import json
import gzip

d = r'.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/astropy/astrostudy/xuanshi/data'
ed_conn = sqlite3.connect(os.path.join(d, 'editorial.sqlite'))
pub_conn = sqlite3.connect(os.path.join(d, 'public_data.sqlite'))
ed_conn.row_factory = sqlite3.Row
pub_conn.row_factory = sqlite3.Row

# 1. techniques
techniques = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, pinyin, alt_names, category, one_liner, body_md, cover_icon, accent_color FROM technique ORDER BY id").fetchall()]
# 2. celestial_terms
celestial_terms = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, alt_names, one_liner, body_md, cover_icon, accent_color, catalog_omen_canonical FROM celestial_term ORDER BY id").fetchall()]
# 3. dynasty_terms
dynasty_terms = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, span_start, span_end, one_liner, body_md, cover_icon, accent_color, catalog_macro FROM dynasty_term ORDER BY span_start").fetchall()]
# 4. stories
stories = [dict(r) for r in ed_conn.execute("SELECT id, slug, title, subtitle, summary, body_md, cover_icon, accent_color, channel_id, primary_figure_slug, primary_technique_slug, dynasty, period_label, reading_minutes FROM story ORDER BY id").fetchall()]
# 5. daily_picks
daily_picks = [dict(r) for r in ed_conn.execute("SELECT date_key, pick_kind, pick_ref, title, blurb, note FROM daily_pick ORDER BY date_key DESC").fetchall()]
# 6. figures
figures = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, pinyin, alt_names, dynasty, birth_year, death_year, one_liner, biography_md, cover_icon, accent_color, catalog_tag_value, status FROM figure ORDER BY id").fetchall()]

editorial_data = {
    'techniques': techniques,
    'celestial_terms': celestial_terms,
    'dynasty_terms': dynasty_terms,
    'stories': stories,
    'daily_picks': daily_picks,
    'figures': figures
}
ed_json = json.dumps(editorial_data, ensure_ascii=False)
print(f"Editorial JSON size: {len(ed_json.encode('utf-8')) / 1024 / 1024:.2f} MB")
ed_gz = gzip.compress(ed_json.encode('utf-8'))
print(f"Editorial GZIP size: {len(ed_gz) / 1024 / 1024:.2f} MB")

# Events
events = [dict(r) for r in pub_conn.execute("SELECT event_id, tradition, history, volume_no, citation, title, period, region, dynasty, operators, targets, techniques, trigger, procedure, outcome, evidence, original_text FROM xuanxue_event").fetchall()]
ev_json = json.dumps(events, ensure_ascii=False)
print(f"Events ({len(events)}) JSON size: {len(ev_json.encode('utf-8')) / 1024 / 1024:.2f} MB")
ev_gz = gzip.compress(ev_json.encode('utf-8'))
print(f"Events GZIP size: {len(ev_gz) / 1024 / 1024:.2f} MB")

# Celestial events
celestial_events = [dict(r) for r in pub_conn.execute("SELECT event_id, history, volume_no, citation, date_phrase, era, year, dynasty, omen, subject, action, target, original, modern, modern_date, modern_date_disp, modern_precision FROM celestial_event").fetchall()]
ce_json = json.dumps(celestial_events, ensure_ascii=False)
print(f"Celestial ({len(celestial_events)}) JSON size: {len(ce_json.encode('utf-8')) / 1024 / 1024:.2f} MB")
ce_gz = gzip.compress(ce_json.encode('utf-8'))
print(f"Celestial GZIP size: {len(ce_gz) / 1024 / 1024:.2f} MB")
