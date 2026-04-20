"""Backend test suite for Eat Smart API."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://quick-meal-44.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_EMAIL = "demo@eatsmart.com"
DEMO_PW = "Demo@12345"


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def demo_token(session):
    r = session.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PW}, timeout=30)
    assert r.status_code == 200, f"demo login failed: {r.status_code} {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="session")
def new_user(session):
    email = f"TEST_{uuid.uuid4().hex[:8]}@eatsmart.com"
    r = session.post(f"{API}/auth/register", json={"email": email, "password": "Test@12345", "name": "Test User"}, timeout=30)
    assert r.status_code == 200, r.text
    data = r.json()
    return {"email": email, "token": data["token"], "user": data["user"]}


# --- Auth ---
class TestAuth:
    def test_register_new_user(self, new_user):
        assert new_user["user"]["onboarded"] is False
        assert new_user["user"]["email"] == new_user["email"].lower()

    def test_register_duplicate(self, session, new_user):
        r = session.post(f"{API}/auth/register", json={"email": new_user["email"], "password": "x", "name": "x"})
        assert r.status_code == 400

    def test_login_demo(self, demo_token):
        assert isinstance(demo_token, str) and len(demo_token) > 20

    def test_login_invalid(self, session):
        r = session.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": "wrong"})
        assert r.status_code == 401

    def test_me_requires_auth(self, session):
        r = session.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_returns_user(self, session, demo_token):
        r = session.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {demo_token}"})
        assert r.status_code == 200
        d = r.json()
        assert d["email"] == DEMO_EMAIL
        assert d["onboarded"] is True
        assert "preferences" in d


# --- Preferences / Onboarding ---
class TestPreferences:
    def test_update_sets_onboarded(self, session, new_user):
        h = {"Authorization": f"Bearer {new_user['token']}"}
        r = session.put(f"{API}/user/preferences", headers=h,
                        json={"goal": "fat_loss", "diet": "veg", "budget": "low"})
        assert r.status_code == 200
        d = r.json()
        assert d["onboarded"] is True
        assert d["preferences"]["goal"] == "fat_loss"
        assert d["preferences"]["diet"] == "veg"
        assert d["preferences"]["budget"] == "low"

        # verify persistence
        me = session.get(f"{API}/auth/me", headers=h).json()
        assert me["onboarded"] is True
        assert me["preferences"]["goal"] == "fat_loss"

    def test_partial_update_does_not_set_onboarded(self, session):
        email = f"TEST_{uuid.uuid4().hex[:8]}@eatsmart.com"
        reg = session.post(f"{API}/auth/register", json={"email": email, "password": "Test@12345", "name": "X"}).json()
        h = {"Authorization": f"Bearer {reg['token']}"}
        r = session.put(f"{API}/user/preferences", headers=h, json={"goal": "fat_loss"})
        assert r.status_code == 200
        assert r.json()["onboarded"] is False


# --- Meals ---
class TestMeals:
    def test_suggest_returns_3_options(self, session, demo_token):
        h = {"Authorization": f"Bearer {demo_token}"}
        r = session.get(f"{API}/meals/suggest", headers=h, timeout=60)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["meal_type"] in ("breakfast", "lunch", "dinner")
        assert len(d["options"]) == 3
        opt = d["options"][0]
        for k in ("name", "benefit", "short_desc", "est_calories", "prep_time_min"):
            assert k in opt
        assert isinstance(opt["est_calories"], int)
        assert isinstance(opt["prep_time_min"], int)
        assert d.get("mindful_prompt")

    def test_suggest_with_meal_type(self, session, demo_token):
        h = {"Authorization": f"Bearer {demo_token}"}
        r = session.get(f"{API}/meals/suggest?meal_type=lunch", headers=h, timeout=60)
        assert r.status_code == 200
        assert r.json()["meal_type"] == "lunch"

    def test_plan_returns_three_meals_cached(self, session, demo_token):
        h = {"Authorization": f"Bearer {demo_token}"}
        r1 = session.get(f"{API}/meals/plan", headers=h, timeout=90)
        assert r1.status_code == 200, r1.text
        d = r1.json()
        for k in ("breakfast", "lunch", "dinner", "date"):
            assert k in d
        # second call should return same (cached)
        r2 = session.get(f"{API}/meals/plan", headers=h, timeout=30)
        assert r2.status_code == 200
        assert r2.json()["breakfast"]["name"] == d["breakfast"]["name"]


# --- Tracker ---
class TestTracker:
    def test_today_creates_doc(self, session, demo_token):
        h = {"Authorization": f"Bearer {demo_token}"}
        r = session.get(f"{API}/tracker/today", headers=h)
        assert r.status_code == 200
        d = r.json()
        for k in ("date", "breakfast_done", "lunch_done", "dinner_done", "water_glasses", "had_junk"):
            assert k in d

    def test_meal_toggle(self, session, demo_token):
        h = {"Authorization": f"Bearer {demo_token}"}
        r = session.post(f"{API}/tracker/meal", headers=h, json={"meal_type": "breakfast", "done": True})
        assert r.status_code == 200
        assert r.json()["breakfast_done"] is True
        # verify via GET
        g = session.get(f"{API}/tracker/today", headers=h).json()
        assert g["breakfast_done"] is True
        # toggle back
        r2 = session.post(f"{API}/tracker/meal", headers=h, json={"meal_type": "breakfast", "done": False})
        assert r2.json()["breakfast_done"] is False

    def test_meal_invalid_type(self, session, demo_token):
        h = {"Authorization": f"Bearer {demo_token}"}
        r = session.post(f"{API}/tracker/meal", headers=h, json={"meal_type": "brunch", "done": True})
        assert r.status_code == 400

    def test_water_update(self, session, demo_token):
        h = {"Authorization": f"Bearer {demo_token}"}
        r = session.post(f"{API}/tracker/water", headers=h, json={"glasses": 5})
        assert r.status_code == 200
        assert r.json()["water_glasses"] == 5
        # negative clamped
        r2 = session.post(f"{API}/tracker/water", headers=h, json={"glasses": -3})
        assert r2.json()["water_glasses"] == 0

    def test_junk_toggle(self, session, demo_token):
        h = {"Authorization": f"Bearer {demo_token}"}
        r = session.post(f"{API}/tracker/junk", headers=h, json={"had_junk": True})
        assert r.status_code == 200
        assert r.json()["had_junk"] is True
        r2 = session.post(f"{API}/tracker/junk", headers=h, json={"had_junk": False})
        assert r2.json()["had_junk"] is False


# --- Insights ---
class TestInsights:
    def test_weekly_shape(self, session, demo_token):
        h = {"Authorization": f"Bearer {demo_token}"}
        r = session.get(f"{API}/insights/weekly", headers=h)
        assert r.status_code == 200
        d = r.json()
        for k in ("consistency_score", "streak_days", "calories_saved", "observations", "daily_breakdown",
                  "meals_followed", "water_avg", "junk_days"):
            assert k in d
        assert 0 <= d["consistency_score"] <= 100
        assert len(d["daily_breakdown"]) == 7
        assert isinstance(d["observations"], list) and len(d["observations"]) >= 1


# --- Nudge ---
class TestNudge:
    def test_nudge_returns_message(self, session, demo_token):
        h = {"Authorization": f"Bearer {demo_token}"}
        r = session.get(f"{API}/nudge", headers=h)
        assert r.status_code == 200
        d = r.json()
        assert d["tone"] in ("info", "warn", "cheer")
        assert d["message"]
