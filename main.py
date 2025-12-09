from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List, Literal, Optional
import httpx
import os
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
load_dotenv()


app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---- API KEYS ----
SPOONACULAR_API_KEY = os.getenv("SPOONACULAR_API_KEY", "")
EDAMAM_APP_ID = os.getenv("EDAMAM_APP_ID", "")
EDAMAM_APP_KEY = os.getenv("EDAMAM_APP_KEY", "")



# ---- MODELS ----
class RecipeRequest(BaseModel):
    ingredients: List[str]
    mode: Literal["high_protein", "broke", "lazy"] = "broke"


# ---- HELPERS ----
async def fetch_spoonacular_base(ingredients_str: str, mode: str) -> List[dict]:
    """
    Call Spoonacular findByIngredients to get base recipes.
    Uses ranking=2 for 'broke' to minimize missing ingredients. [web:112][web:146]
    """
    if mode == "broke":
        ranking = 2  # minimize missing
        number = 8
    else:
        ranking = 1  # maximize used
        number = 8

    url = "https://api.spoonacular.com/recipes/findByIngredients"
    params = {
        "apiKey": SPOONACULAR_API_KEY,
        "ingredients": ingredients_str,
        "number": number,
        "ranking": ranking,
        "ignorePantry": True,
    }

    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(url, params=params)
    if resp.status_code != 200:
        raise HTTPException(status_code=resp.status_code, detail=f"Spoonacular error: {resp.text}")

    return resp.json()


async def fetch_spoonacular_details(recipe_id: int) -> Optional[dict]:
    """
    Get detailed info for one recipe, including readyInMinutes and nutrition
    when available, using Spoonacular's recipe information endpoint. [web:174][web:175]
    """
    url = f"https://api.spoonacular.com/recipes/{recipe_id}/information"
    params = {
        "apiKey": SPOONACULAR_API_KEY,
        "includeNutrition": True,
    }
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(url, params=params)
    if resp.status_code != 200:
        return None
    return resp.json()


def extract_protein_grams(recipe_info: dict) -> float:
    """
    Read protein grams from Spoonacular nutrition block if present. [web:175]
    """
    nutrition = recipe_info.get("nutrition")
    if not nutrition:
        return 0.0

    nutrients = nutrition.get("nutrients", [])
    for n in nutrients:
        name = n.get("name", "").lower()
        if "protein" in name:
            return float(n.get("amount", 0.0))
    return 0.0


# ---- ROUTES ----
@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/recipes/suggest")
async def suggest_recipes(payload: RecipeRequest):
    if not payload.ingredients:
        raise HTTPException(status_code=400, detail="No ingredients provided")

    ingredients_str = ",".join([i.strip() for i in payload.ingredients if i.strip()])
    if not ingredients_str:
        raise HTTPException(status_code=400, detail="No valid ingredients provided")

    # 1) Base search from Spoonacular
    base_recipes = await fetch_spoonacular_base(ingredients_str, payload.mode)

    # 2) For top few recipes, fetch details (time + nutrition)
    enriched = []
    for r in base_recipes[:5]:
        recipe_id = r.get("id")
        details = await fetch_spoonacular_details(recipe_id)
        if not details:
            continue

        ready_minutes = details.get("readyInMinutes", None)
        protein_grams = extract_protein_grams(details)

        # Simple mode scoring + explanation
        score = 0
        reasons = []

        if payload.mode == "broke":
            used = r.get("usedIngredientCount", 0)
            missed = r.get("missedIngredientCount", 0)
            score += used * 2 - missed * 3
            reasons.append(f"Uses {used} of your ingredients and only {missed} extra.")
        elif payload.mode == "high_protein":
            score += int(protein_grams * 10)
            reasons.append(f"Approx {protein_grams:.0f} g protein per recipe.")
        elif payload.mode == "lazy":
            if ready_minutes is not None:
                # Reward short time
                score += max(0, 60 - ready_minutes)
                reasons.append(f"Ready in about {ready_minutes} minutes.")
            else:
                reasons.append("Time not specified; treated as normal.")

        enriched.append({
            "id": recipe_id,
            "title": r.get("title"),
            "image": r.get("image"),
            "usedIngredients": [ing.get("name") for ing in r.get("usedIngredients", [])],
            "missedIngredients": [ing.get("name") for ing in r.get("missedIngredients", [])],
            "readyInMinutes": ready_minutes,
            "proteinGrams": protein_grams,
            "modeScore": score,
            "modeReason": " ".join(reasons),
            "source": "spoonacular",
        })

    # 3) Sort by score (best for that mode first)
    enriched.sort(key=lambda x: x.get("modeScore", 0), reverse=True)

    return {
        "mode": payload.mode,
        "ingredients": payload.ingredients,
        "recipes": enriched,
    }
