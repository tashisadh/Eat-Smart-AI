from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import json
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta, date
import bcrypt
import jwt as pyjwt

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Auth config
JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGO = os.environ.get('JWT_ALGO', 'HS256')
EMERGENT_LLM_KEY = os.environ['EMERGENT_LLM_KEY']

app = FastAPI()
api_router = APIRouter(prefix="/api")

# ----------- Models -----------
class UserRegister(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Preferences(BaseModel):
    goal: Optional[str] = None  # fat_loss | muscle_gain | maintenance
    diet: Optional[str] = None  # veg | non_veg | vegan | jain | eggetarian
    budget: Optional[str] = None  # low | medium | high
    notifications: bool = True

class UserOut(BaseModel):
    id: str
    email: str
    name: str
    preferences: Preferences
    onboarded: bool

class AuthResponse(BaseModel):
    token: str
    user: UserOut

class MealOption(BaseModel):
    name: str
    benefit: str
    short_desc: str
    est_calories: int
    prep_time_min: int

class MealSuggestResponse(BaseModel):
    meal_type: str
    options: List[MealOption]
    mindful_prompt: str

class DailyMealPlan(BaseModel):
    breakfast: MealOption
    lunch: MealOption
    dinner: MealOption
    date: str

class MealDoneIn(BaseModel):
    meal_type: str  # breakfast | lunch | dinner
    done: bool

class WaterIn(BaseModel):
    glasses: int

class JunkIn(BaseModel):
    had_junk: bool

class TrackerDay(BaseModel):
    date: str
    breakfast_done: bool = False
    lunch_done: bool = False
    dinner_done: bool = False
    water_glasses: int = 0
    had_junk: bool = False

class PrefsUpdate(BaseModel):
    goal: Optional[str] = None
    diet: Optional[str] = None
    budget: Optional[str] = None
    notifications: Optional[bool] = None

# ----------- Helpers -----------
def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def check_pw(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False

def make_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "iat": datetime.now(timezone.utc),
        "exp": datetime.now(timezone.utc) + timedelta(days=30),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)

async def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing token")
    token = authorization.split(" ", 1)[1]
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    except pyjwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

def user_to_out(user_doc) -> UserOut:
    prefs = user_doc.get("preferences") or {}
    return UserOut(
        id=user_doc["id"],
        email=user_doc["email"],
        name=user_doc["name"],
        preferences=Preferences(**prefs),
        onboarded=user_doc.get("onboarded", False),
    )

def today_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")

def current_meal_type() -> str:
    h = datetime.now().hour
    if 4 <= h < 11:
        return "breakfast"
    if 11 <= h < 16:
        return "lunch"
    if 16 <= h < 19:
        return "snack"
    return "dinner"

# ----------- Auth Routes -----------
@api_router.post("/auth/register", response_model=AuthResponse)
async def register(data: UserRegister):
    existing = await db.users.find_one({"email": data.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    uid = str(uuid.uuid4())
    user_doc = {
        "id": uid,
        "email": data.email.lower(),
        "name": data.name,
        "password": hash_pw(data.password),
        "preferences": Preferences().model_dump(),
        "onboarded": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)
    token = make_token(uid)
    return AuthResponse(token=token, user=user_to_out(user_doc))

@api_router.post("/auth/login", response_model=AuthResponse)
async def login(data: UserLogin):
    user = await db.users.find_one({"email": data.email.lower()})
    if not user or not check_pw(data.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = make_token(user["id"])
    return AuthResponse(token=token, user=user_to_out(user))

@api_router.get("/auth/me", response_model=UserOut)
async def me(user=Depends(get_current_user)):
    return user_to_out(user)

@api_router.put("/user/preferences", response_model=UserOut)
async def update_prefs(data: PrefsUpdate, user=Depends(get_current_user)):
    current = user.get("preferences") or {}
    patch = {k: v for k, v in data.model_dump().items() if v is not None}
    current.update(patch)
    onboarded = bool(current.get("goal") and current.get("diet") and current.get("budget"))
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"preferences": current, "onboarded": onboarded}},
    )
    updated = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password": 0})
    return user_to_out(updated)

# ----------- Meal Suggestions -----------
FALLBACK_BREAKFAST = [
    MealOption(name="Oats with berries & nuts", benefit="High Fiber", short_desc="Rolled oats, almond milk, blueberries, walnuts", est_calories=320, prep_time_min=8),
    MealOption(name="Greek yogurt parfait", benefit="High Protein", short_desc="Greek yogurt, honey, granola, fresh fruit", est_calories=280, prep_time_min=5),
    MealOption(name="Veggie omelette", benefit="Muscle Fuel", short_desc="2 eggs, spinach, tomato, whole wheat toast", est_calories=350, prep_time_min=10),
]
FALLBACK_LUNCH = [
    MealOption(name="Grain bowl with chickpeas", benefit="Balanced", short_desc="Quinoa, chickpeas, cucumber, feta, lemon", est_calories=450, prep_time_min=15),
    MealOption(name="Grilled paneer wrap", benefit="High Protein", short_desc="Whole wheat wrap, paneer, veggies, hummus", est_calories=420, prep_time_min=12),
    MealOption(name="Lentil soup + salad", benefit="Light & Filling", short_desc="Masoor dal, mixed greens, olive oil", est_calories=380, prep_time_min=20),
]
FALLBACK_DINNER = [
    MealOption(name="Stir-fry tofu & veggies", benefit="Low Carb", short_desc="Tofu, broccoli, bell peppers, brown rice", est_calories=430, prep_time_min=18),
    MealOption(name="Grilled chicken & greens", benefit="High Protein", short_desc="Chicken breast, roasted veggies, olive oil", est_calories=480, prep_time_min=20),
    MealOption(name="Khichdi with curd", benefit="Easy Digest", short_desc="Moong dal, rice, ghee, fresh curd", est_calories=400, prep_time_min=25),
]

def fallback_for(meal_type: str) -> List[MealOption]:
    if meal_type == "breakfast":
        return FALLBACK_BREAKFAST
    if meal_type == "lunch":
        return FALLBACK_LUNCH
    return FALLBACK_DINNER

async def ai_meal_options(user, meal_type: str, count: int = 3) -> List[MealOption]:
    """Use Claude Sonnet 4.5 via emergentintegrations to generate meal options."""
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage

        prefs = user.get("preferences") or {}
        goal = prefs.get("goal") or "maintenance"
        diet = prefs.get("diet") or "veg"
        budget = prefs.get("budget") or "medium"

        system = (
            "You are a minimal nutrition decision assistant. Respond ONLY with valid JSON "
            "(no markdown, no code fences). Be concise and actionable."
        )
        prompt = f"""Suggest {count} {meal_type} options for a user.
User profile:
- Goal: {goal}
- Diet: {diet}
- Budget: {budget}

Return JSON with this exact shape:
{{
  "options": [
    {{
      "name": "short meal name",
      "benefit": "2-3 word benefit tag (e.g., High Protein, Low Carb, Light Meal, Budget Friendly)",
      "short_desc": "one-line description of ingredients",
      "est_calories": 400,
      "prep_time_min": 15
    }}
  ]
}}

Rules: names short, ingredients common/affordable for budget={budget}, strictly respect diet={diet}, align with goal={goal}. Do not repeat prior suggestions randomly; prefer variety each call."""

        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"meal-{user['id']}-{uuid.uuid4()}",
            system_message=system,
        ).with_model("anthropic", "claude-sonnet-4-5-20250929")

        resp = await chat.send_message(UserMessage(text=prompt))
        text = resp.strip()
        # Extract JSON
        if "```" in text:
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        text = text.strip()
        data = json.loads(text)
        return [MealOption(**o) for o in data["options"][:count]]
    except Exception as e:
        logger.warning(f"AI meal suggestion failed: {e}, using fallback")
        return fallback_for(meal_type)[:count]

