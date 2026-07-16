
-- Allowed emails (hardcoded role assignment)
CREATE TYPE public.app_role AS ENUM ('coach', 'trainee');
CREATE TYPE public.meal_type AS ENUM ('breakfast', 'snack1', 'lunch', 'snack2', 'dinner');

-- profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  role public.app_role NOT NULL,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles readable by authenticated" ON public.profiles FOR SELECT TO authenticated USING (true);

-- user_roles
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "roles readable by authenticated" ON public.user_roles FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.current_role_name()
RETURNS public.app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.user_roles WHERE user_id = auth.uid() LIMIT 1
$$;

-- Signup trigger: only allow two specific emails; assign role based on email
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _role public.app_role;
BEGIN
  IF lower(NEW.email) = 'mehmetenestemel@gmail.com' THEN
    _role := 'coach';
  ELSIF lower(NEW.email) = 'taleyna0055@gmail.com' THEN
    _role := 'trainee';
  ELSE
    RAISE EXCEPTION 'Signups are closed for this app';
  END IF;

  INSERT INTO public.profiles (id, email, role, display_name)
  VALUES (NEW.id, NEW.email, _role,
    CASE WHEN _role = 'coach' THEN 'Coach' ELSE 'Trainee' END);

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, _role);
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- updated_at helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

-- meal_template (master weekly plan)
CREATE TABLE public.meal_template (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  meal_type public.meal_type NOT NULL,
  position smallint NOT NULL DEFAULT 0,
  name text NOT NULL,
  calories numeric NOT NULL DEFAULT 0,
  protein numeric NOT NULL DEFAULT 0,
  fat numeric NOT NULL DEFAULT 0,
  carbs numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meal_template TO authenticated;
GRANT ALL ON public.meal_template TO service_role;
ALTER TABLE public.meal_template ENABLE ROW LEVEL SECURITY;
CREATE POLICY "template select" ON public.meal_template FOR SELECT TO authenticated USING (true);
CREATE POLICY "template coach write" ON public.meal_template FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'coach'));
CREATE POLICY "template coach update" ON public.meal_template FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'coach'));
CREATE POLICY "template coach delete" ON public.meal_template FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'coach'));
CREATE TRIGGER trg_meal_template_updated BEFORE UPDATE ON public.meal_template FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- week_foods (snapshot per week)
CREATE TABLE public.week_foods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_start date NOT NULL,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  meal_type public.meal_type NOT NULL,
  position smallint NOT NULL DEFAULT 0,
  name text NOT NULL,
  calories numeric NOT NULL DEFAULT 0,
  protein numeric NOT NULL DEFAULT 0,
  fat numeric NOT NULL DEFAULT 0,
  carbs numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_week_foods_week ON public.week_foods (week_start, day_of_week, meal_type, position);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.week_foods TO authenticated;
GRANT ALL ON public.week_foods TO service_role;
ALTER TABLE public.week_foods ENABLE ROW LEVEL SECURITY;
CREATE POLICY "wf select" ON public.week_foods FOR SELECT TO authenticated USING (true);
CREATE POLICY "wf coach insert" ON public.week_foods FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'coach'));
CREATE POLICY "wf coach update" ON public.week_foods FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'coach'));
CREATE POLICY "wf coach delete" ON public.week_foods FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'coach'));
CREATE TRIGGER trg_week_foods_updated BEFORE UPDATE ON public.week_foods FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- food_completions
CREATE TABLE public.food_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_food_id uuid NOT NULL UNIQUE REFERENCES public.week_foods(id) ON DELETE CASCADE,
  completed boolean NOT NULL DEFAULT false,
  completed_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_completions TO authenticated;
