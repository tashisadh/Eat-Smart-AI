from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import json
import re
import asyncio
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt as pyjwt
import httpx

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGO = os.environ.get('JWT_ALGO', 'HS256')
EMERGENT_LLM_KEY = os.environ['EMERGENT_LLM_KEY']

# In-memory cache for compare results: key -> (response_dict, expires_at_ts)
_COMPARE_CACHE: dict = {}
_COMPARE_TTL_SECONDS = 600  # 10 minutes

def _cache_key(food_a: str, food_b: str, goal: str, diet: str) -> str:
    return f"{food_a.strip().lower()}|{food_b.strip().lower()}|{goal}|{diet}"

def _cache_get(key: str):
    entry = _COMPARE_CACHE.get(key)
    if not entry:
        return None
    resp, expires = entry
    if datetime.now(timezone.utc).timestamp() > expires:
        _COMPARE_CACHE.pop(key, None)
        return None
    return resp

def _cache_set(key: str, resp_dict: dict):
    # Simple eviction: keep cache under 500 entries
    if len(_COMPARE_CACHE) > 500:
        _COMPARE_CACHE.clear()
    _COMPARE_CACHE[key] = (resp_dict, datetime.now(timezone.utc).timestamp() + _COMPARE_TTL_SECONDS)

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ----------- Models -----------
class UserRegister(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Preferences(BaseModel):
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    diet: Optional[str] = None  # veg | non_veg | vegan | eggetarian | jain
    goal: Optional[str] = None  # weight_loss | weight_gain | maintenance
    notifications: bool = True

class UserOut(BaseModel):
    id: str
    email: str
    name: str
    preferences: Preferences
    onboarded: bool
    bmi: Optional[float] = None
    bmi_category: Optional[str] = None
    daily_calorie_target: Optional[int] = None

class AuthResponse(BaseModel):
    token: str
    user: UserOut

class PrefsUpdate(BaseModel):
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    diet: Optional[str] = None
    goal: Optional[str] = None
    notifications: Optional[bool] = None
    name: Optional[str] = None

class FoodLookupIn(BaseModel):
    query: str  # free text like "2 rotis" or "80g maggi noodles"

class FoodNutrition(BaseModel):
    name: str
    quantity_desc: str
    calories: int
    protein_g: float
    carbs_g: float
    fat_g: float
    processed_level: str  # whole | minimally | ultra_processed
    score: int  # 0-10 health score
    score_color: str  # green | yellow | red

class CompareIn(BaseModel):
    food_a: str  # free text
    food_b: str

class BarcodeIn(BaseModel):
    barcode: str

class CompareResponse(BaseModel):
    food_a: FoodNutrition
    food_b: FoodNutrition
    winner: str  # "a" | "b" | "tie"
    ai_reasoning: Optional[str] = None
    ai_suggestion: Optional[str] = None
    ai_score_a: Optional[int] = None  # OpenAI-calibrated score (overrides display if present)
    ai_score_b: Optional[int] = None
    ai_source: str = "openai"  # "openai" | "fallback"

class JournalAddIn(BaseModel):
    query: str  # free text
    meal_type: str  # breakfast | lunch | snack | dinner
    date: Optional[str] = None  # YYYY-MM-DD

class JournalAddDirectIn(BaseModel):
    food: FoodNutrition
    meal_type: str
    date: Optional[str] = None

class JournalEntry(BaseModel):
    id: str
    date: str
    meal_type: str
    name: str
    quantity_desc: str
    calories: int
    protein_g: float
    carbs_g: float
    fat_g: float
    score: int
    score_color: str
    created_at: str

class LogChoiceIn(BaseModel):
    chosen: FoodNutrition
    rejected: FoodNutrition
    date: Optional[str] = None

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

def calc_bmi(h_cm: Optional[float], w_kg: Optional[float]):
    if not h_cm or not w_kg or h_cm <= 0:
        return None, None
    h_m = h_cm / 100.0
    bmi = round(w_kg / (h_m * h_m), 1)
    if bmi < 18.5:
        cat = "Underweight"
    elif bmi < 25:
        cat = "Healthy"
    elif bmi < 30:
        cat = "Overweight"
    else:
        cat = "Obese"
    return bmi, cat

def calc_daily_calories(pref: dict) -> Optional[int]:
    w = pref.get("weight_kg")
    goal = pref.get("goal") or "maintenance"
    if not w:
        return None
    base = {"weight_loss": 22, "maintenance": 30, "weight_gain": 35}.get(goal, 30)
    return int(w * base)

def user_to_out(user_doc) -> UserOut:
    prefs = user_doc.get("preferences") or {}
    bmi, cat = calc_bmi(prefs.get("height_cm"), prefs.get("weight_kg"))
    # Dynamically recompute onboarded based on current schema
    onboarded = bool(
        prefs.get("height_cm") and prefs.get("weight_kg")
        and prefs.get("diet") in ("veg", "non_veg", "vegan", "eggetarian", "jain")
        and prefs.get("goal") in ("weight_loss", "weight_gain", "maintenance")
    )
    return UserOut(
        id=user_doc["id"],
        email=user_doc["email"],
        name=user_doc["name"],
        preferences=Preferences(**prefs),
        onboarded=onboarded,
        bmi=bmi,
        bmi_category=cat,
        daily_calorie_target=calc_daily_calories(prefs),
    )

def today_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")

def score_to_color(score: int) -> str:
    if score >= 7:
        return "green"
    if score >= 4:
        return "yellow"
    return "red"

# ----------- Auth -----------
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
    patch = {k: v for k, v in data.model_dump().items() if v is not None and k != "name"}
    current.update(patch)
    onboarded = bool(
        current.get("height_cm") and current.get("weight_kg")
        and current.get("diet") and current.get("goal")
    )
    update_doc = {"preferences": current, "onboarded": onboarded}
    if data.name:
        update_doc["name"] = data.name
    await db.users.update_one({"id": user["id"]}, {"$set": update_doc})
    updated = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password": 0})
    return user_to_out(updated)

# ----------- AI Food Resolver -----------
def _extract_json(text: str) -> dict:
    text = text.strip()
    if "```" in text:
        parts = text.split("```")
        for p in parts:
            p = p.strip()
            if p.startswith("json"):
                p = p[4:].strip()
            if p.startswith("{"):
                text = p
                break
    m = re.search(r"\{[\s\S]*\}", text)
    if m:
        text = m.group(0)
    return json.loads(text)

async def ai_food_lookup(query: str, user_ctx: dict) -> FoodNutrition:
    """Resolve an arbitrary food query (name + qty) into structured nutrition + health score."""
    goal = user_ctx.get("goal") or "maintenance"
    diet = user_ctx.get("diet") or "any"
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        system = (
            "You are a precise nutrition database. Given a food item with quantity, "
            "return estimated nutrition and a health score. Output ONLY valid JSON, no markdown. "
            "Be realistic with estimates for Indian + global foods."
        )
        prompt = f"""Food query: "{query}"
User context: goal={goal}, diet={diet}

Return JSON with this exact shape:
{{
  "name": "canonical food name (short)",
  "quantity_desc": "human readable quantity (e.g., '2 pieces (~80g)', '100g', '1 cup')",
  "calories": <int kcal>,
  "protein_g": <float>,
  "carbs_g": <float>,
  "fat_g": <float>,
  "processed_level": "whole" | "minimally" | "ultra_processed",
  "score": <int 1-10 health score given the user's goal>
}}

Scoring rules:
- 8-10: whole foods, high micronutrients, aligned with goal
- 4-7: moderate — processed but nutritious, or whole but misaligned with goal
- 1-3: ultra-processed, high sugar/refined carbs, works against goal

Calibrate to goal={goal}: for weight_loss, penalize high-calorie/processed more; for weight_gain, reward calorie-dense whole foods; for maintenance, balanced.
Respect diet={diet} for plausibility. If quantity missing, assume a standard serving."""
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"food-{uuid.uuid4()}",
            system_message=system,
        ).with_model("anthropic", "claude-sonnet-4-5-20250929")
        resp = await chat.send_message(UserMessage(text=prompt))
        data = _extract_json(resp)
        score = int(data.get("score", 5))
        score = max(1, min(10, score))
        return FoodNutrition(
            name=str(data.get("name") or query),
            quantity_desc=str(data.get("quantity_desc") or "1 serving"),
            calories=int(data.get("calories", 200)),
            protein_g=float(data.get("protein_g", 0)),
            carbs_g=float(data.get("carbs_g", 0)),
            fat_g=float(data.get("fat_g", 0)),
            processed_level=str(data.get("processed_level", "minimally")),
            score=score,
            score_color=score_to_color(score),
        )
    except Exception as e:
        logger.warning(f"ai_food_lookup failed for '{query}': {e}")
        # Very rough fallback
        return FoodNutrition(
            name=query.title(),
            quantity_desc="1 serving",
            calories=250,
            protein_g=5,
            carbs_g=30,
            fat_g=8,
            processed_level="minimally",
            score=5,
            score_color="yellow",
        )

