
ALTER TABLE public.week_foods
  ADD COLUMN IF NOT EXISTS amount numeric NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS unit text NOT NULL DEFAULT 'porsiyon';

ALTER TABLE public.meal_template
  ADD COLUMN IF NOT EXISTS amount numeric NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS unit text NOT NULL DEFAULT 'porsiyon';

CREATE OR REPLACE FUNCTION public.ensure_week(_week_start date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.week_foods WHERE week_start = _week_start) THEN
    INSERT INTO public.week_foods (week_start, day_of_week, meal_type, position, name, calories, protein, fat, carbs, amount, unit)
    SELECT _week_start, day_of_week, meal_type, position, name, calories, protein, fat, carbs, amount, unit
    FROM public.meal_template;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_week_as_template(_week_start date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(),'coach') THEN
    RAISE EXCEPTION 'Only coach can save template';
  END IF;
  DELETE FROM public.meal_template;
  INSERT INTO public.meal_template (day_of_week, meal_type, position, name, calories, protein, fat, carbs, amount, unit)
  SELECT day_of_week, meal_type, position, name, calories, protein, fat, carbs, amount, unit
  FROM public.week_foods WHERE week_start = _week_start;
END;
$function$;
