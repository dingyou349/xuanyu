import sqlite3
import os
import json
import gzip
import sys

sys.stdout.reconfigure(encoding='utf-8')

src_dir = r'.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/astropy/astrostudy/xuanshi/data'
out_dir = r'web/public/data/xuanshi'
os.makedirs(out_dir, exist_ok=True)

ed_path = os.path.join(src_dir, 'editorial.sqlite')
pub_path = os.path.join(src_dir, 'public_data.sqlite')

print(f"Reading from {src_dir}...")
ed_conn = sqlite3.connect(ed_path)
pub_conn = sqlite3.connect(pub_path)
ed_conn.row_factory = sqlite3.Row
pub_conn.row_factory = sqlite3.Row

# 1. Techniques
techniques = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, pinyin, alt_names, category, one_liner, body_md, cover_icon, accent_color FROM technique ORDER BY id").fetchall()]

# 2. Celestial terms
celestial_terms = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, alt_names, one_liner, body_md, cover_icon, accent_color, catalog_omen_canonical FROM celestial_term ORDER BY id").fetchall()]

# 3. Dynasty terms
dynasty_terms = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, span_start, span_end, one_liner, body_md, cover_icon, accent_color, catalog_macro FROM dynasty_term ORDER BY span_start").fetchall()]

# 4. Stories
stories = [dict(r) for r in ed_conn.execute("SELECT id, slug, title, subtitle, summary, body_md, cover_icon, accent_color, channel_id, primary_figure_slug, primary_technique_slug, dynasty, period_label, reading_minutes FROM story ORDER BY id").fetchall()]

# 5. Daily picks
daily_picks = [dict(r) for r in ed_conn.execute("SELECT date_key, pick_kind, pick_ref, title, blurb, note FROM daily_pick ORDER BY date_key DESC").fetchall()]

# 6. Figures
raw_figures = [dict(r) for r in ed_conn.execute("SELECT id, slug, name, pinyin, alt_names, dynasty, birth_year, death_year, one_liner, biography_md, cover_icon, accent_color, catalog_tag_value, status FROM figure ORDER BY (birth_year IS NULL), birth_year, name").fetchall()]

# 7. Translations map for events
trans_map = {}
for r in ed_conn.execute("SELECT source_ref, modern_text FROM translation WHERE source_kind='event_card' AND status='published'").fetchall():
    trans_map[r['source_ref']] = r['modern_text']

# 8. Events
raw_events = pub_conn.execute("SELECT event_id, tradition, history, volume_no, citation, title, period, region, dynasty, operators, targets, techniques, trigger, procedure, outcome, evidence, original_text FROM xuanxue_event").fetchall()
events = []
for r in raw_events:
    ev = dict(r)
    if ev['event_id'] in trans_map:
        ev['modern_text'] = trans_map[ev['event_id']]
    events.append(ev)

# 9. Celestial events
# Align 1:1 with upstream celestial.py and period.py
try:
    runtime_astropy = os.path.abspath(r'.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/astropy')
    if os.path.isdir(runtime_astropy) and runtime_astropy not in sys.path:
        sys.path.insert(0, runtime_astropy)
    from astrostudy.xuanshi.celestial import effective_year, fold_to_canonical, effective_dynasty
except Exception as e:
    print(f"Warning: could not import from upstream astropy: {e}")
    import re
    def _modern_year(md):
        if not md: return None
        m = re.match(r"^(-?\d{1,5})-", str(md))
        return int(m.group(1)) if m else None
    def effective_year(date_phrase, stored_year, modern_date):
        if stored_year is not None: return stored_year
        return _modern_year(modern_date)
    def fold_to_canonical(omen):
        return omen or "其它"
    def effective_dynasty(dynasty, year):
        return dynasty

raw_ce = pub_conn.execute(
    "SELECT event_id, history, volume_no, paragraph_no, citation, date_phrase, era, year, dynasty, "
    "omen, omen_raw, subject, action, target, original, modern, modern_date, modern_date_disp, "
    "modern_precision, routing_theme, julian_date, row_index "
    "FROM celestial_event ORDER BY year IS NULL, year, modern_date, history, row_index"
).fetchall()

