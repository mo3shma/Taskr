import {
  pgTable, pgEnum, text, timestamp, boolean, integer, doublePrecision, date, jsonb, primaryKey, uuid, uniqueIndex, index,
} from "drizzle-orm/pg-core";

import { sql } from "drizzle-orm";
// ---------- Enums ----------
export const roleEnum = pgEnum("role", ["admin", "member", "viewer"]);

export const statusEnum = pgEnum("status", ["not_started", "in_progress", "done"]);
export const priorityEnum = pgEnum("priority", ["low", "medium", "high"]);
export const taskTypeEnum = pgEnum("task_type", ["default", "approval", "milestone"]);
export const assigneeRoleEnum = pgEnum("assignee_role", ["assignee", "collaborator"]);

// ---------- Auth tables (shape required by Better Auth) ----------
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: roleEnum("role").notNull().default("member"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ---------- Invites ----------
export const invites = pgTable("invites", {
  token: text("token").primaryKey(),
  email: text("email").notNull(),
  role: roleEnum("role").notNull().default("member"),
  invitedBy: text("invited_by").references(() => user.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---------- Admin-issued one-time password reset links (stored hashed) ----------
export const passwordResets = pgTable("password_resets", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---------- Boards (one per year) ----------
export const boards = pgTable("boards", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  year: integer("year").notNull(),
  slug: text("slug").notNull().unique(),
  // read-only boards (old years) reject edits; an admin turns this on
  readOnly: boolean("read_only").notNull().default(false),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Board sections (columns). `key` is what tasks.section stores; the name and colour are editable per board.
export const boardSections = pgTable("board_sections", {
  id: uuid("id").primaryKey().defaultRandom(),
  boardId: uuid("board_id").notNull().references(() => boards.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#dcdad4"),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("board_sections_board_key").on(t.boardId, t.key)]);

// ---------- Projects and tasks ----------
export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  boardId: uuid("board_id").references(() => boards.id),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").notNull().default("active"),
  color: text("color").notNull().default("#7ab7ff"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// User-editable option lists: kind = label | tag | region | weight
export const taskOptions = pgTable("task_options", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").notNull(),
  name: text("name").notNull(),
  color: text("color"),
}, (t) => [uniqueIndex("task_options_kind_name").on(t.kind, t.name)]);

export const tasks = pgTable("tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  boardId: uuid("board_id").references(() => boards.id),
  title: text("title").notNull(),
  description: text("description"),
  section: text("section"),
  status: statusEnum("status").notNull().default("not_started"),
  priority: priorityEnum("priority").notNull().default("medium"),
  taskType: taskTypeEnum("task_type").notNull().default("default"),
  dueStart: date("due_start"),
  dueEnd: date("due_end"),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
  parentId: uuid("parent_id"),
  position: doublePrecision("position").notNull().default(0),
  // Notion "Assignee_status": personal triage bucket (inbox | upcoming)
  triage: text("triage"),
  notionPageId: text("notion_page_id").unique(),
  notionSyncedAt: timestamp("notion_synced_at"),
  importBatchId: text("import_batch_id"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
}, (t) => [
  index("tasks_section_pos_idx").on(t.section, t.position),
  index("tasks_status_due_idx").on(t.status, t.dueEnd),
  index("tasks_project_idx").on(t.projectId),
  index("tasks_parent_idx").on(t.parentId),
  index("tasks_created_idx").on(t.createdAt),
]);

export const taskAssignees = pgTable("task_assignees", {
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  role: assigneeRoleEnum("role").notNull().default("assignee"),
}, (t) => [primaryKey({ columns: [t.taskId, t.userId] }), index("task_assignees_user_idx").on(t.userId)]);

export const taskOptionLinks = pgTable("task_option_links", {
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  optionId: uuid("option_id").notNull().references(() => taskOptions.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.taskId, t.optionId] }), index("task_option_links_option_idx").on(t.optionId)]);

export const taskDependencies = pgTable("task_dependencies", {
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  blockedById: uuid("blocked_by_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.taskId, t.blockedById] })]);

export const comments = pgTable("comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  notionId: text("notion_id").unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const activity = pgTable("activity", {
  id: uuid("id").primaryKey().defaultRandom(),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  diff: jsonb("diff"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("activity_task_idx").on(t.taskId)]);

export const attachments = pgTable("attachments", {
  id: uuid("id").primaryKey().defaultRandom(),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  name: text("name").notNull(),
  size: integer("size"),
  uploadedBy: text("uploaded_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---------- Roadmap ----------
export const roadmapPeriodEnum = pgEnum("roadmap_period", ["year", "quarter", "month"]);
export const roadmapStatusEnum = pgEnum("roadmap_status", ["planned", "active", "done", "dropped"]);
export const suggestionStatusEnum = pgEnum("suggestion_status", ["pending", "accepted", "rejected"]);

export const roadmapItems = pgTable("roadmap_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  boardId: uuid("board_id").references(() => boards.id),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  notes: text("notes"),
  periodType: roadmapPeriodEnum("period_type").notNull(),
  year: integer("year").notNull(),
  // year: 0, quarter: 1-4, month: 1-12
  period: integer("period").notNull().default(0),
  status: roadmapStatusEnum("status").notNull().default("planned"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("roadmap_items_proj_year_idx").on(t.projectId, t.year)]);

export const roadmapItemTasks = pgTable("roadmap_item_tasks", {
  itemId: uuid("item_id").notNull().references(() => roadmapItems.id, { onDelete: "cascade" }),
  taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.itemId, t.taskId] }), index("roadmap_item_tasks_task_idx").on(t.taskId)]);

export const roadmapSuggestions = pgTable("roadmap_suggestions", {
  id: uuid("id").primaryKey().defaultRandom(),
  boardId: uuid("board_id").references(() => boards.id),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
  year: integer("year").notNull(),
  // { action: "create"|"update"|"delete", itemId?, title?, notes?, periodType?, period?, status?, taskIds? }
  payload: jsonb("payload").notNull(),
  rationale: text("rationale"),
  status: suggestionStatusEnum("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const roadmapNotes = pgTable("roadmap_notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  boardId: uuid("board_id").references(() => boards.id),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
  year: integer("year").notNull(),
  kind: text("kind").notNull(), // "ai_notes" | "analysis"
  body: text("body").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---------- Notion import ----------
// Imported teammates who have not signed up yet. user.id starts with "ph_"; on sign-up with the same email their tasks move to the real account.
export const placeholderClaims = pgTable("placeholder_claims", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  realEmail: text("real_email"),
  notionUserId: text("notion_user_id").notNull(),
}, (t) => [index("placeholder_claims_email_idx").on(t.realEmail)]);

// ---------- Automations ----------
export const automations = pgTable("automations", {
  id: uuid("id").primaryKey().defaultRandom(),
  boardId: uuid("board_id").references(() => boards.id),
  name: text("name").notNull(),
  description: text("description"),
  enabled: boolean("enabled").notNull().default(false),
  // { type, field?, to?, days?, every?, weekday?, mode? }
  trigger: jsonb("trigger").notNull(),
  // { op: "and" | "or", rules: [{ field, cmp, value }] }
  conditions: jsonb("conditions").notNull().default(sql`'{"op":"and","rules":[]}'::jsonb`),
  // [{ type, ...params }]
  actions: jsonb("actions").notNull().default(sql`'[]'::jsonb`),
  templateKey: text("template_key"),
  runCount: integer("run_count").notNull().default(0),
  lastRunAt: timestamp("last_run_at"),
  verifiedAt: timestamp("verified_at"),
  verifyNote: text("verify_note"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("automations_board_template_key").on(t.boardId, t.templateKey)]);

export const automationRuns = pgTable("automation_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  automationId: uuid("automation_id").notNull().references(() => automations.id, { onDelete: "cascade" }),
  taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
  status: text("status").notNull(), // ok | error | skipped | dry
  detail: text("detail"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("automation_runs_auto_idx").on(t.automationId, t.createdAt), index("automation_runs_task_idx").on(t.taskId)]);

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  taskId: uuid("task_id").references(() => tasks.id, { onDelete: "cascade" }),
  message: text("message").notNull(),
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("notifications_user_idx").on(t.userId, t.readAt)]);

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** Full JSON backups taken before destructive maintenance (kept in the database itself). */
export const maintenanceBackups = pgTable("maintenance_backups", {
  id: uuid("id").primaryKey().defaultRandom(),
  label: text("label").notNull(),
  data: text("data").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Daily ARPU+ campaign figures (pushed by the dashboard helper or uploaded by an admin). One row per day.
export const commercialDaily = pgTable("commercial_daily", {
  day: date("day", { mode: "string" }).primaryKey(),
  net: doublePrecision("net"),
  conv: doublePrecision("conv"),
  spend: doublePrecision("spend"),
  base: doublePrecision("base"),
  adds: doublePrecision("adds"),
  churn: doublePrecision("churn"),
  gm0: doublePrecision("gm0"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
