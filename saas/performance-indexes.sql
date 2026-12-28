-- Additive indexes for tenant-scoped lookups and foreign keys.
-- No data or permissions are modified.
SET LOCAL lock_timeout = '3s';
CREATE INDEX IF NOT EXISTS charge_templates_created_by_idx ON crm_private.charge_templates (created_by);
CREATE INDEX IF NOT EXISTS dues_academy_student_date_idx ON crm_private.dues (academy_id, student_id, due_on);
CREATE INDEX IF NOT EXISTS dues_academy_template_idx ON crm_private.dues (academy_id, charge_template_id);
CREATE INDEX IF NOT EXISTS dues_assignment_idx ON crm_private.dues (assignment_id);
CREATE INDEX IF NOT EXISTS dues_created_by_idx ON crm_private.dues (created_by);
CREATE INDEX IF NOT EXISTS dues_paid_by_idx ON crm_private.dues (paid_by);
CREATE INDEX IF NOT EXISTS instructor_invites_academy_idx ON crm_private.instructor_invites (academy_id);
CREATE INDEX IF NOT EXISTS instructor_invites_created_by_idx ON crm_private.instructor_invites (created_by);
CREATE INDEX IF NOT EXISTS instructor_requests_academy_idx ON crm_private.instructor_requests (academy_id);
CREATE INDEX IF NOT EXISTS plan_assignments_academy_student_idx ON crm_private.plan_assignments (academy_id, student_id);
CREATE INDEX IF NOT EXISTS plan_assignments_academy_plan_idx ON crm_private.plan_assignments (academy_id, plan_id);
CREATE INDEX IF NOT EXISTS plan_assignments_created_by_idx ON crm_private.plan_assignments (created_by);
CREATE INDEX IF NOT EXISTS crm_portal_requests_academy_class_idx ON public.crm_portal_requests (academy_id, class_id);
CREATE INDEX IF NOT EXISTS crm_referral_codes_academy_student_idx ON public.crm_referral_codes (academy_id, student_id);
CREATE INDEX IF NOT EXISTS crm_referrals_code_idx ON public.crm_referrals (code);
CREATE INDEX IF NOT EXISTS crm_referrals_referrer_student_idx ON public.crm_referrals (referrer_academy, referrer_student);
CREATE INDEX IF NOT EXISTS crm_referrals_referred_student_idx ON public.crm_referrals (referred_academy, referred_student);
CREATE INDEX IF NOT EXISTS crm_subscriptions_academy_student_idx ON public.crm_subscriptions (academy_id, student_id);
CREATE INDEX IF NOT EXISTS crm_classes_academy_date_id_idx ON public.crm_classes (academy_id, starts_at, id);
CREATE INDEX IF NOT EXISTS crm_students_academy_name_id_idx ON public.crm_students (academy_id, name, id);
CREATE INDEX IF NOT EXISTS crm_payments_academy_date_provider_idx ON public.crm_payments (academy_id, approved_at, provider_id);
