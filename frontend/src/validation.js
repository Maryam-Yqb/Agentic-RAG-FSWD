// The same rules as server/src/auth/credentials.dto.ts. The server enforces them.
const USERNAME = /^[A-Za-z0-9_.-]{3,32}$/;

export function signupErrors(username, password) {
  const errors = {};
  if (!USERNAME.test(username)) errors.username = "Use 3–32 letters, numbers, dots, dashes or underscores.";
  if (password.length < 8 || password.length > 72) errors.password = "Use 8–72 characters.";
  else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) errors.password = "Include at least one letter and one number.";
  return errors;
}

export function loginErrors(username, password) {
  const errors = {};
  if (!username) errors.username = "Enter your username.";
  if (!password) errors.password = "Enter your password.";
  return errors;
}
