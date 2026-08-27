import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Home from "../../app/page";
import "../../app/globals.css";

const root = document.getElementById("root");

if (!root) throw new Error("Company landing root element was not found.");

const publicBasePath = import.meta.env.BASE_URL.replace(/\/*$/, "/");
document.documentElement.style.setProperty("--bitunix-brand-logo", `url("${publicBasePath}assets/bitunix-logo.png")`);
document.documentElement.style.setProperty("--bitunix-hero-image", `url("${publicBasePath}assets/ambassador-cyber-network-v2.png")`);

createRoot(root).render(
  <StrictMode>
    <Home />
  </StrictMode>,
);
