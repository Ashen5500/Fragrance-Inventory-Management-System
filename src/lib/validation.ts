import { z } from "zod";

/**
 * Normalizes empty strings to null before UUID validation so optional <select>
 * inputs sending "" never fail Zod UUID validation.
 */
export const optionalUuid = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z.string().uuid().nullable().optional()
);

/**
 * Normalizes blank strings to null for optional text fields (e.g., barcode).
 */
export const optionalText = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z.string().nullable().optional()
);

export function formatZodError(error: z.ZodError): string {
  const flat = error.flatten();
  const fieldMessages = Object.entries(flat.fieldErrors)
    .map(([field, msgs]) => `${field}: ${(msgs ?? []).join(", ")}`)
    .filter(Boolean);
  if (fieldMessages.length > 0) {
    return `Validation error (${fieldMessages.join("; ")})`;
  }
  if (flat.formErrors.length > 0) {
    return `Validation error (${flat.formErrors.join("; ")})`;
  }
  return "Validation error";
}
