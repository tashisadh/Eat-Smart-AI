# Eat Smart — Product Requirements Document

## Vision
Eat Smart is an AI-powered nutrition decision assistant — not a calorie tracker, but a real-time coach that helps users make smarter food choices using comparisons, color-coded health scoring, and behavioral insights.

## Tech Stack
- **Frontend**: Expo (React Native) SDK 54, expo-router file-based routing, AsyncStorage, **react-native-svg** (circular rings), **expo-linear-gradient** (orbs/button gradients), **expo-camera** (barcode scanner)
- **Backend**: FastAPI + Motor (MongoDB async driver) + httpx (Open Food Facts lookup)
- **DB**: MongoDB (local)
- **AI**: Two-layer setup via `emergentintegrations` + `EMERGENT_LLM_KEY`
  - **Claude Sonnet 4.5** → per-food nutrition resolver (calories, macros, base score) for Journal + Compare inputs
  - **OpenAI gpt-4.1-mini** → dedicated Compare recommendation engine (calibrated score /10 for each food + personalized 1-2 line reasoning starting with *"Given your goal of {goal}, I'd go with X…"* + 1 actionable suggestion, returned as strict JSON). Graceful rule-based fallback if API fails
  - **In-memory LRU cache** (10 min TTL, 500 entries) keyed by `food_a|food_b|goal|diet` — 300× speedup on repeat comparisons (7s → 0.02s). Cache hits append `+cache` to `ai_source`
- **Frontend typing effect**: `<TypingText>` component reveals AI reasoning and suggestion character-by-character (14 ms/char) for a conversational "coach thinking" feel
- **Barcode source**: Open Food Facts free API (world.openfoodfacts.org) with AI fallback
- **Auth**: JWT (email/password) with bcrypt, 30-day tokens

## Theme
Dark green + mint green. Forest `#0B1F17` background, mint `#8EE4AF` primary, lime accent `#C9F66B`, warning `#FFD879`, error `#FF8073`. Colors double as food-score indicators.

Aesthetic polish:
- **Auth**: Ambient gradient orbs (mint + lime), gradient leaf logo with glow halo, animated hero/form entrance, tab switcher (Sign in / Create account), show/hide password, "Try the demo account" shortcut, footer credits
- **Circular rings**: SVG-based with mint→lime gradient strokes (Journal calorie ring, Insights today progress, Compare score circles)
- **Quick comparisons**: Horizontal chip row on Compare screen (Maggi vs Rotis, Paneer vs Tofu, White vs Brown Rice, Cold drink vs Buttermilk)
- **Barcode scan button**: Outlined 52×52 chip next to the primary add button in Journal header
- **Pull-to-refresh**: Journal & Insights

## Screens & Flow

### 1. Auth (`/auth`)
Register or sign-in with email + password. Default mode = register. Redirects to onboarding if user not onboarded, else to Profile tab.

### 2. Onboarding (`/onboarding`) — 4 steps
1. **Body**: height (cm) + weight (kg). BMI auto-calculated live and shown with category.
2. **Diet**: Veg / Non-Veg / Eggetarian / Vegan (cards).
3. **Goal**: Weight Loss / Maintenance / Weight Gain (cards).
4. **Summary**: Review BMI + all prefs → "Start Eating Smart" → saves and lands on Profile tab.

### 3. Profile Tab
- Avatar + name + email
- BMI card (color-coded by category) + daily calorie target
- Height / Weight KPIs, editable via modal bottom sheet (`edit-body-btn`)
- Goal pills (weight_loss / maintenance / weight_gain) — tap to change
- Diet pills (veg / non_veg / eggetarian / vegan)
- Notifications toggle
- Sign out

### 4. Compare Tab (CORE FEATURE)
- Two free-text inputs: "Option A" and "Option B" (e.g. "80g Maggi" vs "2 rotis with dal")
- `Compare with AI` button calls Claude Sonnet 4.5 for both foods in parallel
- Each returns: canonical name, quantity_desc, calories, protein/carbs/fat, score 1-10, color (green ≥7 / yellow 4-6 / red ≤3), processed_level
- Results show two cards with large color-coded score circles + macro breakdown + winner badge
- **Log this choice** button records (rejected.cal - chosen.cal) as "calories saved" → feeds Insights star metric

### 5. Journal Tab
- Today's calorie ring (step-tracker style — fill based on consumed/target)
- Macro chips (protein / carbs / fat)
- Entries grouped by meal type (Breakfast / Lunch / Snack / Dinner) with color-coded score dot
- Add entry via modal: free-text query ("1 apple", "chicken curry 150g") → AI resolves nutrition
- Delete via trash icon

### 6. Insights Tab
- **Today hero**: calories consumed + % of target + progress bar (step-tracker style)
- **Calories saved card**: big value + star badge (1 star per 300 kcal saved, max 5)
- Consistency KPI (% of last 7 days with entries) + week total KPI
- Daily calories bar chart (last 7 days, over-target bars in red)
- Rule-based observations (overeat days, under-log, low-score streak, big saves, consistency win)

## Key Backend Endpoints (all `/api` prefix)
| Method | Path | Purpose |
|--------|------|---------|
| POST | /auth/register | Create user |
| POST | /auth/login | Issue JWT |
| GET | /auth/me | Current user + BMI + target |
| PUT | /user/preferences | Edit profile |
| POST | /food/lookup | AI resolve single food + score |
| POST | /food/barcode | Open Food Facts lookup → nutrition + score (AI fallback) |
| POST | /food/compare | Claude resolves both foods → **OpenAI gpt-4.1-mini** generates structured AI Recommendation (scores, reasoning, suggestion) with rule-based fallback |
| POST | /choice/log | Record calories saved |
| POST | /journal | Add meal entry from free text (AI) |
| POST | /journal/direct | Add pre-resolved FoodNutrition (scanner flow) |
| GET | /journal?date= | List entries + totals |
| DELETE | /journal/{id} | Remove entry |
| GET | /insights/weekly | Weekly dashboard payload |

## Daily Calorie Target Formula
`weight_kg × multiplier` where multiplier = {weight_loss: 22, maintenance: 30, weight_gain: 35}. Simple heuristic.

## Scoring Rules (AI-driven)
- **8–10 (green)**: whole foods, high micronutrients, aligned with goal
- **4–7 (yellow)**: processed but nutritious, or whole but misaligned with goal
- **1–3 (red)**: ultra-processed, high sugar/refined carbs, works against goal
- AI calibrates scoring to user's goal (stricter for weight_loss, rewards calorie-density for weight_gain)

## Demo credentials
`demo@eatsmart.com` / `Demo@12345` (onboarded, 175 cm / 70 kg, veg, weight_loss, BMI 22.9, 1540 kcal target)