GRANT ALL ON public.food_completions TO service_role;
ALTER TABLE public.food_completions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fc select" ON public.food_completions FOR SELECT TO authenticated USING (true);
CREATE POLICY "fc trainee insert" ON public.food_completions FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'trainee'));
CREATE POLICY "fc trainee update" ON public.food_completions FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'trainee'));
CREATE TRIGGER trg_fc_updated BEFORE UPDATE ON public.food_completions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- food_comments (both roles)
CREATE TABLE public.food_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_food_id uuid NOT NULL REFERENCES public.week_foods(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_role public.app_role NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_food_comments_food ON public.food_comments (week_food_id, created_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_comments TO authenticated;
GRANT ALL ON public.food_comments TO service_role;
ALTER TABLE public.food_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fcm select" ON public.food_comments FOR SELECT TO authenticated USING (true);
CREATE POLICY "fcm insert own" ON public.food_comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id);
CREATE POLICY "fcm update own" ON public.food_comments FOR UPDATE TO authenticated USING (auth.uid() = author_id);
CREATE POLICY "fcm delete own" ON public.food_comments FOR DELETE TO authenticated USING (auth.uid() = author_id);
CREATE TRIGGER trg_fcm_updated BEFORE UPDATE ON public.food_comments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- day_notes (one per author per day)
CREATE TABLE public.day_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_start date NOT NULL,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_role public.app_role NOT NULL,
  body text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (week_start, day_of_week, author_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.day_notes TO authenticated;
GRANT ALL ON public.day_notes TO service_role;
ALTER TABLE public.day_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dn select" ON public.day_notes FOR SELECT TO authenticated USING (true);
CREATE POLICY "dn insert own" ON public.day_notes FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id);
CREATE POLICY "dn update own" ON public.day_notes FOR UPDATE TO authenticated USING (auth.uid() = author_id);
CREATE POLICY "dn delete own" ON public.day_notes FOR DELETE TO authenticated USING (auth.uid() = author_id);
CREATE TRIGGER trg_dn_updated BEFORE UPDATE ON public.day_notes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- body_measurements
CREATE TABLE public.body_measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL UNIQUE,
  weight numeric,
  waist numeric,
  hip numeric,
  neck numeric,
  updated_by uuid REFERENCES auth.users(id),
  updated_role public.app_role,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.body_measurements TO authenticated;
GRANT ALL ON public.body_measurements TO service_role;
ALTER TABLE public.body_measurements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bm select" ON public.body_measurements FOR SELECT TO authenticated USING (true);
CREATE POLICY "bm insert" ON public.body_measurements FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "bm update" ON public.body_measurements FOR UPDATE TO authenticated USING (true);
CREATE POLICY "bm delete" ON public.body_measurements FOR DELETE TO authenticated USING (true);
CREATE TRIGGER trg_bm_updated BEFORE UPDATE ON public.body_measurements FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ensure_week function: copy meal_template into week_foods for a given week if empty
CREATE OR REPLACE FUNCTION public.ensure_week(_week_start date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.week_foods WHERE week_start = _week_start) THEN
    INSERT INTO public.week_foods (week_start, day_of_week, meal_type, position, name, calories, protein, fat, carbs)
    SELECT _week_start, day_of_week, meal_type, position, name, calories, protein, fat, carbs
    FROM public.meal_template;
  END IF;
END;
$$;
GRANT EXECUTE ON FUNCTION public.ensure_week(date) TO authenticated;

-- save current week as template (coach only)
CREATE OR REPLACE FUNCTION public.save_week_as_template(_week_start date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(),'coach') THEN
    RAISE EXCEPTION 'Only coach can save template';
  END IF;
  DELETE FROM public.meal_template;
  INSERT INTO public.meal_template (day_of_week, meal_type, position, name, calories, protein, fat, carbs)
  SELECT day_of_week, meal_type, position, name, calories, protein, fat, carbs
  FROM public.week_foods WHERE week_start = _week_start;
END;
$$;
GRANT EXECUTE ON FUNCTION public.save_week_as_template(date) TO authenticated;

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.week_foods;
ALTER PUBLICATION supabase_realtime ADD TABLE public.food_completions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.food_comments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.day_notes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.body_measurements;
ALTER PUBLICATION supabase_realtime ADD TABLE public.meal_template;

ALTER TABLE public.week_foods REPLICA IDENTITY FULL;
ALTER TABLE public.food_completions REPLICA IDENTITY FULL;
ALTER TABLE public.food_comments REPLICA IDENTITY FULL;
ALTER TABLE public.day_notes REPLICA IDENTITY FULL;
ALTER TABLE public.body_measurements REPLICA IDENTITY FULL;
ALTER TABLE public.meal_template REPLICA IDENTITY FULL;