@api_router.post("/food/lookup", response_model=FoodNutrition)
async def food_lookup(data: FoodLookupIn, user=Depends(get_current_user)):
    if not data.query.strip():
        raise HTTPException(status_code=400, detail="Query required")
    return await ai_food_lookup(data.query.strip(), user.get("preferences") or {})

async def barcode_lookup(barcode: str, user_ctx: dict) -> FoodNutrition:
    """Resolve barcode via Open Food Facts, fall back to AI if not found."""
    try:
        url = f"https://world.openfoodfacts.org/api/v2/product/{barcode}.json"
        async with httpx.AsyncClient(timeout=6) as hc:
            r = await hc.get(url, headers={"User-Agent": "EatSmart/1.0"})
            j = r.json()
        if j.get("status") == 1 and j.get("product"):
            p = j["product"]
            name = p.get("product_name") or p.get("product_name_en") or "Scanned product"
            brand = p.get("brands") or ""
            display = f"{name}{f' · {brand}' if brand else ''}".strip()
            n = p.get("nutriments") or {}
            # Per serving if available, else per 100g
            serving_g = p.get("serving_quantity")
            try:
                serving_g = float(serving_g) if serving_g else None
            except Exception:
                serving_g = None
            def _g(key_ser, key_100):
                v = n.get(key_ser)
                if v is None:
                    v100 = n.get(key_100)
                    if v100 is None:
                        return 0.0
                    if serving_g:
                        return float(v100) * (serving_g / 100.0)
                    return float(v100)
                return float(v)
            kcal = _g("energy-kcal_serving", "energy-kcal_100g") or _g("energy_serving", "energy_100g") / 4.184
            protein = _g("proteins_serving", "proteins_100g")
            carbs = _g("carbohydrates_serving", "carbohydrates_100g")
            fat = _g("fat_serving", "fat_100g")
            sugars = _g("sugars_serving", "sugars_100g")
            nova = p.get("nova_group")  # 1=unprocessed, 4=ultra-processed
            if nova in (1, 2):
                processed = "whole"
            elif nova == 3:
                processed = "minimally"
            else:
                processed = "ultra_processed"
            # Score heuristic
            goal = (user_ctx or {}).get("goal") or "maintenance"
            score = 6
            if processed == "ultra_processed": score -= 3
            if processed == "whole": score += 2
            if sugars > 15: score -= 2
            if protein > 8: score += 1
            if goal == "weight_loss" and kcal > 350: score -= 1
            if goal == "weight_gain" and kcal > 250 and processed != "ultra_processed": score += 1
            score = max(1, min(10, int(score)))
            qty_desc = f"{int(serving_g)}g (1 serving)" if serving_g else "per 100g"
            return FoodNutrition(
                name=display,
                quantity_desc=qty_desc,
                calories=int(round(kcal)),
                protein_g=round(protein, 1),
                carbs_g=round(carbs, 1),
                fat_g=round(fat, 1),
                processed_level=processed,
                score=score,
                score_color=score_to_color(score),
            )
    except Exception as e:
        logger.warning(f"Open Food Facts lookup failed for {barcode}: {e}")
    # Fallback: ask AI with the barcode as query
    return await ai_food_lookup(f"product with barcode {barcode}", user_ctx)

