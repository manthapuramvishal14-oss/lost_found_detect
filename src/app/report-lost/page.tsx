import React from "react";
import { AppShell } from "@/components/AppShell";
import { ItemReportForm } from "@/components/ItemReportForm";

export default function ReportLostPage() {
  return (
    <AppShell
      title="Report Lost Item"
      subtitle="Log your missing item and launch the 4-stage AI investigation coordinator."
    >
      <ItemReportForm mode="lost" />
    </AppShell>
  );
}
