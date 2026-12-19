import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny } from "zod";
import { ApiError } from "../utils/apiError";

type Schemas = {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
};

/** Validates & replaces req.body/query/params with the parsed (and coerced/stripped) data. */
export function validate(schemas: Schemas) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (schemas.body) req.body = schemas.body.parse(req.body);
      if (schemas.query) req.query = schemas.query.parse(req.query) as typeof req.query;
      if (schemas.params) req.params = schemas.params.parse(req.params) as typeof req.params;
      next();
    } catch (err: any) {
      next(
        ApiError.badRequest(
          "Validation failed",
          err?.issues?.map((i: any) => ({ path: i.path.join("."), message: i.message })) ?? String(err),
        ),
      );
    }
  };
}