celestial_events = []
for r in raw_ce:
    d = dict(r)
    stored_y = d.get('year')
    eff_y = effective_year(d.get('date_phrase'), stored_y, d.get('modern_date'))
    d['stored_year'] = stored_y
    d['year'] = eff_y
    d['omen'] = fold_to_canonical(d.get('omen') or d.get('omen_raw'))
    d['dynasty'] = effective_dynasty(d.get('dynasty'), eff_y)
    celestial_events.append(d)

# Stable sort matching upstream: hits.sort(key=lambda h: (h[1] is None, h[1] if h[1] is not None else 0))
celestial_events.sort(key=lambda h: (h['year'] is None, h['year'] if h['year'] is not None else 0))

# Calculate Summary Counts
by_tradition = {}
for e in events:
    trad = e.get('tradition') or '正史'
    by_tradition[trad] = by_tradition.get(trad, 0) + 1

# Extract curated/top figures with biography
KEY_FIGURE_NAMES = {
    '鬼谷子', '严君平', '京房', '郭璞', '管辂', '陶弘景', '袁天罡', '李淳风', '一行', '李虚中',
    '司马承祯', '邵雍', '陈抟', '徐子平', '麻衣道者', '杨筠松', '廖瑀', '赖布衣', '刘伯温', '万民英',
    '丘处机', '焦延寿', '东方朔', '董仲舒', '诸葛亮', '王充', '张衡', '葛洪', '孙思邈', '王重阳',
    '张果', '张道陵', '许逊', '魏伯阳', '葛玄', '陆修静', '寇谦之', '司马季主', '张良', '姜子牙',
    '伍子胥', '范蠡', '单襄公', '师旷', '鲁班', '甘德', '石申', '邹衍', '桑弘羊', '汉武帝',
    '刘安', '班固', '司马迁', '刘向', '刘歆', '扬雄', '桓谭', '王符', '崔寔', '徐岳',
    '赵爽', '刘徽', '祖冲之', '信都芳', '刘焯', '刘炫', '傅仁均', '僧一行', '瞿昙悉达', '李淳风',
    '一行和尚', '王希明', '楚衍', '周琮', '沈括', '卫朴', '苏颂', '韩显符', '郭守敬', '王恂',
    '许衡', '杨忠辅', '统天历', '赵知微', '何承天', '祖暅', '张子信', '刘孝标', '干宝', '陶潜',
    '纪晓岚', '黄百家', '任铁樵', '沈孝瞻', '陈素庵', '余春台', '蒋大鸿', '章仲山', '沈竹礽', '谈养吾'
}

top_figures = []
for f in raw_figures:
    # Top figures are either in key names or have rich biography or one_liner
    is_key = f['name'] in KEY_FIGURE_NAMES or any(k in f['name'] for k in ['袁天罡', '李淳风', '邵雍', '刘基', '刘伯温', '管辂', '郭璞', '徐子平', '李虚中', '陈抟'])
    if is_key or (f.get('biography_md') and len(f['biography_md']) > 200) or (f.get('one_liner') and len(f['one_liner']) > 15):
        top_figures.append(f)

# Sort top figures so the absolute masters come first
def figure_priority(f):
    name = f['name']
    if name in KEY_FIGURE_NAMES:
        return 0
    if f.get('biography_md'):
        return 1
    return 2

top_figures.sort(key=figure_priority)

# Select featured events (across dynasties and traditions)
featured_events = []
# Pick high evidence events first
high_ev = [e for e in events if e.get('evidence') == '高']
med_ev = [e for e in events if e.get('evidence') == '中']
featured_events = high_ev[:350] + med_ev[:150]