@api_router.post("/food/barcode", response_model=FoodNutrition)
async def food_barcode(data: BarcodeIn, user=Depends(get_current_user)):
    bc = (data.barcode or "").strip()
    if not bc or not bc.isdigit() or len(bc) < 6:
        raise HTTPException(status_code=400, detail="Invalid barcode")
    return await barcode_lookup(bc, user.get("preferences") or {})

@api_router.post("/food/compare", response_model=CompareResponse)
async def food_compare(data: CompareIn, user=Depends(get_current_user)):
    if not data.food_a.strip() or not data.food_b.strip():
        raise HTTPException(status_code=400, detail="Both foods required")
    ctx = user.get("preferences") or {}
    goal = ctx.get("goal") or "maintenance"
    diet = ctx.get("diet") or "any"

    # --- Cache check (10 min TTL) ---
    ckey = _cache_key(data.food_a, data.food_b, goal, diet)
    cached = _cache_get(ckey)
    if cached:
        logger.info(f"compare cache HIT: {ckey[:60]}")
        resp_dict = dict(cached)
        src = str(resp_dict.get("ai_source", "openai"))
        if "cache" not in src:
            src = src + "+cache"
        resp_dict["ai_source"] = src
        return CompareResponse(**resp_dict)

    import asyncio as _a
    a, b = await _a.gather(
        ai_food_lookup(data.food_a.strip(), ctx),
        ai_food_lookup(data.food_b.strip(), ctx),
    )

    # Dedicated OpenAI gpt-4.1-mini recommendation engine
    rec = await openai_compare_recommendation(a, b, ctx)
    source = "openai"
    if not rec:
        rec = _fallback_recommendation(a, b, ctx)
        source = "fallback"

    # Use OpenAI-calibrated scores to decide winner
    sa = rec.get("score_a", a.score)
    sb = rec.get("score_b", b.score)
    if sa > sb:
        winner = "a"
    elif sb > sa:
        winner = "b"
    else:
        if goal == "weight_gain":
            winner = "a" if a.calories > b.calories else ("b" if b.calories > a.calories else "tie")
        else:
            winner = "a" if a.calories < b.calories else ("b" if b.calories < a.calories else "tie")

    # Override the per-food scores for UI with the AI-calibrated ones
    a.score = int(sa)
    a.score_color = score_to_color(a.score)
    b.score = int(sb)
    b.score_color = score_to_color(b.score)

    resp = CompareResponse(
        food_a=a,
        food_b=b,
        winner=winner,
        ai_reasoning=rec.get("reasoning"),
        ai_suggestion=rec.get("suggestion"),
        ai_score_a=int(sa),
        ai_score_b=int(sb),
        ai_source=source,
    )
    _cache_set(ckey, resp.model_dump())
    logger.info(f"compare cache STORE: {ckey[:60]}")
    return resp

