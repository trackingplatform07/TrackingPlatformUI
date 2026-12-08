import React from "react";
import ReportsPage from "./ReportsPage";

// Test Reports: the Reports page in "test" mode — same templates, period, filters and
// columns, limited to the chosen test affiliate, with the test-traffic notice.
export default function TestReportsPage() {
  return <ReportsPage mode="test" />;
}