# Select featured celestial events (important omens: supernovas, major eclipses, planets)
featured_celestial = []
supernovas = [c for c in celestial_events if '客星' in (c.get('omen') or '') or '彗' in (c.get('omen') or '') or '孛' in (c.get('omen') or '')]
conjunctions = [c for c in celestial_events if '聚' in (c.get('omen') or '') or '守' in (c.get('omen') or '') or '犯' in (c.get('omen') or '')]
eclipses = [c for c in celestial_events if '食' in (c.get('omen') or '')]
featured_celestial = supernovas[:200] + conjunctions[:150] + eclipses[:150]

# All unique histories / books
histories = sorted(list(set(e.get('history') for e in events if e.get('history'))))

# Core package
core_bundle = {
    'summary': {
        'counts': {
            'xuanxue_events': len(events),
            'celestial_events': len(celestial_events),
            'map_points': 48,
            'figures_total': len(raw_figures),
            'stories_count': len(stories),
            'techniques_count': len(techniques),
            'dynasties_count': len(dynasty_terms),
            'celestial_terms_count': len(celestial_terms),
            'histories_count': len(histories)
        },
        'events_by_tradition': by_tradition,
        'histories': histories
    },
    'techniques': techniques,
    'celestial_terms': celestial_terms,
    'dynasty_terms': dynasty_terms,
    'stories': stories,
    'daily_picks': daily_picks,
    'top_figures': top_figures[:120],
    'featured_events': featured_events,
    'featured_celestial': featured_celestial
}

core_file = os.path.join(out_dir, 'xuanshi_core.json')
with open(core_file, 'w', encoding='utf-8') as f:
    json.dump(core_bundle, f, ensure_ascii=False)
print(f"Written {core_file} ({os.path.getsize(core_file) / 1024:.1f} KB)")

# All figures list (compact for search and directory)
figures_compact = []
for f in raw_figures:
    figures_compact.append({
        'id': f['id'],
        'slug': f['slug'],
        'name': f['name'],
        'pinyin': f.get('pinyin') or '',
        'alt_names': f.get('alt_names') or '',
        'dynasty': f.get('dynasty') or '',
        'birth_year': f.get('birth_year'),
        'death_year': f.get('death_year'),
        'one_liner': f.get('one_liner') or '',
        'cover_icon': f.get('cover_icon') or '印',
        'has_bio': bool(f.get('biography_md'))
    })

figures_file = os.path.join(out_dir, 'all_figures.json')
with open(figures_file, 'w', encoding='utf-8') as f:
    json.dump(figures_compact, f, ensure_ascii=False)
print(f"Written {figures_file} ({os.path.getsize(figures_file) / 1024:.1f} KB)")

# Also write full figures dictionary for on-demand biography lookups
figures_bio_map = {f['slug']: f for f in raw_figures}
bio_file = os.path.join(out_dir, 'figures_full.json')
with open(bio_file, 'w', encoding='utf-8') as f:
    json.dump(figures_bio_map, f, ensure_ascii=False)
print(f"Written {bio_file} ({os.path.getsize(bio_file) / 1024 / 1024:.1f} MB)")

# All events
events_file = os.path.join(out_dir, 'all_events.json')
with open(events_file, 'w', encoding='utf-8') as f:
    json.dump(events, f, ensure_ascii=False)
print(f"Written {events_file} ({os.path.getsize(events_file) / 1024 / 1024:.1f} MB)")

# All celestial events
celestial_file = os.path.join(out_dir, 'all_celestial.json')
with open(celestial_file, 'w', encoding='utf-8') as f:
    json.dump(celestial_events, f, ensure_ascii=False)
print(f"Written {celestial_file} ({os.path.getsize(celestial_file) / 1024 / 1024:.1f} MB)")

# 10. Timeline data
try:
    from astrostudy.xuanshi import queries
    timeline_data = queries.timeline()
    tl_file = os.path.join(out_dir, 'timeline_data.json')
    with open(tl_file, 'w', encoding='utf-8') as f:
        json.dump(timeline_data, f, ensure_ascii=False)
    print(f"Written {tl_file} ({os.path.getsize(tl_file) / 1024:.1f} KB)")
except Exception as e:
    print(f"Warning: could not generate timeline_data from queries: {e}")

print("All XuanShi data assets generated successfully!")

