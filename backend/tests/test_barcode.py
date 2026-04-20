"""Barcode scanner feature tests: /api/food/barcode + /api/journal/direct"""
import os
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://quick-meal-44.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_EMAIL = "demo@eatsmart.com"
DEMO_PW = "Demo@12345"


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PW}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


class TestBarcode:
    def test_barcode_nutella_valid(self, headers):
        r = requests.post(f"{API}/food/barcode", headers=headers, json={"barcode": "3017620422003"}, timeout=60)
        assert r.status_code == 200, r.text
        b = r.json()
        assert b["calories"] > 0
        assert 1 <= b["score"] <= 10
        assert b["score_color"] in ("green", "yellow", "red")
        assert b["processed_level"] in ("whole", "minimally", "ultra_processed")
        s = b["score"]
        expected = "green" if s >= 7 else ("yellow" if s >= 4 else "red")
        assert b["score_color"] == expected
        # Nutella should be ultra-processed per OFF
        assert b["processed_level"] == "ultra_processed"
        # Name should reflect a product
        assert len(b["name"]) > 0

    def test_barcode_invalid_nonnumeric(self, headers):
        r = requests.post(f"{API}/food/barcode", headers=headers, json={"barcode": "abc"}, timeout=30)
        assert r.status_code == 400

    def test_barcode_too_short(self, headers):
        r = requests.post(f"{API}/food/barcode", headers=headers, json={"barcode": "123"}, timeout=30)
        assert r.status_code == 400

    def test_barcode_no_auth(self):
        r = requests.post(f"{API}/food/barcode", json={"barcode": "3017620422003"}, timeout=30)
        assert r.status_code == 401

    def test_barcode_unknown_falls_back(self, headers):
        # Unknown-to-OFF; must not crash, should return a valid FoodNutrition (AI fallback)
        r = requests.post(f"{API}/food/barcode", headers=headers, json={"barcode": "0000000000001"}, timeout=90)
        assert r.status_code == 200, r.text
        b = r.json()
        for k in ("name", "quantity_desc", "calories", "protein_g", "carbs_g", "fat_g", "processed_level", "score", "score_color"):
            assert k in b, f"missing {k}"
        assert 1 <= b["score"] <= 10
        assert b["score_color"] in ("green", "yellow", "red")


class TestJournalDirect:
    def test_journal_direct_add_and_persist(self, headers):
        food = {
            "name": "TEST_Nutella · Ferrero",
            "quantity_desc": "15g (1 serving)",
            "calories": 80,
            "protein_g": 0.9,
            "carbs_g": 8.6,
            "fat_g": 4.6,
            "processed_level": "ultra_processed",
            "score": 2,
            "score_color": "red",
        }
        r = requests.post(f"{API}/journal/direct", headers=headers, json={"food": food, "meal_type": "snack"}, timeout=30)
        assert r.status_code == 200, r.text
        entry = r.json()
        assert entry["meal_type"] == "snack"
        assert entry["calories"] == 80
        assert entry["score"] == 2
        assert entry["score_color"] == "red"
        assert entry["name"].startswith("TEST_")
        eid = entry["id"]

        # Verify in journal list
        r2 = requests.get(f"{API}/journal", headers=headers, timeout=30)
        assert r2.status_code == 200
        assert any(e["id"] == eid for e in r2.json()["entries"])

        # Cleanup
        r3 = requests.delete(f"{API}/journal/{eid}", headers=headers, timeout=30)
        assert r3.status_code == 200

    def test_journal_direct_no_auth(self):
        food = {
            "name": "x", "quantity_desc": "1", "calories": 10, "protein_g": 1, "carbs_g": 1, "fat_g": 1,
            "processed_level": "whole", "score": 5, "score_color": "yellow",
        }
        r = requests.post(f"{API}/journal/direct", json={"food": food, "meal_type": "snack"}, timeout=30)
        assert r.status_code == 401
