import { expect, test } from "@playwright/test";

const username = `e2e_${Date.now()}`;
const password = "Passw0rd123";

async function signIn(page, name, secret) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(name);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/dashboard/);
}

test.describe.serial("a student's first visit", () => {
  test("signs up", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign Up" }).click();
    await expect(page).toHaveURL(/dashboard/);
  });

  test("a wrong password is refused", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Password", { exact: true }).fill("Wrong12345");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page.getByRole("alert")).toContainText("Invalid username or password");
  });

  test("adds a document and opens it", async ({ page, request }) => {
    await signIn(page, username, password);
    const token = await page.evaluate(() => localStorage.getItem("token"));
    const made = await request.post("/api/documents/import/text", {
      headers: { Authorization: `Bearer ${token}` },
      data: { title: "Browser test notes", text: "Mitochondria produce most of the ATP in a cell." },
    });
    const { id } = await made.json();
    await page.goto(`/documents/${id}`);
    await expect(page.getByText("Mitochondria produce most of the ATP")).toBeVisible();
    await expect(page.getByRole("button", { name: "Mind map" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Audio overview" })).toBeVisible();
  });

  test("every main screen loads without errors and fits a phone", async ({ page }) => {
    const problems = [];
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("response", (r) => r.status() >= 500 && problems.push(`${r.status()} ${r.url()}`));
    await signIn(page, username, password);
    await page.setViewportSize({ width: 375, height: 740 });
    for (const path of ["dashboard", "chat", "documents", "courses", "classrooms", "flashcards", "study", "planner", "progress", "notifications", "profile", "settings"]) {
      await page.goto(`/${path}`);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
    expect(problems).toEqual([]);
  });

  test("is installable", async ({ page, request }) => {
    const manifest = await (await request.get("/manifest.webmanifest")).json();
    expect(manifest.icons).toHaveLength(2);
    for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBeTruthy();
    await page.goto("/login");
    await page.evaluate(() => navigator.serviceWorker.ready);
  });

  test("admin sees usage analytics", async ({ page }) => {
    await signIn(page, "admin", "Admin1234");
    await page.goto("/admin/dashboard");
    await expect(page.getByRole("heading", { name: "Usage" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Questions asked" })).toBeVisible();
  });

  test("deletes the account it made", async ({ request }) => {
    const login = await request.post("/api/auth/login", { data: { username, password } });
    const headers = { Authorization: `Bearer ${(await login.json()).access_token}` };
    const gone = await request.delete("/api/auth/account", { headers, data: { password, confirmation: "DELETE" } });
    expect(gone.ok()).toBeTruthy();
  });
});
