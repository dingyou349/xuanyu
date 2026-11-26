import sqlite3
import os
import json
import sys

sys.stdout.reconfigure(encoding='utf-8')

src_dir = r'C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy\xuanshi\data'
dest_dir = r'c:\Users\mi\Desktop\Horosa\horosa-mobile\web\public\data\xuanshi'

print("Opening databases...")
ed_conn = sqlite3.connect(os.path.join(src_dir, 'editorial.sqlite'))
pub_conn = sqlite3.connect(os.path.join(src_dir, 'public_data.sqlite'))
ed_conn.row_factory = sqlite3.Row
pub_conn.row_factory = sqlite3.Row

# 1. translations for events
print("Loading translations...")
trans_map = {}
for r in ed_conn.execute("SELECT source_ref, original_text, modern_text, status FROM translation WHERE source_kind='event_card'").fetchall():
    trans_map[r['source_ref']] = dict(r)

# 2. events metadata
print("Loading events...")
events_map = {}
for r in pub_conn.execute("SELECT event_id, history, volume_no, citation, title, period, region, dynasty, operators, targets, techniques, trigger, procedure, outcome, evidence, original_text FROM xuanxue_event").fetchall():
    events_map[r['event_id']] = dict(r)

# 3. figure_links
print("Loading figure links...")
from collections import defaultdict
fig_links = defaultdict(list)
for r in ed_conn.execute("SELECT figure_id, link_kind, link_ref, note, sort_order FROM figure_link ORDER BY sort_order").fetchall():
    fig_links[r['figure_id']].append(dict(r))

# 4. stories
print("Loading stories...")
stories = [dict(r) for r in ed_conn.execute("SELECT id, slug, title, subtitle, summary, body_md, cover_icon, accent_color, channel_id, primary_figure_slug, primary_technique_slug, dynasty, period_label, reading_minutes FROM story ORDER BY id").fetchall()]

# 5. build full figure map
print("Building full figures dictionary...")
figures_dict = {}
all_figures_summary = []

for r in ed_conn.execute("SELECT id, slug, name, pinyin, alt_names, dynasty, birth_year, death_year, one_liner, biography_md, biography_html, cover_icon, accent_color, catalog_tag_value, status FROM figure ORDER BY (birth_year IS NULL), birth_year, name").fetchall():
    d = dict(r)
    fid = d['id']
    links = fig_links.get(fid, [])
    d['links'] = links
    
    # related events
    rel_events = []
    for l in links:
        if l['link_kind'] == 'event':
            eid = l['link_ref']
            meta = events_map.get(eid, {})
            tr = trans_map.get(eid)
            rel_events.append({
                'event_id': eid,
                'title': meta.get('title') or l['note'] or '未命名事件',
                'history': meta.get('history'),
                'volume_no': meta.get('volume_no'),
                'volume': meta.get('volume_no'),
                'citation': meta.get('citation'),
                'period': meta.get('period'),
                'region': meta.get('region'),
                'dynasty': meta.get('dynasty'),
                'evidence': meta.get('evidence'),
                'techniques': meta.get('techniques') or '',
                'operators': meta.get('operators') or '',
                'consultants': meta.get('consultants') or '',
                'targets': meta.get('targets') or '',
                'trigger': meta.get('trigger') or '',
                'procedure': meta.get('procedure') or '',
                'outcome': meta.get('outcome') or '',
                'original_text': (tr['original_text'] if tr else meta.get('original_text')) or '',
                'modern_text': (tr['modern_text'] if tr else '') or '',
            })
    d['related_events'] = rel_events
    
    # match stories
    fig_stories = []
    for s in stories:
        if s.get('primary_figure_slug') == d['slug'] or (d['name'] and len(d['name']) >= 2 and d['name'] in ((s.get('title') or '') + (s.get('summary') or ''))):
            fig_stories.append({'slug': s['slug'], 'title': s['title'], 'summary': s.get('summary', '')})
    if fig_stories:
        d['stories'] = fig_stories
        
    figures_dict[d['slug']] = d
    
    # also add summary item for all_figures.json
    all_figures_summary.append({
        'id': d['id'],
        'slug': d['slug'],
        'name': d['name'],
        'pinyin': d['pinyin'],
        'alt_names': d['alt_names'],
        'dynasty': d['dynasty'],
        'birth_year': d['birth_year'],
        'death_year': d['death_year'],
        'one_liner': d['one_liner'],
        'cover_icon': d['cover_icon'],
        'status': d['status'],
        'has_bio': bool(d['biography_html'] or d['biography_md']),
        'related_events_count': len(rel_events),
    })

print(f"Generated {len(figures_dict)} full figure entries.")

out_path = os.path.join(dest_dir, "figures_full.json")
with open(out_path, "w", encoding="utf-8") as f:
    json.dump(figures_dict, f, ensure_ascii=False)

sz_mb = round(os.path.getsize(out_path) / 1024 / 1024, 2)
print(f"Saved figures_full.json: {sz_mb} MB")

summary_path = os.path.join(dest_dir, "all_figures.json")
with open(summary_path, "w", encoding="utf-8") as f:
    json.dump(all_figures_summary, f, ensure_ascii=False)
sz_sum_mb = round(os.path.getsize(summary_path) / 1024 / 1024, 2)
print(f"Saved all_figures.json: {sz_sum_mb} MB")