async def openai_compare_recommendation(a: FoodNutrition, b: FoodNutrition, ctx: dict) -> Optional[dict]:
    """Call OpenAI gpt-4.1-mini to generate the AI Recommendation payload.
    Returns dict with score_a, score_b, reasoning, suggestion — or None on failure."""
    goal = ctx.get("goal") or "maintenance"
    diet = ctx.get("diet") or "any"
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        system = (
            "You are a concise nutrition coach. Always respond with STRICT JSON only — no markdown, no code fences, no preamble."
        )
        prompt = f"""Compare these two foods for a user whose goal is {goal} (diet={diet}).

FOOD A: {a.name} ({a.quantity_desc}) — {a.calories} kcal, {a.protein_g}g P / {a.carbs_g}g C / {a.fat_g}g F, processed_level={a.processed_level}
FOOD B: {b.name} ({b.quantity_desc}) — {b.calories} kcal, {b.protein_g}g P / {b.carbs_g}g C / {b.fat_g}g F, processed_level={b.processed_level}

Evaluate based on: calories, processing level, and overall health impact relative to the goal.

Return ONLY this JSON shape:
{{
  "score_a": <int 1-10 for FOOD A given goal={goal}>,
  "score_b": <int 1-10 for FOOD B given goal={goal}>,
  "reasoning": "<1-2 short lines in a friendly coach voice that MUST start with 'Given your goal of {goal.replace('_', ' ')}, I'd go with <winner food name>' and then briefly explain why (e.g., 'lighter and less processed', 'more protein', etc.). Max 180 chars. No markdown.>",
  "suggestion": "<one actionable tip (max 130 chars) to apply today. Speak directly to the user using 'you' or 'your'.>"
}}

Scoring rubric (align scores to the goal):
- 8-10: whole food, nutrient-dense, aligned with goal
- 4-7: moderate — processed but nutritious OR whole but misaligned with goal
- 1-3: ultra-processed, refined sugars/carbs, works against the goal"""
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"cmp-{uuid.uuid4()}",
            system_message=system,
        ).with_model("openai", "gpt-4.1-mini")
        resp = await chat.send_message(UserMessage(text=prompt))
        data = _extract_json(resp)
        sa = max(1, min(10, int(data.get("score_a", a.score))))
        sb = max(1, min(10, int(data.get("score_b", b.score))))
        reasoning = str(data.get("reasoning") or "").strip()[:200]
        suggestion = str(data.get("suggestion") or "").strip()[:160]
        if not reasoning or not suggestion:
            return None
        return {"score_a": sa, "score_b": sb, "reasoning": reasoning, "suggestion": suggestion}
    except Exception as e:
        logger.warning(f"openai compare failed: {e}")
        return None

