import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AuthProvider } from "./Auth";
import { LanguageProvider } from "./i18n";
import { FavoritesProvider } from "./favorites";
import { ToastProvider } from "./toast";
import "./styles.css";
import "./reference-theme.css";
import "./dark.css";
import "./storefront.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode><LanguageProvider><ToastProvider><AuthProvider><FavoritesProvider><App /></FavoritesProvider></AuthProvider></ToastProvider></LanguageProvider></StrictMode>,
);
