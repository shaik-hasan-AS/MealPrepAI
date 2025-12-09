import { useState, useMemo } from "react";
import type { FormEvent } from "react";
import "./App.css";
import type { Mode, Recipe } from "./api";
import { suggestRecipes } from "./api";

function App() {
  const [ingredientsInput, setIngredientsInput] = useState("eggs, bread, onion");
  const [mode, setMode] = useState<Mode>("broke");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);

  const theme = useMemo(() => {
    switch (mode) {
      case "high_protein":
        return {
          name: "High Protein",
          bg: "#0f172a",
          card: "#1e293b",
          accent: "#3b82f6",
          accentSoft: "#3b82f633",
          text: "#f1f5f9",
        };
      case "lazy":
        return {
          name: "Lazy",
          bg: "#1e1b4b",
          card: "#312e81",
          accent: "#fbbf24",
          accentSoft: "#fbbf2433",
          text: "#f1f5f9",
        };
      case "broke":
      default:
        return {
          name: "Broke",
          bg: "#1a1a2e",
          card: "#16213e",
          accent: "#10b981",
          accentSoft: "#10b98133",
          text: "#f1f5f9",
        };
    }
  }, [mode]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setRecipes([]);

    const ingredients = ingredientsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (ingredients.length === 0) {
      setError("Please enter at least one ingredient.");
      setLoading(false);
      return;
    }

    try {
      const resp = await suggestRecipes({ ingredients, mode });
      setRecipes(resp.recipes);
    } catch (err: any) {
      setError(err.message ?? "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  const canSubmit = ingredientsInput.trim().length > 0;

  return (
    <div
      className="app"
      style={
        {
          "--bg-color": theme.bg,
          "--card-color": theme.card,
          "--accent-color": theme.accent,
          "--accent-soft": theme.accentSoft,
          "--text-color": theme.text,
        } as React.CSSProperties
      }
    >
      <div className="app-inner">
        <header className="header">
          <div>
            <h1>MealPrep AI</h1>
            <p className="subtitle">
              Drop random ingredients. Get chaos → recipes.
            </p>
            <p className="tagline">
              Modes: 💸 Broke · 💪 High Protein · 😴 Lazy
            </p>
          </div>
          <div className="current-mode-pill">
            <span>{theme.name} mode</span>
          </div>
        </header>

        <main className="main">
          <section className="centered">
            <form onSubmit={handleSubmit} className="card">
              <label>
                What do you have?
                <textarea
                  value={ingredientsInput}
                  onChange={(e) => setIngredientsInput(e.target.value)}
                  rows={3}
                  placeholder="eggs, bread, onion"
                />
              </label>

              <div className="modes">
                <span>Mode:</span>
                <button
                  type="button"
                  className={mode === "broke" ? "mode active" : "mode"}
                  onClick={() => setMode("broke")}
                >
                  💸 Broke
                </button>
                <button
                  type="button"
                  className={mode === "high_protein" ? "mode active" : "mode"}
                  onClick={() => setMode("high_protein")}
                >
                  💪 High Protein
                </button>
                <button
                  type="button"
                  className={mode === "lazy" ? "mode active" : "mode"}
                  onClick={() => setMode("lazy")}
                >
                  😴 Lazy
                </button>
              </div>

              <div className="mode-explainer">
                {mode === "broke" && (
                  <span>
                    💸 Uses as much of your stuff as possible, avoids extra
                    shopping.
                  </span>
                )}
                {mode === "high_protein" && (
                  <span>
                    💪 Favors recipes with more protein grams per serving.
                  </span>
                )}
                {mode === "lazy" && (
                  <span>
                    😴 Prioritizes shorter cook time and simpler prep.
                  </span>
                )}
              </div>

              <button type="submit" disabled={loading || !canSubmit}>
                {loading ? "Cooking ideas..." : "Get recipes"}
              </button>

              {error && <p className="error">{error}</p>}
            </form>

            <div className="results">
              {recipes.length > 0 && !loading && (
                <p className="count">
                  {recipes.length} idea{recipes.length > 1 ? "s" : ""} for this
                  mode.
                </p>
              )}
              {recipes.length === 0 && !loading && !error && (
                <p className="empty">
                  No recipes yet. Paste some ingredients and hit{" "}
                  <strong>"Get recipes"</strong>.
                </p>
              )}

              <div className="recipes">
                {recipes.map((r) => (
                  <div key={r.id} className="recipe-card">
                    {r.image && <img src={r.image} alt={r.title} />}
                    <h2>{r.title}</h2>
                    <p className="meta">
                      {r.readyInMinutes
                        ? `⏱ ${r.readyInMinutes} min`
                        : "⏱ time unknown"}
                      {r.proteinGrams
                        ? ` · 💪 ~${Math.round(r.proteinGrams)}g protein`
                        : ""}
                    </p>
                    <p className="reason">{r.modeReason}</p>
                    <p className="ingredients">
                      Uses: {r.usedIngredients.join(", ")}
                      {r.missedIngredients.length > 0 && (
                        <>
                          {" · Buy: "}
                          {r.missedIngredients.join(", ")}
                        </>
                      )}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

export default App;