def _fallback_recommendation(a: FoodNutrition, b: FoodNutrition, ctx: dict) -> dict:
    """Pure-logic fallback when the AI call fails. Uses the per-food scores from ai_food_lookup + simple heuristics."""
    goal = ctx.get("goal") or "maintenance"
    goal_h = goal.replace("_", " ")
    if a.score > b.score:
        better, worse, winner_name = a, b, a.name
    elif b.score > a.score:
        better, worse, winner_name = b, a, b.name
    else:
        if goal == "weight_gain":
            if a.calories >= b.calories:
                better, worse, winner_name = a, b, a.name
            else:
                better, worse, winner_name = b, a, b.name
        else:
            if a.calories <= b.calories:
                better, worse, winner_name = a, b, a.name
            else:
                better, worse, winner_name = b, a, b.name
    reasons = []
    if worse.processed_level == "ultra_processed" and better.processed_level != "ultra_processed":
        reasons.append("less processed")
    if goal == "weight_loss" and better.calories < worse.calories:
        reasons.append(f"{worse.calories - better.calories} kcal lighter")
    if goal == "weight_gain" and better.calories > worse.calories:
        reasons.append("more calorie-dense for gain")
    if better.protein_g > worse.protein_g + 2:
        reasons.append("more protein")
    reason_text = " and ".join(reasons) if reasons else "better macro balance for your goal"
    reasoning = f"Given your goal of {goal_h}, I'd go with {winner_name} — {reason_text}."
    if goal == "weight_loss":
        suggestion = f"Pair {winner_name} with extra veggies to stay full longer."
    elif goal == "weight_gain":
        suggestion = f"Add a healthy fat or protein side to {winner_name} to push calories up."
    else:
        suggestion = f"Stick with {winner_name} today and keep portions mindful."
    return {
        "score_a": a.score,
        "score_b": b.score,
        "reasoning": reasoning,
        "suggestion": suggestion,
    }

# ----------- Journal -----------
@api_router.post("/journal", response_model=JournalEntry)
async def journal_add(data: JournalAddIn, user=Depends(get_current_user)):
    if not data.query.strip():
        raise HTTPException(status_code=400, detail="Query required")
    d = data.date or today_str()
    food = await ai_food_lookup(data.query.strip(), user.get("preferences") or {})
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "date": d,
        "meal_type": data.meal_type,
        "name": food.name,
        "quantity_desc": food.quantity_desc,
        "calories": food.calories,
        "protein_g": food.protein_g,
        "carbs_g": food.carbs_g,
        "fat_g": food.fat_g,
        "score": food.score,
        "score_color": food.score_color,
        "processed_level": food.processed_level,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.journal.insert_one(dict(doc))
    return JournalEntry(**{k: doc[k] for k in JournalEntry.model_fields.keys()})

@api_router.post("/journal/direct", response_model=JournalEntry)
async def journal_add_direct(data: JournalAddDirectIn, user=Depends(get_current_user)):
    d = data.date or today_str()
    f = data.food
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "date": d,
        "meal_type": data.meal_type,
        "name": f.name,
        "quantity_desc": f.quantity_desc,
        "calories": f.calories,
        "protein_g": f.protein_g,
        "carbs_g": f.carbs_g,
        "fat_g": f.fat_g,
        "score": f.score,
        "score_color": f.score_color,
        "processed_level": f.processed_level,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.journal.insert_one(dict(doc))
    return JournalEntry(**{k: doc[k] for k in JournalEntry.model_fields.keys()})

