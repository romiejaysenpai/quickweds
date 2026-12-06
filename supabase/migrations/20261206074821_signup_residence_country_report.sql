-- Optional, self-reported residence only; never inferred from IP addresses.
-- Current profile country is grouped by the account's actual signup month.
-- Editing the optional country can therefore change historical cohort grouping.
ALTER TABLE public.user_app_profiles
  ADD COLUMN IF NOT EXISTS residence_country_code text,
  ADD COLUMN IF NOT EXISTS residence_country_updated_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.user_app_profiles'::regclass
      AND conname = 'user_app_profiles_residence_country_code_check'
  ) THEN
    ALTER TABLE public.user_app_profiles
      ADD CONSTRAINT user_app_profiles_residence_country_code_check
      CHECK (residence_country_code IS NULL OR residence_country_code = ANY (ARRAY['AD', 'AE', 'AF', 'AG', 'AI', 'AL', 'AM', 'AO', 'AQ', 'AR', 'AS', 'AT', 'AU', 'AW', 'AX', 'AZ', 'BA', 'BB', 'BD', 'BE', 'BF', 'BG', 'BH', 'BI', 'BJ', 'BL', 'BM', 'BN', 'BO', 'BQ', 'BR', 'BS', 'BT', 'BV', 'BW', 'BY', 'BZ', 'CA', 'CC', 'CD', 'CF', 'CG', 'CH', 'CI', 'CK', 'CL', 'CM', 'CN', 'CO', 'CR', 'CU', 'CV', 'CW', 'CX', 'CY', 'CZ', 'DE', 'DJ', 'DK', 'DM', 'DO', 'DZ', 'EC', 'EE', 'EG', 'EH', 'ER', 'ES', 'ET', 'FI', 'FJ', 'FK', 'FM', 'FO', 'FR', 'GA', 'GB', 'GD', 'GE', 'GF', 'GG', 'GH', 'GI', 'GL', 'GM', 'GN', 'GP', 'GQ', 'GR', 'GS', 'GT', 'GU', 'GW', 'GY', 'HK', 'HM', 'HN', 'HR', 'HT', 'HU', 'ID', 'IE', 'IL', 'IM', 'IN', 'IO', 'IQ', 'IR', 'IS', 'IT', 'JE', 'JM', 'JO', 'JP', 'KE', 'KG', 'KH', 'KI', 'KM', 'KN', 'KP', 'KR', 'KW', 'KY', 'KZ', 'LA', 'LB', 'LC', 'LI', 'LK', 'LR', 'LS', 'LT', 'LU', 'LV', 'LY', 'MA', 'MC', 'MD', 'ME', 'MF', 'MG', 'MH', 'MK', 'ML', 'MM', 'MN', 'MO', 'MP', 'MQ', 'MR', 'MS', 'MT', 'MU', 'MV', 'MW', 'MX', 'MY', 'MZ', 'NA', 'NC', 'NE', 'NF', 'NG', 'NI', 'NL', 'NO', 'NP', 'NR', 'NU', 'NZ', 'OM', 'PA', 'PE', 'PF', 'PG', 'PH', 'PK', 'PL', 'PM', 'PN', 'PR', 'PS', 'PT', 'PW', 'PY', 'QA', 'RE', 'RO', 'RS', 'RU', 'RW', 'SA', 'SB', 'SC', 'SD', 'SE', 'SG', 'SH', 'SI', 'SJ', 'SK', 'SL', 'SM', 'SN', 'SO', 'SR', 'SS', 'ST', 'SV', 'SX', 'SY', 'SZ', 'TC', 'TD', 'TF', 'TG', 'TH', 'TJ', 'TK', 'TL', 'TM', 'TN', 'TO', 'TR', 'TT', 'TV', 'TW', 'TZ', 'UA', 'UG', 'UM', 'US', 'UY', 'UZ', 'VA', 'VC', 'VE', 'VG', 'VI', 'VN', 'VU', 'WF', 'WS', 'YE', 'YT', 'ZA', 'ZM', 'ZW']::text[]));
  END IF;
END;
$$;

-- Supabase service_role does not normally have SELECT on auth.users.
-- Grant only the four non-contact columns needed by this SECURITY INVOKER report.
GRANT SELECT (id, created_at, deleted_at, is_anonymous) ON auth.users TO service_role;

CREATE OR REPLACE FUNCTION public.signup_country_report(p_months integer DEFAULT 12)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  report_rows jsonb;
BEGIN
  IF p_months IS NULL OR p_months < 1 OR p_months > 24 THEN
    RAISE EXCEPTION 'Months must be an integer from 1 to 24' USING ERRCODE = '22023';
  END IF;

  -- A scalar JSON array avoids PostgREST's row-count cap truncating country groups.
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'signup_month', grouped.signup_month,
        'country_code', grouped.country_code,
        'signup_count', grouped.signup_count
      ) ORDER BY grouped.signup_month DESC, grouped.country_code NULLS LAST
    ), '[]'::jsonb
  ) INTO report_rows
  FROM (
    SELECT
      pg_catalog.to_char(u.created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS signup_month,
      p.residence_country_code AS country_code,
      pg_catalog.count(DISTINCT u.id) AS signup_count
    FROM auth.users AS u
    LEFT JOIN public.user_app_profiles AS p ON p.user_id = u.id
    WHERE u.deleted_at IS NULL
      AND NOT COALESCE(u.is_anonymous, false)
      AND u.created_at >= (
        pg_catalog.date_trunc('month', pg_catalog.statement_timestamp() AT TIME ZONE 'UTC')
        - pg_catalog.make_interval(months => p_months - 1)
      ) AT TIME ZONE 'UTC'
      AND u.created_at <= pg_catalog.statement_timestamp()
    GROUP BY 1, 2
  ) AS grouped;

  RETURN report_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.signup_country_report(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.signup_country_report(integer) TO service_role;

COMMENT ON FUNCTION public.signup_country_report(integer) IS
  'Admin aggregate: active non-anonymous account signups by UTC month and current self-reported country; NULL means unknown. Includes current partial month.';
