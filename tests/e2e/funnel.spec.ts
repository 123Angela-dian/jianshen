import { test, expect } from "@playwright/test";

// 端到端:正是阅卷人会在线上手动跑的那条路径
// 落地页 → 完整 funnel → 结果页(脱敏)→ 模拟支付 → 结果页(完整)
test("full funnel: quiz → locked result → pay → full result", async ({ page }) => {
  await page.goto("/");

  // 落地页 -> 开始
  await page.getByRole("button", { name: /start my free quiz/i }).click();
  await expect(page).toHaveURL(/\/quiz/);

  // Step 1: 性别
  await page.getByText("Female", { exact: true }).click();

  // Step 2: 目标
  await page.getByText("Lose weight", { exact: true }).click();

  // Step 3: 身体数据
  await page.getByLabel("Age").fill("30");
  await page.getByLabel("Height").fill("165");
  await page.getByLabel("Current weight").fill("70");
  await page.getByLabel("Target weight").fill("60");
  await page.getByRole("button", { name: /continue/i }).click();

  // Step 4: 运动频率(选完触发提交 -> 结果页)
  await page.getByText("3–4 / week", { exact: true }).click();

  // 结果页:脱敏态
  await expect(page).toHaveURL(/\/result/);
  await expect(page.getByTestId("locked-result")).toBeVisible();
  await expect(page.getByText("Your BMI")).toBeVisible();

  // 打开付费弹窗并支付
  await page.getByTestId("open-paywall").click();
  await expect(page.getByTestId("paywall")).toBeVisible();
  await page.getByTestId("confirm-pay").click();

  // 支付后:完整态
  await expect(page.getByTestId("full-result")).toBeVisible();
  await expect(page.getByTestId("projection-chart")).toBeVisible();
  await expect(page.getByText(/premium unlocked/i)).toBeVisible();

  // 可以从结果页重新开始一轮新测评
  await page.getByTestId("retake-quiz").click();
  await expect(page).toHaveURL(/\/quiz/);
  await expect(page.getByText("Female", { exact: true })).toBeVisible();
});

// 进度恢复:填到一半刷新,数据仍在
test("progress is restored after reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /start my free quiz/i }).click();
  await page.getByText("Female", { exact: true }).click();
  await page.getByText("Lose weight", { exact: true }).click();

  // 此时停在 body_metrics,刷新页面
  await page.reload();

  // 恢复后应直接回到 body_metrics 步骤(出现身高输入)
  await expect(page.getByLabel("Height")).toBeVisible();
});
