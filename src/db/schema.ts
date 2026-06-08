import { pgTable, uuid, varchar, integer, timestamp, boolean, jsonb, date } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ==========================================
// 1. Core Tenant & Identity Tables
// ==========================================

export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).unique().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(), // Može referencirati Supabase auth.users
  email: varchar("email", { length: 255 }).unique().notNull(),
  fullName: varchar("full_name", { length: 255 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const memberships = pgTable("memberships", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  userId: uuid("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  role: varchar("role", { length: 50 }).notNull(), // OWNER, ADMIN, SCHEDULER, MANAGER, EMPLOYEE, VIEWER
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ==========================================
// 2. Operational Entities
// ==========================================

export const teams = pgTable("teams", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  description: varchar("description", { length: 500 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const locations = pgTable("locations", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  address: varchar("address", { length: 500 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const employees = pgTable("employees", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }), // Ako imaju korisnički račun
  teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
  firstName: varchar("first_name", { length: 255 }).notNull(),
  lastName: varchar("last_name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 50 }),
  contractHoursWeekly: integer("contract_hours_weekly").default(40).notNull(), // Npr. 40 sati tjedno
  isActive: boolean("is_active").default(true).notNull(),
  employmentStartDate: date("employment_start_date"),
  employmentEndDate: date("employment_end_date"),
  timezone: varchar("timezone", { length: 100 }).default("Europe/Zagreb").notNull(),
  protectedCategoryFlags: jsonb("protected_category_flags"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const shiftTypes = pgTable("shift_types", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(), // Dnevna, Noćna, Dežurstvo
  code: varchar("code", { length: 10 }).notNull(), // D, N, P...
  startTime: varchar("start_time", { length: 5 }).notNull(), // "07:00"
  endTime: varchar("end_time", { length: 5 }).notNull(), // "19:00"
  color: varchar("color", { length: 50 }).default("blue").notNull(), // Za UI prikaz
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const absences = pgTable("absences", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  employeeId: uuid("employee_id")
    .references(() => employees.id, { onDelete: "cascade" })
    .notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  type: varchar("type", { length: 50 }).notNull(), // VACATION (Godišnji), SICK (Bolovanje), OTHER (Slobodno/Ostalo)
  status: varchar("status", { length: 50 }).default("APPROVED").notNull(), // PENDING, APPROVED, REJECTED
  note: varchar("note", { length: 500 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ==========================================
// 3. Turnusi & Rotations (Core SOTA)
// ==========================================

export const rotationTemplates = pgTable("rotation_templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(), // 12/24/12/48, 24/48, 2J2P2N2S
  description: varchar("description", { length: 500 }),
  cycleLengthDays: integer("cycle_length_days").notNull(), // Npr. 4 za 12/24/12/48
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const rotationSteps = pgTable("rotation_steps", {
  id: uuid("id").primaryKey().defaultRandom(),
  rotationTemplateId: uuid("rotation_template_id")
    .references(() => rotationTemplates.id, { onDelete: "cascade" })
    .notNull(),
  dayIndex: integer("day_index").notNull(), // 0, 1, 2, 3...
  shiftTypeId: uuid("shift_type_id").references(() => shiftTypes.id, { onDelete: "set null" }), // null ako je slobodan dan
  isDayOff: boolean("is_day_off").default(false).notNull(),
  label: varchar("label", { length: 100 }), // Npr. "Dnevna", "Odmor"
});

export const rotationGroups = pgTable("rotation_groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  rotationTemplateId: uuid("rotation_template_id")
    .references(() => rotationTemplates.id, { onDelete: "cascade" })
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(), // Grupa A, Grupa B...
  offsetDays: integer("offset_days").default(0).notNull(), // Offset u ciklusu
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const rotationMemberships = pgTable("rotation_memberships", {
  id: uuid("id").primaryKey().defaultRandom(),
  employeeId: uuid("employee_id")
    .references(() => employees.id, { onDelete: "cascade" })
    .notNull(),
  rotationGroupId: uuid("rotation_group_id")
    .references(() => rotationGroups.id, { onDelete: "cascade" })
    .notNull(),
  startsOn: date("starts_on").notNull(),
  endsOn: date("ends_on"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ==========================================
// 4. Schedules & Versioning
// ==========================================

export const schedulePeriods = pgTable("schedule_periods", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(), // Npr. "Srpanj 2026"
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  status: varchar("status", { length: 50 }).default("DRAFT").notNull(), // DRAFT, PUBLISHED, CHANGED, ARCHIVED
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const scheduleVersions = pgTable("schedule_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  schedulePeriodId: uuid("schedule_period_id")
    .references(() => schedulePeriods.id, { onDelete: "cascade" })
    .notNull(),
  versionNumber: integer("version_number").notNull(),
  status: varchar("status", { length: 50 }).default("DRAFT").notNull(), // DRAFT, PUBLISHED, CHANGED, ARCHIVED
  parentVersionId: uuid("parent_version_id"), // Verzija od koje je nastala ova
  publishedAt: timestamp("published_at"),
  publishedBy: uuid("published_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const shiftAssignments = pgTable("shift_assignments", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  scheduleVersionId: uuid("schedule_version_id")
    .references(() => scheduleVersions.id, { onDelete: "cascade" })
    .notNull(),
  employeeId: uuid("employee_id")
    .references(() => employees.id, { onDelete: "cascade" })
    .notNull(),
  shiftTypeId: uuid("shift_type_id")
    .references(() => shiftTypes.id, { onDelete: "cascade" })
    .notNull(),
  locationId: uuid("location_id").references(() => locations.id, { onDelete: "set null" }),
  teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
  localDate: date("local_date").notNull(), // Lokalni datum prikaza
  startsAtUtc: timestamp("starts_at_utc").notNull(),
  endsAtUtc: timestamp("ends_at_utc").notNull(),
  source: varchar("source", { length: 50 }).default("MANUAL").notNull(), // MANUAL, GENERATED, ROTATION, IMPORTED
  reason: varchar("reason", { length: 100 }),
  locked: boolean("locked").default(false).notNull(), // Zaključano za regeneraciju
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ==========================================
// 5. Rules Engine & Compliance
// ==========================================

export const rulesetVersions = pgTable("ruleset_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  versionCode: varchar("version_code", { length: 50 }).notNull(), // Npr. "HR-CORE-2026"
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const ruleViolations = pgTable("rule_violations", {
  id: uuid("id").primaryKey().defaultRandom(),
  scheduleVersionId: uuid("schedule_version_id")
    .references(() => scheduleVersions.id, { onDelete: "cascade" })
    .notNull(),
  ruleKey: varchar("rule_key", { length: 100 }).notNull(), // Npr. "MIN_DAILY_REST"
  severity: varchar("severity", { length: 50 }).notNull(), // ERROR, CONDITIONAL_BLOCKER, WARNING, INFO
  employeeId: uuid("employee_id").references(() => employees.id, { onDelete: "cascade" }),
  assignmentId: uuid("assignment_id").references(() => shiftAssignments.id, { onDelete: "cascade" }),
  message: varchar("message", { length: 500 }).notNull(),
  evidenceJson: jsonb("evidence_json"), // Podaci o konfliktu (npr. izmjereni sati odmora)
  status: varchar("status", { length: 50 }).default("OPEN").notNull(), // OPEN, RESOLVED, OVERRIDDEN
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const overrides = pgTable("overrides", {
  id: uuid("id").primaryKey().defaultRandom(),
  violationId: uuid("violation_id")
    .references(() => ruleViolations.id, { onDelete: "cascade" })
    .notNull(),
  approvedByUserId: uuid("approved_by_user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  reasonCode: varchar("reason_code", { length: 100 }).notNull(), // Npr. "OPERATIONAL_EXIGENCY"
  reasonText: varchar("reason_text", { length: 1000 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ==========================================
// 5.5. SOTA Rotation States, Segments, Coverage, Swaps
// ==========================================

export const rotationStates = pgTable("rotation_states", {
  id: uuid("id").primaryKey().defaultRandom(),
  workerId: uuid("worker_id")
    .references(() => employees.id, { onDelete: "cascade" })
    .notNull(),
  rotationGroupId: uuid("rotation_group_id")
    .references(() => rotationGroups.id, { onDelete: "cascade" })
    .notNull(),
  nextShiftStartAt: timestamp("next_shift_start_at").notNull(),
  nextPatternIndex: integer("next_pattern_index").notNull(),
  timezone: varchar("timezone", { length: 100 }).default("Europe/Zagreb").notNull(),
  validFrom: timestamp("valid_from").notNull(),
  validTo: timestamp("valid_to"),
});

export const shiftSegments = pgTable("shift_segments", {
  id: uuid("id").primaryKey().defaultRandom(),
  shiftAssignmentId: uuid("shift_assignment_id")
    .references(() => shiftAssignments.id, { onDelete: "cascade" })
    .notNull(),
  workerId: uuid("worker_id")
    .references(() => employees.id, { onDelete: "cascade" })
    .notNull(),
  localDate: date("local_date").notNull(),
  startsAtUtc: timestamp("starts_at_utc").notNull(),
  endsAtUtc: timestamp("ends_at_utc").notNull(),
  minutes: integer("minutes").notNull(),
  monthKey: varchar("month_key", { length: 20 }).notNull(), // "2026-06"
  weekKey: varchar("week_key", { length: 20 }).notNull(), // "2026-W22"
  tags: jsonb("tags").default([]).notNull(), // REGULAR, NIGHT, OVERTIME, SUNDAY, HOLIDAY, etc.
  payrollCode: varchar("payroll_code", { length: 50 }),
});

export const coverageRequirements = pgTable("coverage_requirements", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  locationId: uuid("location_id")
    .references(() => locations.id, { onDelete: "cascade" })
    .notNull(),
  roleId: uuid("role_id").references(() => teams.id, { onDelete: "set null" }), // or team
  startsAtUtc: timestamp("starts_at_utc").notNull(),
  endsAtUtc: timestamp("ends_at_utc").notNull(),
  requiredCount: integer("required_count").default(1).notNull(),
  priority: varchar("priority", { length: 50 }).default("REQUIRED").notNull(), // REQUIRED | PREFERRED
});

export const swapRequests = pgTable("swap_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  requesterId: uuid("requester_id")
    .references(() => employees.id, { onDelete: "cascade" })
    .notNull(),
  requesterAssignmentId: uuid("requester_assignment_id")
    .references(() => shiftAssignments.id, { onDelete: "cascade" })
    .notNull(),
  receiverId: uuid("receiver_id")
    .references(() => employees.id, { onDelete: "cascade" })
    .notNull(),
  receiverAssignmentId: uuid("receiver_assignment_id")
    .references(() => shiftAssignments.id, { onDelete: "cascade" })
    .notNull(),
  status: varchar("status", { length: 50 }).default("PENDING").notNull(), // PENDING | APPROVED | REJECTED
  reason: varchar("reason", { length: 1000 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ==========================================
// 6. Audit System
// ==========================================

export const auditEvents = pgTable("audit_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  action: varchar("action", { length: 100 }).notNull(), // Npr. "GENERATE_SCHEDULE", "PUBLISH_SCHEDULE", "OVERRIDE_RULE"
  entityType: varchar("entity_type", { length: 100 }).notNull(), // Npr. "ShiftAssignment", "Override"
  entityId: uuid("entity_id"),
  detailsJson: jsonb("details_json"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const optimizerSettings = pgTable("optimizer_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .unique()
    .notNull(),
  weights: jsonb("weights").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ==========================================
// Relations Definitions
// ==========================================

export const organizationsRelations = relations(organizations, ({ many }) => ({
  memberships: many(memberships),
  employees: many(employees),
  teams: many(teams),
  locations: many(locations),
  shiftTypes: many(shiftTypes),
  rotationTemplates: many(rotationTemplates),
  schedulePeriods: many(schedulePeriods),
}));

export const employeesRelations = relations(employees, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [employees.organizationId],
    references: [organizations.id],
  }),
  team: one(teams, {
    fields: [employees.teamId],
    references: [teams.id],
  }),
  user: one(users, {
    fields: [employees.userId],
    references: [users.id],
  }),
  rotationMemberships: many(rotationMemberships),
  absences: many(absences),
  shiftAssignments: many(shiftAssignments),
}));

export const shiftAssignmentsRelations = relations(shiftAssignments, ({ one }) => ({
  employee: one(employees, {
    fields: [shiftAssignments.employeeId],
    references: [employees.id],
  }),
  shiftType: one(shiftTypes, {
    fields: [shiftAssignments.shiftTypeId],
    references: [shiftTypes.id],
  }),
  location: one(locations, {
    fields: [shiftAssignments.locationId],
    references: [locations.id],
  }),
  scheduleVersion: one(scheduleVersions, {
    fields: [shiftAssignments.scheduleVersionId],
    references: [scheduleVersions.id],
  }),
}));
