
# Shared Diet Tracker — Build Plan

## Roles & accounts
- Two fixed emails you'll provide (one coach, one trainee). I'll store roles in a `user_roles` table keyed by email; on first signup the trigger assigns the matching role.
- Auth: Lovable Cloud email/password. Login page only — no public signup form (we pre-seed the two allowed emails).
- Coach color = blue (`#7dd3fc`), Trainee color = pink (`#f9a8a8`). Palette: Sky & Peach on white/light gray.

## Data model (Lovable Cloud)
- `profiles` — id, email, role (`coach` | `trainee`), display_name.
- `user_roles` — id, user_id, role (enum). Used by `has_role()` security-definer for RLS.
- `meal_template` — master weekly plan owned by coach. Rows: id, day_of_week (0–6), meal_type (breakfast/snack1/lunch/snack2/dinner), position, name, calories, protein, fat, carbs.
- `week_plans` — id, week_start (date, Monday). Created on demand.
- `week_foods` — id, week_start, day_of_week, meal_type, position, name, calories, protein, fat, carbs. Snapshot of the template for that week, fully editable by coach.
- `food_completions` — id, week_food_id, completed (bool), completed_by (uuid), updated_at.
- `food_comments` — id, week_food_id, author_id, author_role, body, updated_at. Multiple comments per food allowed (coach + trainee threads), color rendered by `author_role`.
- `day_notes` — id, week_start, day_of_week, body, author_id, author_role, updated_at.
- `body_measurements` — id, date, weight, waist, hip, neck, updated_by, updated_at.

### Week initialization logic
When a week is opened and `week_foods` for that `week_start` doesn't exist yet, a server function copies the current `meal_template` rows into `week_foods` for that week. Completions/comments/notes start empty. Coach can then add/edit/delete items for that specific week without touching the template. Optional "Save as template" button on coach side updates `meal_template` from the current week.

## Permissions (RLS)
- `meal_template`, `week_foods`: SELECT for both roles; INSERT/UPDATE/DELETE only when `has_role(auth.uid(),'coach')`.
- `food_completions`: SELECT both; INSERT/UPDATE only by trainee (coach views completion state).
- `food_comments`, `day_notes`: SELECT both; INSERT/UPDATE/DELETE by the author only.
- `body_measurements`: SELECT both; INSERT/UPDATE by both.

## Realtime
- Enable Supabase Realtime on `week_foods`, `food_completions`, `food_comments`, `day_notes`, `body_measurements`.
- Client subscribes per active week / measurements page; React Query cache invalidates on each event so updates appear instantly for the other user.

## Pages & routes
- `/login` — email + password.
- `/` (auth gate) → redirects to `/week` (current week Monday).
- `/week/$weekStart/$day` — day view (default day = today). Contains:
  - Header with week navigation (Prev / This week / Next) and weekday tabs (Mon–Sun).
  - Five meal sections (Breakfast, Snack, Lunch, Snack, Dinner), each a table:
    - Columns: Food, Calories, Protein, Fat, Carbs, ✓.
    - Inline expandable comment thread per row (color-coded bubbles: coach blue, trainee pink).
    - Coach sees edit/delete/add-row controls; trainee sees read-only fields + checkbox + comment box.
    - Daily macro totals row (sum of completed vs planned).
  - Large "Daily notes" textarea below tables (color-coded by author).
  - Bottom weekday navigation buttons.
- `/measurements` — weekly table: Date, Weight, Waist, Hip, Neck. Add-row + inline edit; both users can update; realtime.
- Shared bottom nav (mobile-first): Diet · Measurements · Profile/Logout.

## Design
- Sky & Peach palette in `src/styles.css` tokens: bg `#fafbfc`, card white, soft borders, rounded-2xl, soft shadows (`0 4px 20px -8px rgba(15,23,42,.1)`).
- Coach token `--coach: oklch(...)` blue, Trainee token `--trainee: oklch(...)` pink applied to comment bubbles, checkbox tick color, note backgrounds.
- Motion: subtle fade/slide on row add, checkbox spring, day-tab underline transition.
- Mobile-first: tables collapse to stacked cards on small screens; sticky meal headers; safe-area bottom nav.

## Tech notes
- TanStack Start + TanStack Router (existing template), TanStack Query for data, Tailwind v4 tokens, shadcn components (Button, Input, Checkbox, Tabs, Dialog, Textarea, Sheet, Sonner).
- Server functions (`createServerFn` + `requireSupabaseAuth`) for: ensureWeek, upsertWeekFood, deleteWeekFood, toggleCompletion, upsertComment, upsertDayNote, upsertMeasurement, saveWeekAsTemplate.
- Realtime via browser `supabase` client subscriptions in components; invalidate React Query keys on payload.

## Build order
1. Enable Lovable Cloud, create schema + RLS + realtime publication, seed two emails.
2. Auth: login page, root auth guard, role context.
3. Design tokens + layout shell + bottom nav.
4. Week/day page: read-only render from `week_foods` with ensure-week server fn.
5. Trainee interactions: completion toggle + comments + day notes (realtime).
6. Coach editing: add/edit/delete rows, "save as template".
7. Measurements page.
8. Polish: animations, mobile cards, empty states, totals.

## Out of scope (ask if you want them)
- Push notifications, charts/graphs over time, photo uploads, multiple coach-trainee pairs, password reset UI.
