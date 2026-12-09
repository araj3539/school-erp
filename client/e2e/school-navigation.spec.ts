import { expect, test } from "@playwright/test";

test("switch schools and navigate academic sections without reloading", async ({ page }) => {
  const schools = ["a", "b"].map(id => ({ id, name: id, code: id }));
  await page.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const school = route.request().headers()["x-school-id"];
    if (path.endsWith("/auth/me")) {
      await route.fulfill({ json: { user: { role: "super_admin", email: "demo@example.test" }, schools } });
    } else if (path.endsWith("/notices")) {
      await route.fulfill({ json: { data: [{ _id: school, title: "Notice " + school, priority: "normal", audience: "school" }], pagination: { totalPages: 1 } } });
    } else {
      await route.fulfill({ json: { data: [], pagination: { totalPages: 0 } } });
    }
  });
  await page.goto("/notices");
  await expect(page.getByText("Notice a", { exact: true })).toBeVisible();
  await page.getByLabel("Active school").selectOption("b");
  await expect(page.getByText("Notice b", { exact: true })).toBeVisible();
  await expect(page.getByText("Notice a", { exact: true })).toHaveCount(0);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  for (const [link, heading] of [["Homework", "Homework"], ["Timetable", "Timetable"], ["Notices", "Notice board"]]) {
    await nav.getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("main").getByRole("heading", { name: heading, exact: true, level: 1 })).toBeVisible();
  }
});
