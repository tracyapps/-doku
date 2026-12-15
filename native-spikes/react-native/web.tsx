import { createRoot } from "react-dom/client";
import logo from "../../app/public/assets/brand/doku-logo.svg?url";
import { Player } from "./Player";
import type { ProbePlatform } from "./native-platform";
import { STORAGE_KEY } from "./player-state";

const platform: ProbePlatform = {
  async load() {
    return localStorage.getItem(STORAGE_KEY);
  },
  async save(value) {
    localStorage.setItem(STORAGE_KEY, value);
  },
  async share(message) {
    if (navigator.share) {
      try {
        await navigator.share({ text: message });
        return "shared";
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      }
    }
    await navigator.clipboard.writeText(message);
    return "copied";
  },
};

const root = document.getElementById("root");
if (!root) throw new Error("The renderer mount point is missing.");
createRoot(root).render(<Player platform={platform} logo={{ uri: logo }} />);
