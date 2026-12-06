-- Optional saved onboarding intent; existing accounts remain unchanged until they choose.
-- Existing profile ownership policies and billing protection remain in effect.
ALTER TABLE public.user_app_profiles
  ADD COLUMN IF NOT EXISTS onboarding_goal text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.user_app_profiles'::regclass
      AND conname = 'user_app_profiles_onboarding_goal_check'
  ) THEN
    ALTER TABLE public.user_app_profiles
      ADD CONSTRAINT user_app_profiles_onboarding_goal_check
      CHECK (onboarding_goal IS NULL OR onboarding_goal IN ('site', 'external', 'guests', 'planner'));
  END IF;
END;
$$;

COMMENT ON COLUMN public.user_app_profiles.onboarding_goal IS
  'Optional saved starting goal: site, external website RSVP, guest management, or planner. Does not mark onboarding complete.';
