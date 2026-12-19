import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireCsrf } from "../../middleware/auth";
import { requireAdmin } from "../../middleware/rbac";
import { validate } from "../../middleware/validate";
import { uploadRosterCsv } from "../../middleware/upload";
import * as controller from "./students.controller";

export const studentsRouter = Router();

studentsRouter.use(requireAuth, requireAdmin);

studentsRouter.post("/import", requireCsrf, uploadRosterCsv.single("file"), controller.importRoster);
studentsRouter.get("/", controller.listStudents);
studentsRouter.get("/unmapped-courses", controller.unmappedCourses);
studentsRouter.patch(
  "/courses/:code/department",
  requireCsrf,
  validate({
    params: z.object({ code: z.string().min(1) }),
    body: z.object({ department_code: z.string().min(1) }),
  }),
  controller.setCourseDepartment,
);