@api_router.get("/meals/suggest", response_model=MealSuggestResponse)
async def suggest(meal_type: Optional[str] = None, user=Depends(get_current_user)):
    mt = meal_type or current_meal_type()
    if mt == "snack":
        mt = "lunch"
    options = await ai_meal_options(user, mt, count=3)
    prompts = [
        "Take a breath. Eat with intention, not impulse.",
        "Slow down. Notice hunger vs craving.",
        "Choose with care — your future self will thank you.",
        "One mindful bite at a time.",
    ]
    import random
    return MealSuggestResponse(
        meal_type=mt,
        options=options,
        mindful_prompt=random.choice(prompts),
    )

@api_router.get("/meals/plan", response_model=DailyMealPlan)
async def daily_plan(user=Depends(get_current_user)):
    today = today_str()
    cached = await db.meal_plans.find_one(
        {"user_id": user["id"], "date": today}, {"_id": 0}
    )
    if cached:
        return DailyMealPlan(
            breakfast=MealOption(**cached["breakfast"]),
            lunch=MealOption(**cached["lunch"]),
            dinner=MealOption(**cached["dinner"]),
            date=today,
        )
    b = (await ai_meal_options(user, "breakfast", 1))[0]
    l = (await ai_meal_options(user, "lunch", 1))[0]
    d = (await ai_meal_options(user, "dinner", 1))[0]
    doc = {
        "user_id": user["id"],
        "date": today,
        "breakfast": b.model_dump(),
        "lunch": l.model_dump(),
        "dinner": d.model_dump(),
    }
    await db.meal_plans.insert_one(doc)
    return DailyMealPlan(breakfast=b, lunch=l, dinner=d, date=today)

