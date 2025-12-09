// src/api.ts
export type Mode = "high_protein" | "broke" | "lazy";

export interface SuggestRequest {
  ingredients: string[];
  mode: Mode;
}

export interface Recipe {
  id: number;
  title: string;
  image?: string;
  usedIngredients: string[];
  missedIngredients: string[];
  readyInMinutes: number | null;
  proteinGrams: number;
  modeScore: number;
  modeReason: string;
}

export interface SuggestResponse {
  mode: Mode;
  ingredients: string[];
  recipes: Recipe[];
}

const API_BASE = "http://127.0.0.1:8000";

export async function suggestRecipes(
  body: SuggestRequest
): Promise<SuggestResponse> {
  const res = await fetch(`${API_BASE}/recipes/suggest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API error ${res.status}: ${text}`);
  }

  return res.json();
}