@api_router.get("/journal")
async def journal_list(date: Optional[str] = None, user=Depends(get_current_user)):
    d = date or today_str()
    cursor = db.journal.find({"user_id": user["id"], "date": d}, {"_id": 0}).sort("created_at", 1)
    items = await cursor.to_list(500)
    keys = list(JournalEntry.model_fields.keys())
    entries = [JournalEntry(**{k: it.get(k) for k in keys}) for it in items]
    total_cal = sum(e.calories for e in entries)
    total_protein = round(sum(e.protein_g for e in entries), 1)
    total_carbs = round(sum(e.carbs_g for e in entries), 1)
    total_fat = round(sum(e.fat_g for e in entries), 1)
    return {
        "date": d,
        "entries": [e.model_dump() for e in entries],
        "total_calories": total_cal,
        "total_protein_g": total_protein,
        "total_carbs_g": total_carbs,
        "total_fat_g": total_fat,
    }

@api_router.delete("/journal/{entry_id}")
async def journal_delete(entry_id: str, user=Depends(get_current_user)):
    res = await db.journal.delete_one({"id": entry_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return {"ok": True}

# ----------- Log Choice (feeds calories saved) -----------
@api_router.post("/choice/log")
async def log_choice(data: LogChoiceIn, user=Depends(get_current_user)):
    d = data.date or today_str()
    saved = max(0, data.rejected.calories - data.chosen.calories)
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "date": d,
        "chosen_name": data.chosen.name,
        "chosen_calories": data.chosen.calories,
        "rejected_name": data.rejected.name,
        "rejected_calories": data.rejected.calories,
        "calories_saved": saved,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.choices.insert_one(dict(doc))
    return {"ok": True, "calories_saved": saved}

# ----------- Insights -----------
@api_router.get("/insights/weekly")
async def insights_weekly(user=Depends(get_current_user)):
    today = datetime.now(timezone.utc).date()
    days = [(today - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(6, -1, -1)]

    # Fetch journal and choices for week
    journal_cursor = db.journal.find(
        {"user_id": user["id"], "date": {"$in": days}}, {"_id": 0}
    )
    journal = await journal_cursor.to_list(2000)
    choices_cursor = db.choices.find(
        {"user_id": user["id"], "date": {"$in": days}}, {"_id": 0}
    )
    choices = await choices_cursor.to_list(500)

    prefs = user.get("preferences") or {}
    target = calc_daily_calories(prefs) or 2000

    daily = []
    for d in days:
        day_items = [j for j in journal if j["date"] == d]
        cal = sum(it.get("calories", 0) for it in day_items)
        score_vals = [it.get("score", 0) for it in day_items]
        avg_score = round(sum(score_vals) / len(score_vals), 1) if score_vals else 0
        daily.append({
            "date": d,
            "calories": cal,
            "avg_score": avg_score,
            "entries": len(day_items),
        })

    total_cal_week = sum(d["calories"] for d in daily)
    active_days = sum(1 for d in daily if d["entries"] > 0)
    consistency = int(round((active_days / 7) * 100))
    calories_saved = sum(c.get("calories_saved", 0) for c in choices)

    # Today progress
    today_s = today_str()
    today_cal = next((d["calories"] for d in daily if d["date"] == today_s), 0)
    target_pct = min(100, int((today_cal / max(1, target)) * 100))

    # Observations (simple rule-based nudges)
    obs = []
    over_days = sum(1 for d in daily if d["calories"] > target * 1.15)
    under_days = sum(1 for d in daily if 0 < d["calories"] < target * 0.6)
    low_score_days = sum(1 for d in daily if 0 < d["avg_score"] < 5)
    if over_days >= 3:
        obs.append(f"You went over your calorie target on {over_days} days this week.")
    if under_days >= 2:
        obs.append(f"{under_days} days under-logged. Try to capture all meals.")
    if low_score_days >= 3:
        obs.append("Your food score dipped — prioritize whole foods this week.")
    if calories_saved > 500:
        obs.append(f"Eat Smart helped you save {calories_saved} kcal this week — keep it up.")
    if consistency >= 85:
        obs.append("Consistency on point. Strong week.")
    if not obs:
        obs.append("Log a few meals this week to unlock personalized insights.")

    return {
        "target_calories": target,
        "today_calories": today_cal,
        "today_progress_pct": target_pct,
        "daily": daily,
        "total_week_calories": total_cal_week,
        "consistency_score": consistency,
        "calories_saved": calories_saved,
        "observations": obs,
    }

# Register routes
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
