INSERT INTO "task_options" ("kind", "name", "color") VALUES
  ('label', 'Marketing', '#c9a7ff'),
  ('label', 'Technical', '#ff8fb1'),
  ('label', 'Product Management', '#cfcfcf'),
  ('weight', 'Urgent', '#ff6b6b'),
  ('weight', 'High', '#ffa95c'),
  ('weight', 'Medium', '#ffd23f'),
  ('weight', 'Normal', '#7be0a0'),
  ('weight', 'Low', '#7be0a0'),
  ('tag', 'Mobile', '#c9a7ff'),
  ('tag', 'Website', '#7ab7ff'),
  ('tag', 'Improvement', '#ff8fb1'),
  ('region', 'Bangladesh', NULL), ('region', 'KSA', NULL), ('region', 'Senegal', NULL),
  ('region', 'Iraq', NULL), ('region', 'Tunisia', NULL), ('region', 'Morocco', NULL),
  ('region', 'Qatar', NULL), ('region', 'Kuwait', NULL), ('region', 'Oman', NULL),
  ('region', 'Burkina Faso', NULL), ('region', 'Pakistan', NULL), ('region', 'Egypt', NULL),
  ('region', 'Cote d''Ivoire', NULL), ('region', 'Madagascar', NULL), ('region', 'Bahrain', NULL),
  ('region', 'Jordan', NULL), ('region', 'Palestine', NULL), ('region', 'Romania', NULL)
ON CONFLICT ("kind", "name") DO NOTHING;
