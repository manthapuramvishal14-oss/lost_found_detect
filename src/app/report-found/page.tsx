import React from "react";
import { AppShell } from "@/components/AppShell";
import { ItemReportForm } from "@/components/ItemReportForm";

export default function ReportFoundPage() {
  return (
    <AppShell
      title="Report Found Item"
      subtitle="Log a found item safely — private identifying details stay hidden until ownership is verified."
    >
      <ItemReportForm mode="found" />
    </AppShell>
  );
}