# ----------- Tracker -----------
async def get_or_create_day(user_id: str, d: str) -> dict:
    existing = await db.tracker.find_one({"user_id": user_id, "date": d}, {"_id": 0})
    if existing:
        return existing
    doc = {
        "user_id": user_id,
        "date": d,
        "breakfast_done": False,
        "lunch_done": False,
        "dinner_done": False,
        "water_glasses": 0,
        "had_junk": False,
    }
    await db.tracker.insert_one(dict(doc))
    return doc

@api_router.get("/tracker/today", response_model=TrackerDay)
async def tracker_today(user=Depends(get_current_user)):
    doc = await get_or_create_day(user["id"], today_str())
    return TrackerDay(
        date=doc["date"],
        breakfast_done=doc.get("breakfast_done", False),
        lunch_done=doc.get("lunch_done", False),
        dinner_done=doc.get("dinner_done", False),
        water_glasses=doc.get("water_glasses", 0),
        had_junk=doc.get("had_junk", False),
    )

@api_router.post("/tracker/meal", response_model=TrackerDay)
async def tracker_meal(data: MealDoneIn, user=Depends(get_current_user)):
    if data.meal_type not in ("breakfast", "lunch", "dinner"):
        raise HTTPException(status_code=400, detail="Invalid meal_type")
    await get_or_create_day(user["id"], today_str())
    await db.tracker.update_one(
        {"user_id": user["id"], "date": today_str()},
        {"$set": {f"{data.meal_type}_done": data.done}},
    )
    doc = await db.tracker.find_one(
        {"user_id": user["id"], "date": today_str()}, {"_id": 0}
    )
    return TrackerDay(**{k: doc[k] for k in ["date", "breakfast_done", "lunch_done", "dinner_done", "water_glasses", "had_junk"]})

@api_router.post("/tracker/water", response_model=TrackerDay)
async def tracker_water(data: WaterIn, user=Depends(get_current_user)):
    await get_or_create_day(user["id"], today_str())
    await db.tracker.update_one(
        {"user_id": user["id"], "date": today_str()},
        {"$set": {"water_glasses": max(0, data.glasses)}},
    )
    doc = await db.tracker.find_one(
        {"user_id": user["id"], "date": today_str()}, {"_id": 0}
    )
    return TrackerDay(**{k: doc[k] for k in ["date", "breakfast_done", "lunch_done", "dinner_done", "water_glasses", "had_junk"]})

@api_router.post("/tracker/junk", response_model=TrackerDay)
async def tracker_junk(data: JunkIn, user=Depends(get_current_user)):
    await get_or_create_day(user["id"], today_str())
    await db.tracker.update_one(
        {"user_id": user["id"], "date": today_str()},
        {"$set": {"had_junk": data.had_junk}},
    )
    doc = await db.tracker.find_one(
        {"user_id": user["id"], "date": today_str()}, {"_id": 0}
    )
    return TrackerDay(**{k: doc[k] for k in ["date", "breakfast_done", "lunch_done", "dinner_done", "water_glasses", "had_junk"]})

