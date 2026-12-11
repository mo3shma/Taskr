-- One-off cleanup: when an imported placeholder member (id ph_*) has exactly one real account with the same name,
-- move its tasks to that account and drop the placeholder.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.id AS ph, (array_agg(u.id))[1] AS real
    FROM "user" p
    JOIN "user" u ON lower(u.name) = lower(p.name) AND u.id NOT LIKE 'ph\_%'
    WHERE p.id LIKE 'ph\_%'
    GROUP BY p.id
    HAVING count(u.id) = 1
  LOOP
    DELETE FROM task_assignees a USING task_assignees b WHERE a.user_id = r.ph AND b.user_id = r.real AND b.task_id = a.task_id;
    UPDATE task_assignees SET user_id = r.real WHERE user_id = r.ph;
    UPDATE tasks SET created_by = r.real WHERE created_by = r.ph;
    DELETE FROM "user" WHERE id = r.ph;
  END LOOP;
END $$;
