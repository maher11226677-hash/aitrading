import { bigint, boolean, index, int, json, mediumtext, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import type { LearningAssignmentStatus, LearningLesson } from "../shared/learning";
import type { TechnicalReviewPayload } from "../shared/technical-review";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const companyDepartments = mysqlTable("company_departments", {
  id: varchar("id", { length: 32 }).primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  description: text("description").notNull(),
  employeeIds: json("employeeIds").$type<string[]>().notNull(),
  sortOrder: int("sortOrder").notNull(),
});

export const companyEmployees = mysqlTable("company_employees", {
  id: varchar("id", { length: 32 }).primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  role: varchar("role", { length: 160 }).notNull(),
  departmentId: varchar("departmentId", { length: 32 }).notNull(),
  specialty: text("specialty").notNull(),
  personality: text("personality").notNull(),
  tasks: json("tasks").$type<string[]>().notNull(),
  initials: varchar("initials", { length: 8 }).notNull(),
  color: varchar("color", { length: 24 }).notNull(),
  sortOrder: int("sortOrder").notNull(),
});

export const companySeedVersions = mysqlTable("company_seed_versions", {
  version: int("version").primaryKey(),
  completedAt: timestamp("completedAt").defaultNow().notNull(),
});

export const companySettings = mysqlTable("company_settings", {
  id: int("id").primaryKey(),
  ownerOpenId: varchar("ownerOpenId", { length: 64 }),
  activationHash: varchar("activationHash", { length: 64 }),
  stopped: boolean("stopped").default(false).notNull(),
  gatewayEnabled: boolean("gatewayEnabled").default(false).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const companyMessages = mysqlTable("company_messages", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: int("userId").notNull(),
  employeeId: varchar("employeeId", { length: 32 }),
  role: mysqlEnum("role", ["user", "assistant"]).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("createdAt", { fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
}, table => [index("company_messages_context_idx").on(table.userId, table.employeeId, table.createdAt)]);

// Append-only at the application boundary: no update/delete helpers or routes.
export const companyAudit = mysqlTable("company_audit", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: int("userId").notNull(),
  action: varchar("action", { length: 64 }).notNull(),
  details: text("details").notNull(),
  createdAt: timestamp("createdAt", { fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
}, table => [index("company_audit_user_idx").on(table.userId, table.createdAt)]);

export const technicalReviewReports = mysqlTable("technical_review_reports", {
  id: varchar("id", { length: 36 }).primaryKey(),
  ownerUserId: int("ownerUserId").notNull(),
  symbol: varchar("symbol", { length: 16 }).notNull(),
  reviewerEmployeeId: varchar("reviewerEmployeeId", { length: 32 }).notNull(),
  source: varchar("source", { length: 32 }).notNull(),
  sourceTime: bigint("sourceTime", { mode: "number" }),
  receivedAt: timestamp("receivedAt", { fsp: 3 }),
  payload: json("payload").$type<TechnicalReviewPayload>().notNull(),
  status: mysqlEnum("status", ["pending_review", "reviewed"]).default("pending_review").notNull(),
  reviewedByUserId: int("reviewedByUserId"),
  reviewedAt: timestamp("reviewedAt", { fsp: 3 }),
  createdAt: timestamp("createdAt", { fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
}, table => [
  index("technical_review_owner_status_idx").on(table.ownerUserId, table.status, table.createdAt),
  index("technical_review_reviewer_idx").on(table.reviewerEmployeeId, table.status, table.createdAt),
]);

export const learningMaterials = mysqlTable("learning_materials", {
  id: varchar("id", { length: 36 }).primaryKey(),
  ownerUserId: int("ownerUserId").notNull(),
  sourceUrl: varchar("sourceUrl", { length: 512 }).notNull(),
  videoId: varchar("videoId", { length: 16 }).notNull(),
  title: varchar("title", { length: 512 }).notNull(),
  transcript: mediumtext("transcript").notNull(),
  transcriptSource: mysqlEnum("transcriptSource", ["captions", "provided"]).notNull(),
  summary: text("summary").notNull(),
  lessons: json("lessons").$type<LearningLesson[]>().notNull(),
  createdAt: timestamp("createdAt", { fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
}, table => [index("learning_materials_owner_idx").on(table.ownerUserId, table.createdAt)]);

export const learningAssignments = mysqlTable("learning_assignments", {
  id: varchar("id", { length: 36 }).primaryKey(),
  ownerUserId: int("ownerUserId").notNull(),
  materialId: varchar("materialId", { length: 36 }).notNull(),
  lessonIndex: int("lessonIndex").notNull(),
  lessonTitle: varchar("lessonTitle", { length: 180 }).notNull(),
  goal: text("goal").notNull(),
  practice: text("practice").notNull(),
  evidence: text("evidence").notNull(),
  employeeId: varchar("employeeId", { length: 32 }).notNull(),
  status: mysqlEnum("status", ["assigned", "in_progress", "completed", "needs_review"]).$type<LearningAssignmentStatus>().default("assigned").notNull(),
  ownerNote: text("ownerNote").notNull(),
  createdAt: timestamp("createdAt", { fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  updatedAt: timestamp("updatedAt", { fsp: 3 }).default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
}, table => [
  index("learning_assignments_owner_status_idx").on(table.ownerUserId, table.status, table.updatedAt),
  index("learning_assignments_employee_idx").on(table.ownerUserId, table.employeeId, table.updatedAt),
  index("learning_assignments_lesson_idx").on(table.ownerUserId, table.materialId, table.lessonIndex),
]);
