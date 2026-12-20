import { ApiError } from "./ApiError.js";

/** One password policy for register, reset and change (the React forms show the same rules). */
export function assertStrongPassword(pw) {
  if (typeof pw !== "string" || pw.length < 8) {
    throw new ApiError(422, "Password must be at least 8 characters");
  }
  if (pw.length > 128) throw new ApiError(422, "Password is too long (max 128 characters)");
  if (!/[A-Z]/.test(pw)) throw new ApiError(422, "Password needs at least one uppercase letter");
  if (!/\d/.test(pw)) throw new ApiError(422, "Password needs at least one number");
}
