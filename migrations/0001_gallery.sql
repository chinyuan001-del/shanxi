CREATE TABLE IF NOT EXISTS gallery_items (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  event_date TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '' CHECK(length(caption) <= 500),
  image_data TEXT,
  image_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK(image_data IS NOT NULL OR image_url IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_gallery_event_date ON gallery_items(event_date DESC, created_at DESC);

INSERT OR IGNORE INTO gallery_items (id,title,event_date,caption,image_data,image_url,created_at,updated_at) VALUES
('seed-20260523-00000000-0000-0000-000000000001','擇法班讀書會','2026-05-23','',NULL,'https://i.ibb.co/vvg0WgMT/LINE-ALBUM-20260523-261208-10.jpg','2026-12-11T00:00:00.000Z','2026-12-11T00:00:00.000Z'),
('seed-20260507-00000000-0000-0000-000000000002','母親節活動','2026-05-07','',NULL,'https://i.ibb.co/6cgRXKWJ/LINE-ALBUM-1150507-261208-10.jpg','2026-12-11T00:00:00.000Z','2026-12-11T00:00:00.000Z'),
('seed-20211002-00000000-0000-0000-000000000003','雪廬山佛七香積花絮','2021-10-02','',NULL,'https://i.ibb.co/Xf3HR7M6/LINE-ALBUM-110-10-02-261208-12.jpg','2026-12-11T00:00:00.000Z','2026-12-11T00:00:00.000Z'),
('seed-20201205-00000000-0000-0000-000000000004','山西擇法班歲末聯誼','2020-12-05','',NULL,'https://i.ibb.co/4R7szYFD/LINE-ALBUM-1091205-261208-12.jpg','2026-12-11T00:00:00.000Z','2026-12-11T00:00:00.000Z');
