"""
Eat Smart backend API tests (pivoted version).
Endpoints covered:
 - /api/auth/register, /api/auth/login, /api/auth/me
 - /api/user/preferences
 - /api/food/lookup, /api/food/compare (Claude AI)
 - /api/journal (POST/GET/DELETE)
 - /api/choice/log
 - /api/insights/weekly
"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://quick-meal-44.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_EMAIL = "demo@eatsmart.com"
DEMO_PW = "Demo@12345"

# Ephemeral user for register/onboarding scenarios
NEW_EMAIL = f"TEST_{uuid.uuid4().hex[:8]}@eatsmart.com"
NEW_PW = "TestPass@12345"
NEW_NAME = "Test User"


@pytest.fixture(scope="session")
def demo_token():
    r = requests.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PW}, timeout=30)
    if r.status_code != 200:
        # maybe not seeded; register
        r2 = requests.post(f"{API}/auth/register", json={"email": DEMO_EMAIL, "password": DEMO_PW, "name": "Demo"}, timeout=30)
        if r2.status_code == 200:
            return r2.json()["token"]
        pytest.skip(f"demo login failed: {r.status_code} {r.text}")
    return r.json()["token"]


@pytest.fixture(scope="session")
def demo_headers(demo_token):
    return {"Authorization": f"Bearer {demo_token}", "Content-Type": "application/json"}


# ---------- Auth ----------
class TestAuth:
    def test_register_new_user(self):
        r = requests.post(f"{API}/auth/register", json={"email": NEW_EMAIL, "password": NEW_PW, "name": NEW_NAME}, timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "token" in body and "user" in body
        user = body["user"]
        assert user["email"] == NEW_EMAIL.lower()
        assert user["onboarded"] is False
        # new user has no bmi yet
        assert user.get("bmi") in (None, 0)
        pytest.new_token = body["token"]
        pytest.new_user_id = user["id"]

    def test_register_duplicate(self):
        r = requests.post(f"{API}/auth/register", json={"email": NEW_EMAIL, "password": NEW_PW, "name": NEW_NAME}, timeout=30)
        assert r.status_code == 400

    def test_login_demo(self, demo_token):
        assert demo_token and len(demo_token) > 20

    def test_login_bad_creds(self):
        r = requests.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": "WRONG"}, timeout=30)
        assert r.status_code == 401

    def test_me_demo_is_onboarded(self, demo_headers):
        r = requests.get(f"{API}/auth/me", headers=demo_headers, timeout=30)
        assert r.status_code == 200, r.text
        u = r.json()
        assert u["onboarded"] is True, f"demo must be onboarded: {u}"
        assert u["bmi"] is not None
        assert u["bmi_category"] in ("Underweight", "Healthy", "Overweight", "Obese")
        assert u["daily_calorie_target"] and u["daily_calorie_target"] > 0
        prefs = u["preferences"]
        assert prefs["height_cm"] == 175
        assert prefs["weight_kg"] == 70
        assert prefs["diet"] == "veg"
        assert prefs["goal"] == "weight_loss"

    def test_me_no_token(self):
        r = requests.get(f"{API}/auth/me", timeout=30)
        assert r.status_code == 401


# ---------- Preferences / Onboarding ----------
class TestPreferences:
    def test_update_prefs_onboards_new_user(self):
        token = getattr(pytest, "new_token", None)
        if not token:
            pytest.skip("no new user token")
        h = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        r = requests.put(f"{API}/user/preferences", headers=h, json={
            "height_cm": 170, "weight_kg": 65, "diet": "non_veg", "goal": "maintenance"
        }, timeout=30)
        assert r.status_code == 200, r.text
        u = r.json()
        assert u["onboarded"] is True
        # BMI 65 / 1.7^2 = 22.5
        assert abs(u["bmi"] - 22.5) < 0.2
        assert u["bmi_category"] == "Healthy"
        # maintenance => 65 * 30 = 1950
        assert u["daily_calorie_target"] == 1950
        assert u["preferences"]["diet"] == "non_veg"
        assert u["preferences"]["goal"] == "maintenance"

    def test_update_partial_name(self):
        token = getattr(pytest, "new_token", None)
        if not token:
            pytest.skip("no token")
        h = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        r = requests.put(f"{API}/user/preferences", headers=h, json={"name": "Renamed"}, timeout=30)
        assert r.status_code == 200
        assert r.json()["name"] == "Renamed"


# ---------- Food AI ----------
class TestFoodAI:
    def test_food_lookup(self, demo_headers):
        r = requests.post(f"{API}/food/lookup", headers=demo_headers, json={"query": "2 rotis with dal"}, timeout=60)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["calories"] > 0
        assert 1 <= body["score"] <= 10
        assert body["score_color"] in ("green", "yellow", "red")
        # color <-> score consistency
        s = body["score"]
        expected = "green" if s >= 7 else ("yellow" if s >= 4 else "red")
        assert body["score_color"] == expected
        assert body["processed_level"] in ("whole", "minimally", "ultra_processed")

    def test_food_lookup_empty_400(self, demo_headers):
        r = requests.post(f"{API}/food/lookup", headers=demo_headers, json={"query": "   "}, timeout=30)
        assert r.status_code == 400

    def test_compare(self, demo_headers):
        r = requests.post(f"{API}/food/compare", headers=demo_headers, json={
            "food_a": "80g Maggi noodles", "food_b": "2 rotis with dal"
        }, timeout=90)
        assert r.status_code == 200, r.text
        body = r.json()
        for k in ("food_a", "food_b", "winner"):
            assert k in body
        assert body["winner"] in ("a", "b", "tie")
        for f in (body["food_a"], body["food_b"]):
            assert 1 <= f["score"] <= 10
            assert f["score_color"] in ("green", "yellow", "red")

    def test_compare_empty_400(self, demo_headers):
        r = requests.post(f"{API}/food/compare", headers=demo_headers, json={"food_a": "", "food_b": "x"}, timeout=30)
        assert r.status_code == 400


# ---------- Journal ----------
class TestJournal:
    def test_add_get_delete_journal(self, demo_headers):
        # add entry
        r = requests.post(f"{API}/journal", headers=demo_headers, json={
            "query": "1 bowl oats with milk", "meal_type": "breakfast"
        }, timeout=60)
        assert r.status_code == 200, r.text
        entry = r.json()
        assert entry["meal_type"] == "breakfast"
        assert entry["calories"] > 0
        eid = entry["id"]

        # list for today
        r2 = requests.get(f"{API}/journal", headers=demo_headers, timeout=30)
        assert r2.status_code == 200
        data = r2.json()
        assert data["total_calories"] >= entry["calories"]
        assert any(e["id"] == eid for e in data["entries"])
        assert data["total_protein_g"] >= 0

        # delete
        r3 = requests.delete(f"{API}/journal/{eid}", headers=demo_headers, timeout=30)
        assert r3.status_code == 200

        # verify gone
        r4 = requests.get(f"{API}/journal", headers=demo_headers, timeout=30)
        assert r4.status_code == 200
        assert not any(e["id"] == eid for e in r4.json()["entries"])

    def test_delete_not_owned(self, demo_headers):
        r = requests.delete(f"{API}/journal/{uuid.uuid4()}", headers=demo_headers, timeout=30)
        assert r.status_code == 404


# ---------- Choice log ----------
class TestChoiceAndInsights:
    def test_log_choice_saves_calories(self, demo_headers):
        chosen = {
            "name": "2 rotis dal", "quantity_desc": "2 pieces", "calories": 300,
            "protein_g": 10, "carbs_g": 50, "fat_g": 5,
            "processed_level": "minimally", "score": 8, "score_color": "green",
        }
        rejected = {
            "name": "Maggi 80g", "quantity_desc": "1 pack", "calories": 420,
            "protein_g": 8, "carbs_g": 55, "fat_g": 16,
            "processed_level": "ultra_processed", "score": 3, "score_color": "red",
        }
        r = requests.post(f"{API}/choice/log", headers=demo_headers, json={"chosen": chosen, "rejected": rejected}, timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["calories_saved"] == 120

    def test_log_choice_no_negative(self, demo_headers):
        chosen = {"name": "A", "quantity_desc": "x", "calories": 500, "protein_g": 1, "carbs_g": 1, "fat_g": 1,
                  "processed_level": "whole", "score": 7, "score_color": "green"}
        rejected = {"name": "B", "quantity_desc": "y", "calories": 300, "protein_g": 1, "carbs_g": 1, "fat_g": 1,
                    "processed_level": "whole", "score": 7, "score_color": "green"}
        r = requests.post(f"{API}/choice/log", headers=demo_headers, json={"chosen": chosen, "rejected": rejected}, timeout=30)
        assert r.status_code == 200
        assert r.json()["calories_saved"] == 0

    def test_insights_weekly_shape(self, demo_headers):
        r = requests.get(f"{API}/insights/weekly", headers=demo_headers, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("target_calories", "today_calories", "today_progress_pct",
                  "daily", "total_week_calories", "consistency_score",
                  "calories_saved", "observations"):
            assert k in d, f"missing {k}"
        assert len(d["daily"]) == 7
        for item in d["daily"]:
            assert set(item.keys()) >= {"date", "calories", "avg_score", "entries"}
        assert 0 <= d["today_progress_pct"] <= 100
        assert 0 <= d["consistency_score"] <= 100
        assert d["calories_saved"] >= 120  # at least from our logged choice
        assert isinstance(d["observations"], list) and len(d["observations"]) >= 1
