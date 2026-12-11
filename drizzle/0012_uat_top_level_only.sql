UPDATE "automations"
SET "conditions" = jsonb_set("conditions"::jsonb, '{all}', '[{"field":"isSubtask","cmp":"eq","value":"false"}]'::jsonb)
WHERE "template_key" = 'notion_completed_to_uat';
