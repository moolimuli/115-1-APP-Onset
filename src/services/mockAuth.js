const SESSION_KEY = "onset.mock.session";

export function currentUser() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function signInDemo() {
  await new Promise((resolve) => setTimeout(resolve, 240));
  const user = { uid: "demo-student", displayName: "于涵", email: "demo.student@example.com", initials: "于" };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
  return user;
}

export function signOutDemo() {
  sessionStorage.removeItem(SESSION_KEY);
}
