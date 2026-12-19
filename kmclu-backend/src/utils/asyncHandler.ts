import type { NextFunction, Request, RequestHandler, Response } from "express";

// Wraps async route/middleware handlers so rejected promises are forwarded
// to Express's error handler instead of crashing the process or hanging.
export function asyncHandler<
  Req extends Request = Request,
  Res extends Response = Response,
>(fn: (req: Req, res: Res, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req as Req, res as Res, next)).catch(next);
  };
}
