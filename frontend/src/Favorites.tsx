import { useEffect, useState } from "react";
import RecipeCard from "./RecipeCard";
import type { Recipe } from "./RecipeCard";
import type { MeasurementSystem } from "./measurements";
import { supabase } from "./supabase";

async function requestFavorites(userId: string, options?: RequestInit) {
  const session = (await supabase?.auth.getSession())?.data.session;
  if (!session || session.user.id !== userId) {
    throw new Error("Sign in with Google to use favorites.");
  }

  const headers = new Headers(options?.headers);
  headers.set("Authorization", `Bearer ${session.access_token}`);
  const response = await fetch("/api/favorites", { ...options, headers });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    throw new Error(payload?.error || "Favorites are unavailable. Please try again.");
  }
  return payload;
}

export function FavoriteButton({ recipe, userId }: { recipe: Recipe; userId: string }) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | "alreadySaved" | "error">("idle");
  const complete = state === "saved" || state === "alreadySaved";

  async function save() {
    setState("saving");
    try {
      const { url, title, ingredients, steps } = recipe;
      const payload = await requestFavorites(userId, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, title, ingredients, steps }),
      });
      if (typeof payload.alreadySaved !== "boolean") throw new Error("Unexpected save response");
      setState(payload.alreadySaved ? "alreadySaved" : "saved");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="mt-4">
      {!complete && (
        <button
          type="button"
          onClick={save}
          disabled={state === "saving"}
          className="rounded-[9px] border border-line px-3 py-2 text-xs font-semibold text-forest hover:bg-[#eaf0df] disabled:opacity-60"
        >
          {state === "saving" ? "Saving…" : "Save to favorites"}
        </button>
      )}
      <p role="status" className="text-xs text-muted">
        {state === "saved" && "Saved to favorites."}
        {state === "alreadySaved" && "Already in favorites."}
        {state === "error" && "Could not save this recipe. Try again."}
      </p>
    </div>
  );
}

interface FavoritesProps {
  userId: string;
  measurementSystem: MeasurementSystem;
}

export default function Favorites({ userId, measurementSystem }: FavoritesProps) {
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const payload = await requestFavorites(userId, { signal: controller.signal });
        if (!Array.isArray(payload.recipes)) throw new Error("Could not load your favorites.");
        if (!controller.signal.aborted) setRecipes(payload.recipes);
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(error instanceof Error ? error.message : "Could not load your favorites.");
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [userId, attempt]);

  function retry() {
    setError("");
    setAttempt((value) => value + 1);
  }

  return (
    <section className="mx-auto max-w-6xl py-11" aria-labelledby="favorites-title">
      <h1 id="favorites-title" className="mb-6 font-display text-[32px]">Favorite recipes</h1>
      {error ? (
        <div className="text-sm">
          <p role="alert">{error}</p>
          <button type="button" onClick={retry} className="mt-3 font-semibold underline">
            Try again
          </button>
        </div>
      ) : recipes === null ? (
        <p role="status" className="text-sm text-muted">Loading favorites…</p>
      ) : recipes.length === 0 ? (
        <p className="text-sm text-muted">Recipes you save from search will appear here.</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {recipes.map((recipe) => (
            <RecipeCard key={recipe.url} recipe={recipe} measurementSystem={measurementSystem} />
          ))}
        </div>
      )}
    </section>
  );
}
