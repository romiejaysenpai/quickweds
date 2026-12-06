-- Existing charges were PHP; preserve their amount meaning when adding currency.
ALTER TABLE public.weddings ADD COLUMN IF NOT EXISTS payment_currency text NOT NULL DEFAULT 'php'
  CHECK (payment_currency IN ('php', 'jpy', 'usd', 'cad', 'aud', 'nzd', 'gbp', 'eur', 'sgd', 'inr'));
ALTER TABLE public.user_app_profiles ADD COLUMN IF NOT EXISTS payment_currency text NOT NULL DEFAULT 'php'
  CHECK (payment_currency IN ('php', 'jpy', 'usd', 'cad', 'aud', 'nzd', 'gbp', 'eur', 'sgd', 'inr'));

-- Keep the existing billing guards and ownership/RLS policies intact. This guard
-- adds the new field to the same server-only boundary on both billing records.
CREATE OR REPLACE FUNCTION public.protect_payment_currency()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF public.is_service_role_caller() THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN NEW.payment_currency := 'php';
  ELSIF NEW.payment_currency IS DISTINCT FROM OLD.payment_currency THEN
    RAISE EXCEPTION 'Payment currency requires server-side verification' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_payment_currency() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_protect_weddings_payment_currency BEFORE INSERT OR UPDATE ON public.weddings
  FOR EACH ROW EXECUTE FUNCTION public.protect_payment_currency();
CREATE TRIGGER trg_protect_profiles_payment_currency BEFORE INSERT OR UPDATE ON public.user_app_profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_payment_currency();

COMMENT ON COLUMN public.weddings.payment_currency IS 'Stripe charge currency for payment_amount; PHP for legacy charges.';
COMMENT ON COLUMN public.user_app_profiles.payment_currency IS 'Stripe charge currency for payment_amount; PHP for legacy charges.';
