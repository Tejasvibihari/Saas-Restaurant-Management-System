const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Classifies a single "email or mobile" input.
 * Returns { type: "email" | "phone", value } or { error }.
 */
export function parseIdentifier(raw) {
  const input = String(raw ?? "").trim();
  if (!input) return { error: "Enter your email or mobile number." };

  if (input.includes("@")) {
    const value = input.toLowerCase();
    return EMAIL.test(value) && value.length <= 254
      ? { type: "email", value }
      : { error: "Enter a valid email address." };
  }

  const cleaned = input.replace(/[\s\-().]/g, "");
  if (!/^\+?\d{7,15}$/.test(cleaned)) {
    return { error: "Enter a valid email or mobile number." };
  }
  return { type: "phone", value: cleaned };
}

export function validatePhone(raw) {
  const cleaned = String(raw ?? "").trim().replace(/[\s\-().]/g, "");
  if (!cleaned) return "Enter a contact number.";
  if (!/^\+?\d{7,15}$/.test(cleaned)) return "Enter a valid phone number.";
  return "";
}

export const normalizePhone = (raw) =>
  String(raw ?? "").trim().replace(/[\s\-().]/g, "");

/** 0-4 score + label for the password meter. Server rule: 8-72 chars. */
export function passwordStrength(pw) {
  if (!pw) return { score: 0, label: "" };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (pw.length < 8) score = Math.min(score, 1);
  return { score, label: ["Too short", "Weak", "Okay", "Good", "Strong"][score] };
}

export function validatePassword(pw) {
  if (!pw || pw.length < 8) return "Password must be at least 8 characters.";
  if (new TextEncoder().encode(pw).length > 72)
    return "Password must be 72 characters or fewer.";
  return "";
}
