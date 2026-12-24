import type { Request } from "express";

/** A minimal Request stand-in for scheduled jobs and CLI scripts, so services and audit() can record "system" as the actor. */
export function systemRequest(job: string): Request {
  return {
    ip: "system",
    user: undefined,
    get: (name: string) => (name.toLowerCase() === "user-agent" ? `system-job:${job}` : undefined),
  } as unknown as Request;
}
