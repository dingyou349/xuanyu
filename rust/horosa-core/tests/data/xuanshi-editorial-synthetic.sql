-- Small complementary source-backed fixture. The real editorial database has
-- no technique links, story tags, or unpublished channels, so these rows exercise
-- the same original endpoint queries on relationships absent from that bundle.
CREATE TABLE channel (
  id INTEGER PRIMARY KEY, slug TEXT, name TEXT, icon TEXT, accent_color TEXT,
  sort_order INTEGER, is_published INTEGER
);
INSERT INTO channel VALUES
  (1, 'visible', 'Visible', 'V', '#123', 2, 1),
  (2, 'hidden', 'Hidden', 'H', '#456', 1, 0);

CREATE TABLE story (
  id INTEGER PRIMARY KEY, slug TEXT, title TEXT, subtitle TEXT, summary TEXT,
  body_md TEXT, body_html TEXT, channel_id INTEGER, primary_figure_slug TEXT,
  primary_technique_slug TEXT, dynasty TEXT, status TEXT, published_at TEXT,
  updated_at TEXT
);
INSERT INTO story VALUES
  (1, 'alpha', 'A title', 'A subtitle', 'A summary', 'Complete **alpha**',
   '<b>alpha</b>', 2, 'fig-a', 'tech-a', '唐', 'published', '2020-01-01', '2020-01-03'),
  (2, 'beta', 'B title', NULL, 'B summary', 'Complete beta', NULL, 1, NULL,
   NULL, '宋', 'draft', NULL, '2020-01-02'),
  (3, 'gamma', 'C title', NULL, 'C summary', 'Complete gamma', NULL, 1, NULL,
   NULL, '宋', 'published', '2020-01-02', '2020-01-02');

CREATE TABLE story_source (
  id INTEGER PRIMARY KEY, story_id INTEGER, source_kind TEXT, source_ref TEXT,
  citation_label TEXT, quote_excerpt TEXT, sort_order INTEGER
);
INSERT INTO story_source VALUES
  (5, 2, 'event', 'later', 'Second', 'two', 3),
  (3, 2, 'event', 'first', 'First', 'one', 1),
  (4, 2, 'book', 'same-order', 'Also first', 'three', 1);
CREATE TABLE content_tag (id INTEGER PRIMARY KEY, slug TEXT, name TEXT, kind TEXT);
INSERT INTO content_tag VALUES (10, 'tag-one', 'One', 'subject'), (20, 'tag-two', 'Two', 'subject');
CREATE TABLE story_tag (story_id INTEGER, tag_id INTEGER);
INSERT INTO story_tag VALUES (2, 20), (2, 10);

CREATE TABLE technique (
  id INTEGER PRIMARY KEY, slug TEXT, name TEXT, category TEXT, body_md TEXT, status TEXT
);
INSERT INTO technique VALUES
  (1, 'tech-a', 'A technique', 'core', 'Complete technique', 'draft'),
  (2, 'tech-b', 'B technique', 'core', 'Another technique', 'published');
CREATE TABLE technique_link (
  technique_id INTEGER, link_kind TEXT, link_ref TEXT, note TEXT, sort_order INTEGER
);
INSERT INTO technique_link VALUES
  (1, 'book', 'last', 'Last', 5), (1, 'event', 'first', 'First', 1);
