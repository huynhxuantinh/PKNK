import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";

import { branchReport } from "../api/management";
import { useAuth } from "../auth/AuthContext";
import { canAccessArea } from "../auth/roles";
import { BranchReportDashboard } from "../components/branch-management/BranchReportDashboard";
import {
  type BranchReportData,
  validateReportDateRange,
} from "../components/branch-management/branchReportPresentation";
import { ManagedBranchSelector } from "../components/branch-management/ManagedBranchSelector";
import { resolveScopedManagedBranchId } from "../components/branch-management/managedBranchSelection";
import { useManagedBranches } from "../components/branch-management/useManagedBranches";
import { printBranchReport } from "../components/branch-management/reportPdf";
import styles from "./BranchReportsPage.module.css";
import "./BranchReportsPage.legacy.css";

const iso = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

export function BranchReportsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const requestedBranchId = Number(params.get("chi-nhanh")) || 0;
  const managedBranches = useManagedBranches(user);
  const branchId =
    resolveScopedManagedBranchId({
      isBranchAdmin: managedBranches.isBranchAdmin,
      primaryBranchId: managedBranches.primaryBranchId,
      requestedBranchId: requestedBranchId || null,
      branches: managedBranches.branches,
      loaded: !managedBranches.loading,
    }) ?? 0;
  const [from, setFrom] = useState(() =>
    iso(new Date(Date.now() - 29 * 86400000)),
  );
  const [to, setTo] = useState(() => iso(new Date()));
  const [data, setData] = useState<BranchReportData | null>(null);
  const [loadedRange, setLoadedRange] = useState<{
    branchId: number;
    from: string;
    to: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const loadedBranchRef = useRef<number | null>(null);
  const requestIdRef = useRef(0);
  const reportAbortRef = useRef<AbortController | null>(null);
  const branchName =
    managedBranches.branches.find((branch) => branch.id_branch === branchId)
      ?.name || `Chi nhánh #${branchId}`;

  const load = useCallback(async () => {
    const rangeError = validateReportDateRange(from, to);

    if (rangeError) {
      requestIdRef.current += 1;
      reportAbortRef.current?.abort();
      setLoading(false);
      setData(null);
      setLoadedRange(null);
      setError(rangeError);
      return;
    }

    reportAbortRef.current?.abort();
    const controller = new AbortController();
    reportAbortRef.current = controller;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    setLoading(true);
    setData(null);
    setLoadedRange(null);
    setError("");

    try {
      const [revenue, appointments, chairs] = await Promise.all([
        branchReport(branchId, "revenue", from, to, controller.signal),
        branchReport(branchId, "appointments", from, to, controller.signal),
        branchReport(
          branchId,
          "chair-utilization",
          from,
          to,
          controller.signal,
        ),
      ]);

      if (controller.signal.aborted || requestId !== requestIdRef.current)
        return;

      setData({
        revenue: revenue.data as unknown as BranchReportData["revenue"],
        appointments:
          appointments.data as unknown as BranchReportData["appointments"],
        chairs: chairs.data as unknown as BranchReportData["chairs"],
      });
      setLoadedRange({ branchId, from, to });
    } catch (caught) {
      if (controller.signal.aborted || requestId !== requestIdRef.current)
        return;
      setData(null);
      setLoadedRange(null);
      setError(
        caught instanceof Error ? caught.message : "Không thể tải báo cáo.",
      );
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [branchId, from, to]);

  const hasUnappliedDateRange =
    !loadedRange ||
    loadedRange.branchId !== branchId ||
    loadedRange.from !== from ||
    loadedRange.to !== to;

  useEffect(() => {
    if (branchId && loadedBranchRef.current !== branchId) {
      loadedBranchRef.current = branchId;
      void load();
    }
  }, [branchId, load]);

  useEffect(() => () => {
    reportAbortRef.current?.abort();
    loadedBranchRef.current = null;
  }, []);

  if (!canAccessArea(user, "MANAGEMENT")) {
    return <Navigate to="/quan-ly-chi-nhanh" replace />;
  }

  if (!branchId) {
    return (
      <div className="branch-management-page branch-report-page">
        <main className="branch-management-main">
          <ManagedBranchSelector
            branches={managedBranches.branches}
            loading={managedBranches.loading}
            error={managedBranches.error}
            onSelect={(selectedBranchId) => {
              setParams({ "chi-nhanh": String(selectedBranchId) });
            }}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="branch-management-page branch-report-page">
      <main className={`branch-management-main ${styles.page}`}>
        <Link
          className="staff-schedule-back"
          to={`/quan-ly-chi-nhanh?chi-nhanh=${branchId}`}
        >
          ← Quay lại quản lý chi nhánh
        </Link>
        <header className={styles.hero}>
          <p>Báo cáo vận hành</p>
          <h1>Báo cáo chi nhánh</h1>
          <p>{branchName} · Theo dõi doanh thu, lịch hẹn và hiệu suất sử dụng ghế.</p>
        </header>
        <div className="branch-management-filters">
          <button
            className="branch-report-print-button"
            type="button"
            disabled={!data || loading || hasUnappliedDateRange}
            title={
              hasUnappliedDateRange
                ? "Hãy xem báo cáo với khoảng ngày mới trước khi xuất PDF."
                : undefined
            }
            onClick={() =>
              data &&
              loadedRange &&
              printBranchReport({
                branchName,
                from: loadedRange.from,
                to: loadedRange.to,
                data,
              })
            }
          >
            Xuất PDF
          </button>
          <label>
            Từ ngày
            <input
              type="date"
              value={from}
              max={to}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label>
            Đến ngày
            <input
              type="date"
              value={to}
              min={from}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
          <button type="button" disabled={loading} onClick={() => void load()}>
            {loading ? "Đang tải..." : "Xem báo cáo"}
          </button>
        </div>

        {error && (
          <div className="app-error" role="alert">
            {error}
          </div>
        )}
        {loading && (
          <p className="branch-report-loading" role="status" aria-live="polite">
            Đang tải báo cáo...
          </p>
        )}
        {!loading && data && <BranchReportDashboard data={data} />}
      </main>
    </div>
  );
}
