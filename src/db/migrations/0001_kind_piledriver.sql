CREATE TABLE "coverage_requirements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"role_id" uuid,
	"starts_at_utc" timestamp NOT NULL,
	"ends_at_utc" timestamp NOT NULL,
	"required_count" integer DEFAULT 1 NOT NULL,
	"priority" varchar(50) DEFAULT 'REQUIRED' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rotation_states" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"worker_id" uuid NOT NULL,
	"rotation_group_id" uuid NOT NULL,
	"next_shift_start_at" timestamp NOT NULL,
	"next_pattern_index" integer NOT NULL,
	"timezone" varchar(100) DEFAULT 'Europe/Zagreb' NOT NULL,
	"valid_from" timestamp NOT NULL,
	"valid_to" timestamp
);
--> statement-breakpoint
CREATE TABLE "shift_segments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shift_assignment_id" uuid NOT NULL,
	"worker_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"starts_at_utc" timestamp NOT NULL,
	"ends_at_utc" timestamp NOT NULL,
	"minutes" integer NOT NULL,
	"month_key" varchar(20) NOT NULL,
	"week_key" varchar(20) NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"payroll_code" varchar(50)
);
--> statement-breakpoint
CREATE TABLE "swap_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"requester_id" uuid NOT NULL,
	"requester_assignment_id" uuid NOT NULL,
	"receiver_id" uuid NOT NULL,
	"receiver_assignment_id" uuid NOT NULL,
	"status" varchar(50) DEFAULT 'PENDING' NOT NULL,
	"reason" varchar(1000),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "employment_start_date" date;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "employment_end_date" date;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "timezone" varchar(100) DEFAULT 'Europe/Zagreb' NOT NULL;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "protected_category_flags" jsonb;--> statement-breakpoint
ALTER TABLE "coverage_requirements" ADD CONSTRAINT "coverage_requirements_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coverage_requirements" ADD CONSTRAINT "coverage_requirements_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coverage_requirements" ADD CONSTRAINT "coverage_requirements_role_id_teams_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rotation_states" ADD CONSTRAINT "rotation_states_worker_id_employees_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rotation_states" ADD CONSTRAINT "rotation_states_rotation_group_id_rotation_groups_id_fk" FOREIGN KEY ("rotation_group_id") REFERENCES "public"."rotation_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_segments" ADD CONSTRAINT "shift_segments_shift_assignment_id_shift_assignments_id_fk" FOREIGN KEY ("shift_assignment_id") REFERENCES "public"."shift_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_segments" ADD CONSTRAINT "shift_segments_worker_id_employees_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_requests" ADD CONSTRAINT "swap_requests_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_requests" ADD CONSTRAINT "swap_requests_requester_id_employees_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_requests" ADD CONSTRAINT "swap_requests_requester_assignment_id_shift_assignments_id_fk" FOREIGN KEY ("requester_assignment_id") REFERENCES "public"."shift_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_requests" ADD CONSTRAINT "swap_requests_receiver_id_employees_id_fk" FOREIGN KEY ("receiver_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_requests" ADD CONSTRAINT "swap_requests_receiver_assignment_id_shift_assignments_id_fk" FOREIGN KEY ("receiver_assignment_id") REFERENCES "public"."shift_assignments"("id") ON DELETE cascade ON UPDATE no action;