// Each function returns a translation key for the problem, or null when it is fine.
export const passwordProblem = (password, again) => {
  if (password.length < 8 || !/\p{L}/u.test(password) || !/\d/.test(password)) return "passwordRules";
  if (password !== again) return "passwordMismatch";
  return null;
};

export const phoneProblem = (phone) => {
  const digits = phone.replace(/[\s()+-]/g, "");
  return /^\d{10,15}$/.test(digits) ? null : "phoneRules";
};

// Same fields and limit as register_profile in the database.
export const profileProblem = (role, form) => {
  const names = ["firstName", "lastName", "phone", ...(role === "lawyer" ? ["specialization", "barNumber", "experience"] : [])];
  if (names.some((name) => !String(form[name] ?? "").trim())) return "fillAllFields";
  if (names.some((name) => String(form[name]).length > 200)) return "fieldTooLong";
  return phoneProblem(form.phone);
};

export const SPECIALIZATIONS = [
  "Corporate Law",
  "Criminal Law",
  "Family Law",
  "Immigration Law",
  "Intellectual Property",
  "Real Estate Law",
  "Tax Law",
  "Other",
];

// What went wrong at login. Never says whether the email address has an account.
export const loginProblem = (error) => {
  if (error?.code === "email_not_confirmed") return "emailNotConfirmed";
  if (error?.code === "invalid_credentials" || error?.status === 400) return "invalidCredentials";
  if (error?.status === 429) return "tooManyAttempts";
  return "loginUnavailable";
};

export const signUpProblem = (error) => {
  if (error?.code === "user_already_exists" || error?.code === "email_exists") return "emailInUse";
  if (error?.code === "weak_password") return "passwordRules";
  if (error?.code === "email_address_invalid" || error?.code === "validation_failed") return "emailInvalid";
  if (error?.status === 429) return "tooManyAttempts";
  return "accountCreationFailed";
};
