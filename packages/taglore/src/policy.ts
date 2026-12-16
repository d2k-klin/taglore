import { z } from "zod";
import type { EvidenceIndex } from "./evidence-index.js";

export const PolicySchema = z.strictObject({
  requireSecurityScan: z.boolean().optional(),
  requireSecurityContact: z.boolean().optional(),
  requireSupportUntil: z.boolean().optional(),
  requireVerifiedNotes: z.boolean().optional(),
  maxOpenCritical: z.number().int().nonnegative().optional(),
  maxStyleIssues: z.number().int().nonnegative().optional(),
  minStatements: z.number().int().nonnegative().optional(),
}).refine(value => Object.keys(value).length > 0, "Provide at least one policy rule");

export type ReleasePolicy = z.infer<typeof PolicySchema>;

export function evaluatePolicy(p: ReleasePolicy, index: EvidenceIndex) {
  const failures: string[] = [];
  if ((p.requireSecurityScan || p.maxOpenCritical !== undefined) && !index.security)
    failures.push("A security scan is required");
  if (p.requireSecurityContact && !index.support?.contact) failures.push("Missing security contact");
  if (p.requireSupportUntil && !index.support?.until) failures.push("Missing support deadline");
  if (p.requireVerifiedNotes && (index.notes.reused || index.notes.unverified > 0))
    failures.push("Every statement must be checked and verified in this run");
  if (p.maxOpenCritical !== undefined && index.security && index.security.open.critical > p.maxOpenCritical)
    failures.push("Open critical findings exceed " + p.maxOpenCritical);
  if (p.maxStyleIssues !== undefined && index.notes.styleIssues > p.maxStyleIssues)
    failures.push("Style issues exceed " + p.maxStyleIssues);
  if (p.minStatements !== undefined && index.notes.statements < p.minStatements)
    failures.push("Expected at least " + p.minStatements + " statements");
  return { ready: failures.length === 0, failures };
}
