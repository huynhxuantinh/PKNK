import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";

import { createPayosPayment, getPatientInvoice } from "../api/billing";
import { apiRequest, downloadAuthenticatedFile } from "../api/client";
import { listBranchDentists, listPatientRescheduleSlots } from "../api/booking";
import { AuthBar } from "../auth/AuthBar";
import { PublicMobileNavigation } from "../components/public/PublicMobileNavigation";
import { useAuth } from "../auth/AuthContext";
import { hcmDate } from "../components/branch-management/appointmentPresentation";
import { AuthenticatedThumbnail } from "../components/clinical/AuthenticatedThumbnail";
import { ClinicalImageLightbox } from "../components/clinical/ClinicalImageLightbox";
import { PatientInvoiceActions } from "../components/billing/PatientInvoiceActions";
import { PatientAccountNavigation } from "../components/patient/PatientAccountNavigation";
import { dateInputValue } from "../features/booking/bookingState";
import { formatHcmDateTime, formatHcmDayOfMonth, formatHcmShortMonth, formatHcmTime } from "../utils/hcmDateTime";
import { Seo } from "../seo/Seo";
import type {
  ClinicalAttachment,
  BranchDentist,
  PatientAppointment,
  PatientAppointmentsResponse,
  PatientClinicalEncounter,
  PatientClinicalEncountersResponse,
  PatientAppointmentStatus,
  PatientInvoice,
  PatientInvoicesResponse,
  Notification,
  NotificationsResponse,
  Slot,
} from "../types/api";
import styles from "./PatientRecordsPages.module.css";

const appointmentStatus: Record<PatientAppointmentStatus, string> = {
  PENDING: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  CHECKED_IN: "Đã đến",
  IN_PROGRESS: "Đang khám",
  COMPLETED: "Đã hoàn thành",
  CANCELLED: "Đã hủy",
  NO_SHOW: "Không đến",
};

const PATIENT_INVOICE_PAGE_SIZE = 10;

function formatDateTime(value: string | null) {
  if (!value) return "Chưa cập nhật";
  return formatHcmDateTime(value);
}

function formatSlotTime(value: string) {
  return formatHcmTime(value);
}

function isOverdueUnprocessedAppointment(appointment: PatientAppointment) {
  return (
    ["PENDING", "CONFIRMED"].includes(appointment.status) &&
    new Date(appointment.starts_at).getTime() < Date.now()
  );
}

function RecordsLayout({
  title,
  description,
  path,
  children,
}: {
  title: string;
  description: string;
  path: string;
  children: ReactNode;
}) {
  const isWarmPage = ["/lich-hen", "/lich-su-kham", "/hoa-don", "/thong-bao"].includes(path);
  return (
    <div className={`site-shell patient-records-page ${isWarmPage ? "patient-records-warm" : ""} ${styles.page}`}>
      <Seo
        title={`${title} | DentaVie`}
        description={description}
        path={path}
        noIndex
      />
      <header className="site-header">
        <Link className="brand" to="/" aria-label="Trang chủ DentaVie">
          <img
            src={isWarmPage ? "/branding/dentavie-logo-horizontal-white.png" : "/branding/dentavie-logo-horizontal-color.png"}
            alt="DentaVie"
          />
        </Link>
        <nav className="main-nav" aria-label="Điều hướng chính">
          <Link to="/">Trang chủ</Link>
          <Link to="/dat-lich">Đặt lịch khám</Link>
          <Link to="/bang-gia">Bảng giá</Link>
        </nav>
        <div className="header-actions">
          <AuthBar />
          <PublicMobileNavigation
            links={[
              { to: "/", label: "Trang chủ" },
              { to: "/dat-lich", label: "Đặt lịch khám" },
              { to: "/bang-gia", label: "Bảng giá" },
            ]}
          />
        </div>
      </header>
      <main className="patient-records-main">
        <header className="patient-records-heading">
          <p className="eyebrow">Tài khoản của tôi</p>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        <PatientAccountNavigation />
        {children}
      </main>
    </div>
  );
}

function RecordState({ children }: { children: ReactNode }) {
  return <div className="patient-record-state">{children}</div>;
}

