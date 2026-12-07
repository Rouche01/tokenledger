import { Suspense } from "react";

import { getBudgetStatus } from "@/lib/alerts/budgets";
import { listAlertRulesPublic } from "@/lib/alerts/rules";
import { requireActiveOrgForPage } from "@/lib/auth/org";

import { BudgetsView } from "@/components/budgets/budgets-view";

async function BudgetsBody() {
  const { organizationId } = await requireActiveOrgForPage();
  const [budgetRows, alertRules] = await Promise.all([
    getBudgetStatus(organizationId),
    Promise.resolve(listAlertRulesPublic(organizationId)),
  ]);
  return <BudgetsView budgets={budgetRows} rules={alertRules} />;
}

export default function BudgetsPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-10">
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading budgets…</p>
        }
      >
        <BudgetsBody />
      </Suspense>
    </main>
  );
}
