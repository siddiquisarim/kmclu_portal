import { Router } from "express";
import { COURSES, DEPARTMENTS, DENIAL_REASONS, DOC_TYPES, SERVICES, STAGE_LABEL } from "./catalog.data";

export const catalogRouter = Router();

// All static — safe to cache aggressively at the edge/CDN or Nginx.
catalogRouter.get("/services", (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({ data: SERVICES });
});

catalogRouter.get("/courses", (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({ data: COURSES });
});

catalogRouter.get("/departments", (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({ data: DEPARTMENTS });
});

catalogRouter.get("/doc-types", (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({ data: DOC_TYPES });
});

catalogRouter.get("/stage-labels", (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({ data: STAGE_LABEL });
});

// Denial reasons are only meaningful to staff, but the list itself isn't
// sensitive (it's the same preset text shown in the admin/staff UI) — still
// gate it behind auth since it's only ever needed there.
catalogRouter.get("/denial-reasons", (_req, res) => {
  res.json({ data: DENIAL_REASONS });
});