# ----------- Insights -----------
class InsightsResponse(BaseModel):
    consistency_score: int  # 0-100
    streak_days: int
    meals_followed: int
    water_avg: float
    junk_days: int
    calories_saved: int
    observations: List[str]
    daily_breakdown: List[dict]

@api_router.get("/insights/weekly", response_model=InsightsResponse)
async def insights_weekly(user=Depends(get_current_user)):
    today = datetime.now(timezone.utc).date()
    days = [(today - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(7)]
    records = await db.tracker.find(
        {"user_id": user["id"], "date": {"$in": days}}, {"_id": 0}
    ).to_list(10)
    by_date = {r["date"]: r for r in records}

    total_meals_possible = 21
    meals_followed = 0
    water_sum = 0
    junk_days = 0
    daily = []
    for d in reversed(days):
        r = by_date.get(d, {})
        mb = int(bool(r.get("breakfast_done")))
        ml = int(bool(r.get("lunch_done")))
        md = int(bool(r.get("dinner_done")))
        followed = mb + ml + md
        meals_followed += followed
        water_sum += r.get("water_glasses", 0)
        if r.get("had_junk"):
            junk_days += 1
        daily.append({
            "date": d,
            "meals_followed": followed,
            "water": r.get("water_glasses", 0),
            "junk": bool(r.get("had_junk")),
        })

    consistency = int(round((meals_followed / total_meals_possible) * 100))
    # streak: consecutive days (from today backward) with >=2 meals followed & no junk
    streak = 0
    for d in [(today - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(30)]:
        r = await db.tracker.find_one({"user_id": user["id"], "date": d}, {"_id": 0})
        if not r:
            break
        followed = int(bool(r.get("breakfast_done"))) + int(bool(r.get("lunch_done"))) + int(bool(r.get("dinner_done")))
        if followed >= 2 and not r.get("had_junk"):
            streak += 1
        else:
            break

    # Calories saved: assume 350 kcal saved per junk-free day (vs typical junk meal)
    calories_saved = (7 - junk_days) * 350

    obs = []
    if consistency >= 80:
        obs.append("You're crushing it this week — keep the momentum.")
    elif consistency >= 50:
        obs.append("Solid week. A couple more meals logged and you're elite.")
    else:
        obs.append("Small steps count. Log one meal a day to build the habit.")
    if junk_days <= 1:
        obs.append("Junk food is well-controlled this week.")
    elif junk_days >= 4:
        obs.append("Junk days are creeping up. Try one swap tomorrow.")
    if water_sum / 7 < 5:
        obs.append("Water intake is low — aim for 6–8 glasses a day.")

    return InsightsResponse(
        consistency_score=consistency,
        streak_days=streak,
        meals_followed=meals_followed,
        water_avg=round(water_sum / 7, 1),
        junk_days=junk_days,
        calories_saved=calories_saved,
        observations=obs,
        daily_breakdown=daily,
    )

# ----------- Smart Nudge -----------
class NudgeResponse(BaseModel):
    message: str
    tone: str  # info | warn | cheer

@api_router.get("/nudge", response_model=NudgeResponse)
async def nudge(user=Depends(get_current_user)):
    doc = await get_or_create_day(user["id"], today_str())
    h = datetime.now().hour
    if doc.get("had_junk"):
        return NudgeResponse(message="Had some junk? No guilt — just balance it with a lighter next meal.", tone="warn")
    if doc.get("water_glasses", 0) < 3 and h >= 14:
        return NudgeResponse(message="You've had less water today. Sip a glass now.", tone="warn")
    if 11 <= h < 14 and not doc.get("lunch_done"):
        return NudgeResponse(message="Lunch time — a balanced plate keeps energy up.", tone="info")
    if 19 <= h < 23 and not doc.get("dinner_done"):
        return NudgeResponse(message="Dinner light, sleep tight. Keep it simple tonight.", tone="info")
    if doc.get("breakfast_done") and doc.get("lunch_done") and doc.get("dinner_done"):
        return NudgeResponse(message="All meals on track. You're eating smart today.", tone="cheer")
    return NudgeResponse(message="Eat with intention. One good choice at a time.", tone="info")

# Register routes
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