export function PatientAppointmentsPage() {
  const { isAuthenticated } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedAppointmentCode = searchParams.get("appointment");
  const [appointments, setAppointments] = useState<PatientAppointment[] | null>(
    null,
  );
  const [meta, setMeta] = useState<PatientAppointmentsResponse["meta"] | null>(
    null,
  );
  const [scope, setScope] = useState<"UPCOMING" | "HISTORY">(() =>
    searchParams.get("scope") === "HISTORY" ? "HISTORY" : "UPCOMING",
  );
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancellingCode, setCancellingCode] = useState("");
  const [cancellingAppointment, setCancellingAppointment] =
    useState<PatientAppointment | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [rescheduling, setRescheduling] = useState<PatientAppointment | null>(
    null,
  );
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleDentists, setRescheduleDentists] = useState<BranchDentist[]>([]);
  const [rescheduleDentistId, setRescheduleDentistId] = useState<number | null>(null);
  const [loadingRescheduleDentists, setLoadingRescheduleDentists] = useState(false);
  const [slotOptions, setSlotOptions] = useState<Slot[] | null>(null);
  const [rescheduleError, setRescheduleError] = useState("");
  const [rescheduleIdempotencyKey, setRescheduleIdempotencyKey] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submittingReschedule, setSubmittingReschedule] = useState(false);
  const appointmentRequestId = useRef(0);
  const appointmentRequestController = useRef<AbortController | null>(null);
  const slotRequestId = useRef(0);
  const slotRequestController = useRef<AbortController | null>(null);

  function clearRescheduleSlots() {
    slotRequestId.current += 1;
    slotRequestController.current?.abort();
    slotRequestController.current = null;
    setSlotOptions(null);
    setLoadingSlots(false);
    setRescheduleError("");
  }

  useEffect(
    () => () => {
      appointmentRequestId.current += 1;
      appointmentRequestController.current?.abort();
      slotRequestId.current += 1;
      slotRequestController.current?.abort();
    },
    [],
  );

  const loadAppointments = useCallback(async () => {
    if (!isAuthenticated) return;
    const requestId = ++appointmentRequestId.current;
    appointmentRequestController.current?.abort();
    const controller = new AbortController();
    appointmentRequestController.current = controller;
    setAppointments(null);
    setError("");
    try {
      if (requestedAppointmentCode) {
        const response = await apiRequest<{ data: PatientAppointment }>(
          `/patients/me/appointments/${encodeURIComponent(requestedAppointmentCode)}/`,
          { signal: controller.signal },
          { auth: true },
        );
        if (controller.signal.aborted || requestId !== appointmentRequestId.current)
          return;
        const historyStatus = ["COMPLETED", "CANCELLED", "NO_SHOW"].includes(
          response.data.status,
        );
        setScope(historyStatus ? "HISTORY" : "UPCOMING");
        setAppointments([response.data]);
        setMeta({ count: 1, page: 1, page_size: 10, total_pages: 1 });
        return;
      }
      const response = await apiRequest<PatientAppointmentsResponse>(
        `/patients/me/appointments/?scope=${scope}&page=${page}&page_size=10`,
        { signal: controller.signal },
        { auth: true },
      );
      if (
        controller.signal.aborted ||
        requestId !== appointmentRequestId.current
      )
        return;
      setAppointments(response.data);
      setMeta(response.meta);
    } catch {
      if (
        controller.signal.aborted ||
        requestId !== appointmentRequestId.current
      )
        return;
      setError("Không thể tải lịch hẹn. Vui lòng thử lại.");
    }
  }, [isAuthenticated, page, requestedAppointmentCode, scope]);

  useEffect(() => {
    void loadAppointments();
  }, [loadAppointments]);

  function changeScope(nextScope: "UPCOMING" | "HISTORY") {
    appointmentRequestId.current += 1;
    appointmentRequestController.current?.abort();
    appointmentRequestController.current = null;
    setAppointments(null);
    setMeta(null);
    setScope(nextScope);
    setPage(1);
    setNotice("");
    setSearchParams({ scope: nextScope });
  }

  async function findRescheduleSlots() {
    if (!rescheduling || !rescheduleDate) return;
    const requestId = ++slotRequestId.current;
    const requestedDate = rescheduleDate;
    const requestedCode = rescheduling.public_code;
    slotRequestController.current?.abort();
    const controller = new AbortController();
    slotRequestController.current = controller;
    setRescheduleError("");
    setSlotOptions(null);
    setLoadingSlots(true);
    try {
      const response = await listPatientRescheduleSlots(
        requestedCode,
        requestedDate,
        rescheduleDentistId || undefined,
        controller.signal,
      );
      if (requestId !== slotRequestId.current) return;
      setSlotOptions(response.data);
    } catch (reason) {
      if (controller.signal.aborted || requestId !== slotRequestId.current)
        return;
      setRescheduleError(
        reason instanceof Error ? reason.message : "Không thể tìm giờ trống.",
      );
    } finally {
      if (requestId === slotRequestId.current) setLoadingSlots(false);
    }
  }

  async function rescheduleAppointment(slot: Slot) {
    if (!rescheduling || !rescheduleIdempotencyKey || submittingReschedule)
      return;
    if (
      !rescheduleDate ||
      hcmDate(new Date(slot.starts_at)) !== rescheduleDate
    ) {
      setRescheduleError(
        "Khung giờ không thuộc ngày đang chọn. Hãy tìm lại giờ trống.",
      );
      return;
    }
    setRescheduleError("");
    setSubmittingReschedule(true);
    try {
      await apiRequest<{ data: PatientAppointment }>(
        `/patients/me/appointments/${rescheduling.public_code}/reschedule/`,
        {
          method: "POST",
          body: JSON.stringify({
            starts_at: slot.starts_at,
            dentist_id: rescheduleDentistId || undefined,
            reason: "Người bệnh chủ động đổi lịch.",
            idempotency_key: rescheduleIdempotencyKey,
          }),
        },
        { auth: true },
      );
      clearRescheduleSlots();
      setRescheduling(null);
      setRescheduleIdempotencyKey("");
      setNotice("Đã tạo lịch hẹn mới theo thời gian bạn chọn.");
      await loadAppointments();
    } catch (reason) {
      setRescheduleError(
        reason instanceof Error
          ? reason.message
          : "Không thể đổi lịch. Vui lòng thử lại.",
      );
    } finally {
      setSubmittingReschedule(false);
    }
  }

  async function openReschedule(appointment: PatientAppointment) {
    clearRescheduleSlots();
    setRescheduling(appointment);
    setRescheduleDate("");
    setRescheduleDentistId(appointment.dentist_id);
    setRescheduleDentists([]);
    setRescheduleIdempotencyKey(`patient-${crypto.randomUUID()}`);
    setLoadingRescheduleDentists(true);
    try {
      const response = await listBranchDentists(appointment.branch_id, appointment.service_id);
      setRescheduleDentists(response.data);
    } catch (reason) {
      setRescheduleError(reason instanceof Error ? reason.message : "Không thể tải danh sách nha sĩ.");
    } finally {
      setLoadingRescheduleDentists(false);
    }
  }

  async function cancelAppointment() {
    if (!cancellingAppointment || !cancelReason.trim()) return;
    const appointment = cancellingAppointment;
    setCancellingCode(appointment.public_code);
    setError("");
    setNotice("");
    try {
      await apiRequest<{ data: PatientAppointment }>(
        `/patients/me/appointments/${appointment.public_code}/cancel/`,
        {
          method: "POST",
          body: JSON.stringify({ reason: cancelReason.trim() }),
        },
        { auth: true },
      );
      setNotice("Đã hủy lịch khám.");
      setCancellingAppointment(null);
      setCancelReason("");
      await loadAppointments();
    } catch (reason) {
      // The cancellation can have committed even if its response was lost.
      // Read the authoritative appointment state before showing an error.
      try {
        const current = await apiRequest<{ data: PatientAppointment }>(
          `/patients/me/appointments/${appointment.public_code}/`,
          {},
          { auth: true },
        );
        if (current.data.status === "CANCELLED") {
          setNotice("Đã hủy lịch khám.");
          setCancellingAppointment(null);
          setCancelReason("");
          await loadAppointments();
          return;
        }
      } catch {
        // Keep the original cancellation error when the reconciliation read fails.
      }
      setError(
        reason instanceof Error
          ? reason.message
          : "Không thể hủy lịch. Vui lòng thử lại.",
      );
    } finally {
      setCancellingCode("");
    }
  }

  if (!isAuthenticated) {
    return <Navigate to="/dang-nhap?returnTo=%2Flich-hen" replace />;
  }

  return (
    <RecordsLayout
      title="Lịch đã đặt"
      description={
        scope === "UPCOMING"
          ? "Theo dõi lịch sắp tới và các lịch đã quá giờ nhưng chưa xử lý."
          : "Xem các lịch đã hoàn thành, đã hủy hoặc không đến."
      }
      path="/lich-hen"
    >
      {notice && (
        <p className="patient-record-notice" role="status">
          {notice}
        </p>
      )}
      <div
        className="patient-record-tabs"
        role="tablist"
        aria-label="Loại lịch hẹn"
      >
        <button
          type="button"
          role="tab"
          aria-selected={scope === "UPCOMING"}
          className={scope === "UPCOMING" ? "is-active" : ""}
          onClick={() => changeScope("UPCOMING")}
        >
          Lịch cần theo dõi
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={scope === "HISTORY"}
          className={scope === "HISTORY" ? "is-active" : ""}
          onClick={() => changeScope("HISTORY")}
        >
          Lịch sử lịch hẹn
        </button>
      </div>
      {error ? (
        <RecordState>{error}</RecordState>
      ) : appointments === null ? (
        <RecordState>Đang tải lịch hẹn...</RecordState>
      ) : appointments.length === 0 ? (
        <RecordState>
          <strong>
            {scope === "UPCOMING"
              ? "Bạn chưa có lịch hẹn cần theo dõi."
              : "Chưa có lịch sử lịch hẹn."}
          </strong>
          {scope === "UPCOMING" && (
            <Link className="button button-primary" to="/dat-lich">
              Đặt lịch khám
            </Link>
          )}
        </RecordState>
      ) : (
        <>
          <div className="patient-record-list">
            {appointments.map((appointment) => (
              <div
                className="appointment-record-stack"
                key={appointment.public_code}
              >
                <article className="patient-record-card appointment-record">
                  <time dateTime={appointment.starts_at}>
                    <strong>
                      {formatHcmDayOfMonth(appointment.starts_at)}
                    </strong>
                    <span>
                      {formatHcmShortMonth(appointment.starts_at)}
                    </span>
                  </time>
                  <div className="patient-record-content">
                    <div className="patient-record-title-row">
                      <h2>{appointment.service_name_snapshot}</h2>
                      <span
                        className={`record-status ${isOverdueUnprocessedAppointment(appointment) ? "status-overdue" : `status-${appointment.status.toLowerCase()}`} `}
                      >
                        {isOverdueUnprocessedAppointment(appointment)
                          ? "Quá hạn / chưa xử lý"
                          : appointmentStatus[appointment.status]}
                      </span>
                    </div>
                    <p className="record-branch">{appointment.branch_name}</p>
                    <dl className="record-meta">
                      <div>
                        <dt>Thời gian</dt>
                        <dd>{formatDateTime(appointment.starts_at)}</dd>
                      </div>
                      <div>
                        <dt>Bác sĩ</dt>
                        <dd>
                          {appointment.dentist_name || "Phòng khám sắp xếp"}
                        </dd>
                      </div>
                      <div>
                        <dt>Địa chỉ</dt>
                        <dd>{appointment.branch_address}</dd>
                      </div>
                      {appointment.patient_note && (
                        <div>
                          <dt>Ghi chú</dt>
                          <dd>{appointment.patient_note}</dd>
                        </div>
                      )}
                    </dl>
                    {(appointment.can_cancel || appointment.can_reschedule) && (
                      <div className="appointment-record-actions">
                        {appointment.can_cancel && (
                          <button
                            type="button"
                            disabled={
                              cancellingCode === appointment.public_code
                            }
                            onClick={() => {
                              setCancellingAppointment(appointment);
                              setCancelReason("");
                            }}
                          >
                            {cancellingCode === appointment.public_code
                              ? "Đang hủy..."
                              : "Hủy lịch"}
                          </button>
                        )}
                        {appointment.can_reschedule && (
                          <button
                            type="button"
                            onClick={() => void openReschedule(appointment)}
                          >
                            Đổi lịch
                          </button>
                        )}
                      </div>
                    )}
                    {!appointment.can_cancel &&
                      ["PENDING", "CONFIRMED"].includes(appointment.status) && (
                        <p className="appointment-action-note">
                          Đã qua thời hạn hủy trực tuyến. Vui lòng liên hệ chi
                          nhánh để được hỗ trợ.
                        </p>
                      )}
                    {isOverdueUnprocessedAppointment(appointment) && (
                      <p className="appointment-overdue-note">
                        Lịch hẹn đã qua giờ và đang chờ phòng khám xử lý.
                      </p>
                    )}
                  </div>
                </article>
                {rescheduling?.public_code === appointment.public_code && (
                  <section
                    className="reschedule-panel"
                    aria-label="Đổi lịch hẹn"
                  >
                    <header className="reschedule-panel-header">
                      <div>
                        <span>Đổi lịch hẹn</span>
                        <strong>{rescheduling.service_name_snapshot}</strong>
                      </div>
                      <button
                        className="reschedule-close"
                        type="button"
                        onClick={() => {
                          clearRescheduleSlots();
                          setRescheduling(null);
                          setRescheduleIdempotencyKey("");
                        }}
                      >
                        Đóng
                      </button>
                    </header>
                    <div className="reschedule-controls">
                      <label>
                        Chọn ngày
                        <input
                          type="date"
                          value={rescheduleDate}
                          min={dateInputValue()}
                          onChange={(event) => {
                            setRescheduleDate(event.target.value);
                            clearRescheduleSlots();
                          }}
                        />
                      </label>
                      <label>
                        Nha sĩ
                        <select
                          value={rescheduleDentistId || ""}
                          disabled={loadingRescheduleDentists}
                          onChange={(event) => {
                            setRescheduleDentistId(Number(event.target.value) || null);
                            clearRescheduleSlots();
                          }}
                        >
                          {rescheduleDentists.map((dentist) => (
                            <option key={dentist.id_dentist} value={dentist.id_dentist}>
                              {dentist.full_name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        disabled={
                          !rescheduleDate ||
                          !rescheduleDentistId ||
                          loadingRescheduleDentists ||
                          loadingSlots ||
                          submittingReschedule
                        }
                        onClick={findRescheduleSlots}
                      >
                        {loadingSlots ? "Đang tìm..." : "Xem giờ trống"}
                      </button>
                    </div>
                    {rescheduleError && (
                      <p className="patient-record-error">{rescheduleError}</p>
                    )}
                    {slotOptions &&
                      (slotOptions.length ? (
                        <div className="reschedule-availability">
                          <p>Chọn một khung giờ phù hợp</p>
                          <div className="reschedule-slots">
                            {slotOptions.map((slot) => (
                              <button
                                type="button"
                                key={slot.starts_at}
                                disabled={loadingSlots || submittingReschedule}
                                aria-label={`Đổi lịch sang ${formatDateTime(slot.starts_at)}`}
                                onClick={() => void rescheduleAppointment(slot)}
                              >
                                {formatSlotTime(slot.starts_at)}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="reschedule-empty">
                          Không còn giờ trống trong ngày này.
                        </p>
                      ))}
                  </section>
                )}
              </div>
            ))}
          </div>
          {cancellingAppointment && (
            <div className="appointment-modal-backdrop" role="presentation">
              <form
                className="appointment-modal"
                onSubmit={(event) => {
                  event.preventDefault();
                  void cancelAppointment();
                }}
              >
                <h2>Hủy lịch khám</h2>
                <p>
                  {cancellingAppointment.service_name_snapshot} ·{" "}
                  {formatDateTime(cancellingAppointment.starts_at)}
                </p>
                <label>
                  Lý do hủy
                  <textarea
                    value={cancelReason}
                    onChange={(event) => setCancelReason(event.target.value)}
                    maxLength={1000}
                    required
                    autoFocus
                    placeholder="Ví dụ: Có việc đột xuất, cần hủy lịch."
                  />
                </label>
                <div>
                  <button
                    type="button"
                    onClick={() => setCancellingAppointment(null)}
                  >
                    Quay lại
                  </button>
                  <button
                    type="submit"
                    disabled={
                      !cancelReason.trim() ||
                      cancellingCode === cancellingAppointment.public_code
                    }
                  >
                    {cancellingCode === cancellingAppointment.public_code
                      ? "Đang hủy..."
                      : "Xác nhận hủy lịch"}
                  </button>
                </div>
              </form>
            </div>
          )}
          {meta && meta.total_pages > 1 && (
            <nav
              className="patient-record-pagination"
              aria-label="Phân trang lịch hẹn"
            >
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Trước
              </button>
              <span>
                Trang {meta.page} / {meta.total_pages}
              </span>
              <button
                type="button"
                disabled={page === meta.total_pages}
                onClick={() => setPage((current) => current + 1)}
              >
                Sau
              </button>
            </nav>
          )}
        </>
      )}
    </RecordsLayout>
  );
}

export function PatientHistoryPage() {
  const { isAuthenticated } = useAuth();
  const [encounters, setEncounters] = useState<
    PatientClinicalEncounter[] | null
  >(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<ClinicalAttachment | null>(null);

  const loadEncounters = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<PatientClinicalEncountersResponse>(
        "/patients/me/clinical-encounters/",
        {},
        { auth: true },
      );
      setEncounters(response.data);
    } catch {
      setError("Không thể tải lịch sử khám. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadEncounters();
  }, [loadEncounters]);

  if (!isAuthenticated) {
    return <Navigate to="/dang-nhap?returnTo=%2Flich-su-kham" replace />;
  }

  return (
    <RecordsLayout
      title="Lịch sử khám"
      description="Xem lại các lần khám và thông tin chuyên môn đã hoàn tất."
      path="/lich-su-kham"
    >
      {error ? (
        <RecordState>
          {error}
          <button type="button" className="button button-secondary" onClick={() => void loadEncounters()}>
            Tải lại
          </button>
        </RecordState>
      ) : loading || encounters === null ? (
        <RecordState>Đang tải lịch sử khám...</RecordState>
      ) : encounters.length === 0 ? (
        <RecordState>
          <strong>Chưa có hồ sơ khám đã hoàn tất.</strong>
        </RecordState>
      ) : (
        <div className="patient-record-list">
          {encounters.map((encounter) => (
            <article
              className="patient-record-card history-record"
              key={encounter.id_clinical_encounter}
            >
              <div className="patient-record-title-row">
                <div>
                  <p className="record-date">
                    {formatDateTime(
                      encounter.completed_at || encounter.finalized_at,
                    )}
                  </p>
                  <h2>{encounter.service_name}</h2>
                </div>
                <span className="record-status status-completed">
                  Đã hoàn tất
                </span>
              </div>
              <p className="record-branch">
                {encounter.branch_name} · {encounter.dentist_name}
              </p>
              <p className="history-diagnosis-preview">
                <strong>Chẩn đoán:</strong>{" "}
                {encounter.diagnosis_summary || "Chưa cập nhật"}
              </p>
              <details className="history-details">
                <summary>Xem chi tiết bệnh án</summary>
                <div className="history-details-content">
              <dl className="record-meta history-meta">
                <div>
                  <dt>Lý do khám</dt>
                  <dd>{encounter.chief_complaint || "Không có ghi chú"}</dd>
                </div>
                <div>
                  <dt>Chẩn đoán</dt>
                  <dd>{encounter.diagnosis_summary || "Chưa cập nhật"}</dd>
                </div>
                <div>
                  <dt>Dịch vụ thực hiện</dt>
                  <dd>
                    {encounter.performed_services.length > 0
                      ? encounter.performed_services
                          .map(
                            (service) =>
                              `${service.service_name_snapshot} × ${service.quantity}`,
                          )
                          .join(", ")
                      : "Chưa ghi nhận dịch vụ thực hiện."}
                  </dd>
                </div>
              </dl>
              {encounter.aftercare_instructions && (
                <section
                  className="record-aftercare"
                  aria-label="Dặn dò sau khám"
                >
                  <strong>Dặn dò sau khám</strong>
                  <p>{encounter.aftercare_instructions}</p>
                </section>
              )}
              {encounter.treatment_plans.filter((plan) => plan.status !== "DRAFT").length > 0 && (
                <section className="patient-treatment-plans" aria-label="Kế hoạch điều trị">
                  <h3>Kế hoạch điều trị</h3>
                  {encounter.treatment_plans
                    .filter((plan) => plan.status !== "DRAFT")
                    .map((plan) => (
                      <article key={plan.id_treatment_plan}>
                        <header>
                          <div>
                            <strong>{plan.title}</strong>
                            <span>{plan.status === "ACTIVE" ? "Đang điều trị" : plan.status === "COMPLETED" ? "Hoàn thành" : "Đã hủy"}</span>
                          </div>
                          <strong>{Number(plan.total_estimate).toLocaleString("vi-VN")} ₫</strong>
                        </header>
                        {plan.description && <p>{plan.description}</p>}
                        <ol>
                          {plan.items.map((item) => (
                            <li key={item.id_treatment_plan_item}>
                              <span>{item.sequence}. {item.service_name}</span>
                              <span>{Number(item.planned_price).toLocaleString("vi-VN")} ₫ · {item.status === "PLANNED" ? "Dự kiến" : item.status === "IN_PROGRESS" ? "Đang thực hiện" : item.status === "COMPLETED" ? "Hoàn thành" : "Đã hủy"}</span>
                            </li>
                          ))}
                        </ol>
                      </article>
                    ))}
                </section>
              )}
              {encounter.amendments.length > 0 && (
                <section className="patient-clinical-amendments" aria-label="Bổ sung bệnh án">
                  <h3>Bổ sung bệnh án</h3>
                  <ol>
                    {encounter.amendments.map((amendment) => (
                      <li key={amendment.id_clinical_amendment}>
                        <header>
                          <strong>{amendment.author_name}</strong>
                          <time dateTime={amendment.created_at}>{formatDateTime(amendment.created_at)}</time>
                        </header>
                        <p>{amendment.content}</p>
                        <small>Lý do: {amendment.reason}</small>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {encounter.attachments.length > 0 && (
                <div className="record-attachments">
                  <strong>Hình ảnh và tệp bệnh án</strong>
                  <div className="record-thumbnail-grid">
                    {encounter.attachments
                      .filter((attachment) =>
                        attachment.content_type.startsWith("image/"),
                      )
                      .map((attachment) => (
                        <article key={attachment.id_clinical_attachment}>
                          <button
                            className="record-thumbnail"
                            type="button"
                            aria-label={`Xem ${attachment.description || "ảnh bệnh án"}`}
                            onClick={() => setPreview(attachment)}
                          >
                            <AuthenticatedThumbnail attachment={attachment} />
                          </button>
                          <div>
                            <span>
                              {attachment.kind === "XRAY"
                                ? "X-quang"
                                : "Ảnh lâm sàng"}
                            </span>
                            <p>{attachment.description || "Không có mô tả"}</p>
                          </div>
                        </article>
                      ))}
                  </div>
                  {encounter.attachments
                    .filter(
                      (attachment) =>
                        !attachment.content_type.startsWith("image/"),
                    )
                    .map((attachment) => (
                      <button
                        type="button"
                        key={attachment.id_clinical_attachment}
                        onClick={() =>
                          downloadAuthenticatedFile(
                            attachment.download_url,
                            `${attachment.kind}-${attachment.id_clinical_attachment}`,
                          )
                        }
                      >
                        {attachment.description || attachment.kind} · Tải xuống
                      </button>
                    ))}
                </div>
              )}
                </div>
              </details>
            </article>
          ))}
        </div>
      )}
      {preview && (
        <ClinicalImageLightbox
          attachment={preview}
          onClose={() => setPreview(null)}
        />
      )}
    </RecordsLayout>
  );
}

export function PatientInvoicesPage() {
  const { isAuthenticated } = useAuth();
  const [searchParams] = useSearchParams();
  const [invoices, setInvoices] = useState<PatientInvoice[]>([]);
  const [meta, setMeta] = useState<PatientInvoicesResponse["meta"] | null>(
    null,
  );
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyInvoiceId, setBusyInvoiceId] = useState<number | null>(null);
  const [invoiceDetail, setInvoiceDetail] = useState<PatientInvoice | null>(null);
  const [invoiceDetailLoading, setInvoiceDetailLoading] = useState(false);
  const invoiceDetailRequestRef = useRef<AbortController | null>(null);

  const loadInvoices = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<PatientInvoicesResponse>(
        `/patients/me/invoices/?page=${page}&page_size=${PATIENT_INVOICE_PAGE_SIZE}`,
        {},
        { auth: true },
      );
      setInvoices(response.data);
      setMeta(response.meta);
    } catch {
      setInvoices([]);
      setMeta(null);
      setError("Không thể tải hóa đơn.");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, page]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  useEffect(
    () => () => {
      invoiceDetailRequestRef.current?.abort();
      invoiceDetailRequestRef.current = null;
    },
    [],
  );

  async function payInvoice(invoiceId: number) {
    setError("");
    setBusyInvoiceId(invoiceId);
    try {
      const response = await createPayosPayment(invoiceId);
      window.location.assign(response.data.checkout_url);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Không thể tạo liên kết thanh toán.",
      );
      setBusyInvoiceId(null);
    }
  }

  function closeInvoiceDetail() {
    invoiceDetailRequestRef.current?.abort();
    invoiceDetailRequestRef.current = null;
    setInvoiceDetail(null);
    setInvoiceDetailLoading(false);
  }

  async function viewInvoice(invoiceId: number) {
    invoiceDetailRequestRef.current?.abort();
    const controller = new AbortController();
    invoiceDetailRequestRef.current = controller;
    setInvoiceDetail(null);
    setInvoiceDetailLoading(true);
    setError("");
    try {
      const response = await getPatientInvoice(invoiceId, controller.signal);
      if (invoiceDetailRequestRef.current !== controller) return;
      setInvoiceDetail(response.data);
    } catch (requestError) {
      if (controller.signal.aborted || invoiceDetailRequestRef.current !== controller) return;
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Không thể tải chi tiết hóa đơn.",
      );
    } finally {
      if (invoiceDetailRequestRef.current === controller) {
        invoiceDetailRequestRef.current = null;
        setInvoiceDetailLoading(false);
      }
    }
  }
  if (!isAuthenticated)
    return <Navigate to="/dang-nhap?returnTo=%2Fhoa-don" replace />;
  return (
    <RecordsLayout
      title="Hóa đơn"
      description="Theo dõi các hóa đơn đã phát hành."
      path="/hoa-don"
    >
      {searchParams.get("huy") === "1" && (
        <p className="patient-record-notice">
          Bạn đã hủy thanh toán. Hóa đơn vẫn đang chờ thanh toán.
        </p>
      )}
      {error && (
        <p className="patient-record-error" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <RecordState>Đang tải hóa đơn...</RecordState>
      ) : !error && invoices.length === 0 ? (
        <RecordState>
          <strong>Chưa có hóa đơn.</strong>
        </RecordState>
      ) : (
        !error && (
          <div className="patient-record-list">
            {invoices.map((invoice) => (
              <article
                className="patient-record-card invoice-record"
                key={invoice.id_invoice}
              >
                <div>
                  <h2>{invoice.invoice_number}</h2>
                  <p>
                    {invoice.branch_name} · {formatDateTime(invoice.issued_at)}
                  </p>
                </div>
                <strong>
                  {new Intl.NumberFormat("vi-VN").format(Number(invoice.total))}{" "}
                  {invoice.currency}
                </strong>
                <span
                  className={`record-status status-${invoice.status.toLowerCase()}`}
                >
                  {invoice.status === "PAID"
                    ? "Đã thanh toán"
                    : "Chờ thanh toán"}
                </span>
                <PatientInvoiceActions
                  status={invoice.status}
                  busy={busyInvoiceId === invoice.id_invoice}
                  onPay={() => void payInvoice(invoice.id_invoice)}
                />
                <button
                  type="button"
                  className="invoice-detail-button"
                  onClick={() => void viewInvoice(invoice.id_invoice)}
                >
                  Xem chi tiết hóa đơn
                </button>
              </article>
            ))}
          </div>
        )
      )}
      {!loading && !error && meta && meta.total_pages > 1 && (
        <nav
          className="patient-record-pagination"
          aria-label="Phân trang hóa đơn"
        >
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage((current) => current - 1)}
          >
            Trước
          </button>
          <span>
            Trang {meta.page} / {meta.total_pages}
          </span>
          <button
            type="button"
            disabled={page >= meta.total_pages}
            onClick={() => setPage((current) => current + 1)}
          >
            Sau
          </button>
        </nav>
      )}
      {(invoiceDetail || invoiceDetailLoading) && (
        <div className="appointment-modal-backdrop" role="presentation">
          <section
            className="appointment-modal invoice-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết hóa đơn"
          >
            <button
              type="button"
              className="modal-close"
              onClick={closeInvoiceDetail}
              aria-label="Đóng chi tiết hóa đơn"
            >
              ×
            </button>
            {invoiceDetailLoading ? (
              <RecordState>Đang tải chi tiết hóa đơn...</RecordState>
            ) : invoiceDetail && (
              <>
                <h2>{invoiceDetail.invoice_number}</h2>
                <p>{invoiceDetail.branch_name} · {formatDateTime(invoiceDetail.issued_at)}</p>
                <h3>Dịch vụ thanh toán</h3>
                <div className="invoice-detail-lines">
                  {invoiceDetail.lines.map((line) => (
                    <div key={`${line.description}-${line.unit_price}`}>
                      <span>{line.description} × {line.quantity}</span>
                      <strong>{new Intl.NumberFormat("vi-VN").format(Number(line.line_total))} {invoiceDetail.currency}</strong>
                    </div>
                  ))}
                </div>
                <dl className="invoice-detail-totals">
                  <div><dt>Tạm tính</dt><dd>{new Intl.NumberFormat("vi-VN").format(Number(invoiceDetail.subtotal))} {invoiceDetail.currency}</dd></div>
                  <div><dt>Giảm giá</dt><dd>{new Intl.NumberFormat("vi-VN").format(Number(invoiceDetail.discount))} {invoiceDetail.currency}</dd></div>
                  <div><dt>Tổng thanh toán</dt><dd>{new Intl.NumberFormat("vi-VN").format(Number(invoiceDetail.total))} {invoiceDetail.currency}</dd></div>
                </dl>
                {invoiceDetail.payments.length > 0 && <><h3>Thanh toán</h3><div className="invoice-detail-lines">{invoiceDetail.payments.filter((payment) => payment.status === "POSTED").map((payment) => <div key={`${payment.method}-${payment.posted_at}`}><span>{payment.method === "CASH" ? "Tiền mặt" : payment.method === "CARD" ? "Thẻ" : "Chuyển khoản"} · {formatDateTime(payment.posted_at)}</span><strong>{new Intl.NumberFormat("vi-VN").format(Number(payment.amount))} {invoiceDetail.currency}</strong></div>)}</div></>}
              </>
            )}
          </section>
        </div>
      )}
    </RecordsLayout>
  );
}

export function NotificationsPage() {
  const { isAuthenticated } = useAuth();
  const [readError, setReadError] = useState("");
  const [markingId, setMarkingId] = useState<number | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<NotificationsResponse["meta"] | null>(null);
  const [notifications, setNotifications] = useState<Notification[] | null>(
    null,
  );
  const [error, setError] = useState("");
  const load = useCallback(
    () =>
      apiRequest<NotificationsResponse>(`/notifications/?page=${page}`, {}, { auth: true })
        .then((response) => {
          setNotifications(response.data);
          setMeta(response.meta);
          setError("");
        })
        .catch(() => setError("Không thể tải thông báo.")),
    [page],
  );
  useEffect(() => {
    if (isAuthenticated) void load();
  }, [isAuthenticated, load]);
  async function markRead(item: Notification) {
    if (item.read_at || markingId === item.id_notification || markingAll) return;
    setMarkingId(item.id_notification);
    setReadError("");
    try {
      await apiRequest(
        `/notifications/${item.id_notification}/read/`,
        { method: "POST" },
        { auth: true },
      );
      setNotifications((current) => current?.map((notification) =>
        notification.id_notification === item.id_notification
          ? { ...notification, read_at: new Date().toISOString() }
          : notification,
      ) ?? null);
    } catch (requestError) {
      setReadError(
        requestError instanceof Error
          ? requestError.message
          : "Không thể cập nhật thông báo. Vui lòng thử lại.",
      );
    } finally {
      setMarkingId(null);
    }
  }
  async function markAllRead() {
    if (!meta?.unread_count || markingAll || markingId !== null) return;
    setMarkingAll(true);
    setReadError("");
    try {
      await apiRequest(
        "/notifications/read-all/",
        { method: "POST" },
        { auth: true },
      );
      const readAt = new Date().toISOString();
      setNotifications((current) => current?.map((item) =>
        item.read_at ? item : { ...item, read_at: readAt },
      ) ?? null);
      setMeta((current) => current ? { ...current, unread_count: 0 } : current);
    } catch (requestError) {
      setReadError(
        requestError instanceof Error
          ? requestError.message
          : "Không thể cập nhật thông báo. Vui lòng thử lại.",
      );
    } finally {
      setMarkingAll(false);
    }
  }
  if (!isAuthenticated)
    return <Navigate to="/dang-nhap?returnTo=%2Fthong-bao" replace />;
  return (
    <RecordsLayout
      title="Thông báo"
      description="Cập nhật mới nhất về lịch hẹn và hóa đơn."
      path="/thong-bao"
    >
      {notifications && meta && meta.unread_count > 0 && (
        <div className="notification-toolbar">
          <span>{meta.unread_count} thông báo chưa đọc</span>
          <button
            type="button"
            disabled={markingAll || markingId !== null}
            onClick={() => void markAllRead()}
          >
            {markingAll ? "Đang cập nhật..." : "Đánh dấu tất cả đã đọc"}
          </button>
        </div>
      )}
      {error ? (
        <RecordState>{error}</RecordState>
      ) : notifications === null ? (
        <RecordState>Đang tải thông báo...</RecordState>
      ) : notifications.length === 0 ? (
        <RecordState>
          <strong>Bạn chưa có thông báo.</strong>
        </RecordState>
      ) : (
        <div className="patient-record-list">
          {notifications.map((item) => (
            <article
              className={`patient-record-card notification-record ${item.read_at ? "" : "is-unread"}`}
              key={item.id_notification}
            >
              <strong>{item.title}</strong>
              <span>{item.body}</span>
              <small>
                {formatDateTime(item.created_at)}
                {item.read_at ? "" : " · Chưa đọc"}
              </small>
              <div className="notification-record-actions">
                {item.resource_type === "Appointment" && (() => {
                  const appointmentCode = item.payload.public_code;
                  const status = item.payload.status;
                  const history = ["COMPLETED", "CANCELLED", "NO_SHOW"].includes(String(status));
                  const scope = history ? "HISTORY" : "UPCOMING";
                  const appointmentUrl = typeof appointmentCode === "string"
                    ? `/lich-hen?scope=${scope}&appointment=${encodeURIComponent(appointmentCode)}`
                    : `/lich-hen?scope=${scope}`;
                  return <Link to={appointmentUrl}>Xem lịch hẹn</Link>;
                })()}
                {item.resource_type === "Invoice" && (
                  <Link to="/hoa-don">Xem hóa đơn</Link>
                )}
                <button
                  type="button"
                  disabled={Boolean(item.read_at) || markingId === item.id_notification || markingAll}
                  onClick={() => void markRead(item)}
                >
                  {markingId === item.id_notification
                    ? "Đang cập nhật..."
                    : item.read_at ? "Đã đọc" : "Đánh dấu đã đọc"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {readError && <p className="patient-record-error" role="alert">{readError}</p>}
      {meta && meta.total_pages > 1 && (
        <nav className="patient-record-pagination" aria-label="Phân trang thông báo">
          <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Trước</button>
          <span>Trang {meta.page} / {meta.total_pages} ({meta.count} thông báo)</span>
          <button type="button" disabled={page >= meta.total_pages} onClick={() => setPage((current) => current + 1)}>Sau</button>
        </nav>
      )}
    </RecordsLayout>
  );
}
