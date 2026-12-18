import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchCase, fetchCatalog } from "../api/client";
import type { CaseDetail, ViolationCatalog } from "../api/types";
import { CaseActionPanel } from "../components/CaseActions";
import { AerialSection, FilesSection } from "../components/CaseEvidence";
import { InfoGrid, Notice, PhotoGrid, Section } from "../components/CaseUi";
import { Icon } from "../components/Icon";
import { SatImage } from "../components/SatImage";
import { DueDate, StatusChip } from "../components/StatusChip";
import {
  AI_RULE_LABEL,
  ROLE_LABEL,
  SOURCE_LABEL,
  errMsg,
  findViolation,
  formatDate,
  formatDateTime,
  formatVnd,
} from "../lib/caseUtils";

const PERMIT_STATUS: Record<string, string> = {
  waiting: "Đang chờ cấp phép",
  granted: "Đã có giấy phép",
  expired: "Hết hạn / không được cấp phép",
};

const REINSPECTION_KIND: Record<string, string> = {
  permit_check: "Kiểm tra sau cấp phép",
  post_remediation: "Hậu kiểm sau khắc phục",
};

function byLine(name?: string | null, role?: string | null, at?: string | null) {
  if (!name && !at) return null;
  return (
    <p className="mt-3 text-xs text-text-muted">
      {name}
      {role ? ` (${ROLE_LABEL[role] || role})` : ""}
      {at ? ` · ${formatDateTime(at)}` : ""}
    </p>
  );
}

function PhaseStepper({ c, catalog }: { c: CaseDetail; catalog: ViolationCatalog }) {
  const final = catalog.statuses[c.status]?.final;
  return (
    <section aria-label="Giai đoạn xử lý" className="border border-border-subtle bg-surface-white p-5">
      <ol className="grid grid-cols-2 gap-x-2.5 gap-y-4 md:grid-cols-4">
        {Object.entries(catalog.phases).map(([k, label]) => {
          const n = Number(k);
          const done = n < c.phase || (!!final && n === c.phase);
          const current = !done && n === c.phase;
          return (
            <li key={k} aria-current={current ? "step" : undefined}>
              <span
                className={`block h-[5px] rounded-full ${
                  done ? "bg-stage-2" : current ? "bg-primary" : "bg-border-subtle"
                }`}
              />
              <span
                className={`mt-2 flex items-center gap-1.5 text-xs ${
                  current ? "font-semibold" : "text-text-muted"
                }`}
              >
                {done && <Icon name="check" size={14} stroke={2.4} className="text-primary" />}
                {label}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 border-t border-border-subtle pt-3 text-sm">
        <span className="font-semibold">Bước {c.step}/16:</span> {catalog.steps[String(c.step)] || ""}
      </p>
    </section>
  );
}

export function CaseDetailPage() {
  const { id = "" } = useParams();
  const [c, setCase] = useState<CaseDetail | null>(null);
  const [catalog, setCatalog] = useState<ViolationCatalog | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    fetchCase(id)
      .then(setCase)
      .catch((e) => setError(errMsg(e, "Lỗi tải hồ sơ")));
  }, [id]);

  useEffect(() => {
    load();
    fetchCatalog()
      .then(setCatalog)
      .catch((e) => setError(errMsg(e, "Lỗi tải danh mục")));
  }, [load]);

  if (error && !c) {
    return (
      <div className="p-6">
        <Link to="/admin/cases" className="text-sm text-primary">
          ← Hồ sơ vụ việc
        </Link>
        <p className="mt-4 text-sm text-accent-alert">{error}</p>
      </div>
    );
  }
  if (!c || !catalog) {
    return <p className="p-6 text-text-muted">Đang tải hồ sơ…</p>;
  }

  const vName = (code?: string | null) => findViolation(catalog, code)?.name || code || "—";
  const ins = c.inspection;
  const dec = c.decision;
  const pt = c.permit_track;
  const rem = c.remediation;
  const re = c.reinspection;
  const timeline = c.timeline || [];

  return (
    <div className="page">
      <Link to="/admin/cases" className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-primary hover:underline">
        <Icon name="left" size={16} />
        Hồ sơ vụ việc
      </Link>
      <header className="mt-3">
        <h1 className="page-title">{c.title}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-2 text-sm text-text-muted">
          <span>{c.code}</span>
          <StatusChip c={c} />
          {c.deadline && (
            <span>
              Hạn: <DueDate c={c} />
            </span>
          )}
          {c.simulated && (
            <span className="rounded-full bg-warning-soft px-2 text-xs font-medium text-accent-warning">Giả lập</span>
          )}
        </p>
        <p className="mt-1 text-sm text-text-muted">
          Nguồn: {SOURCE_LABEL[c.source] || c.source}
          {c.ward_name ? ` · ${c.ward_name}` : ""} · Tạo lúc {formatDateTime(c.created_at)}
        </p>
      </header>

      <div className="mt-5">
        <PhaseStepper c={c} catalog={catalog} />
      </div>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <div className="space-y-5">
          <Section title="Thông tin tiếp nhận">
            <InfoGrid
              rows={[
                ["Người phản ánh", c.reporter_name],
                ["Quy tắc AI", c.ai_rule ? AI_RULE_LABEL[c.ai_rule] || c.ai_rule : null],
                ["Gợi ý hành vi", c.suggested_code ? vName(c.suggested_code) : null],
                ["Mô tả", c.description],
                ["Địa chỉ", c.address],
                [
                  "Tờ / Thửa",
                  c.so_to || c.so_thua ? `${c.so_to || "—"} / ${c.so_thua || "—"}` : null,
                ],
                ["Loại đất", c.loai_dat],
                ["Diện tích", c.area_m2 != null ? `${c.area_m2} m²` : null],
                [
                  "Toạ độ",
                  c.latitude != null && c.longitude != null
                    ? (
                        <span>
                          {c.latitude.toFixed(5)}, {c.longitude.toFixed(5)}
                          {c.gps_accuracy != null ? ` (GPS ±${Math.round(c.gps_accuracy)} m)` : ""}{" "}
                          <Link to={`/admin/map?case=${c.id}`} className="text-primary underline">
                            Xem trên bản đồ
                          </Link>
                        </span>
                      )
                    : null,
                ],
              ]}
            />
            {c.latitude != null && c.longitude != null && (
              <SatImage lat={c.latitude} lon={c.longitude} className="mt-4 h-52" />
            )}
            <PhotoGrid photos={c.photos} label="Ảnh người dân gửi" />
          </Section>

          <AerialSection c={c} onUpdated={setCase} />

          {c.precheck && (
            <Section title="Tiền kiểm">
              <InfoGrid
                rows={[
                  [
                    "Kết quả",
                    c.precheck.result === "violation" ? (
                      <span className="font-semibold text-accent-alert">Có dấu hiệu vi phạm</span>
                    ) : (
                      <span className="font-semibold text-accent-success">Không vi phạm</span>
                    ),
                  ],
                  ["Hành vi", c.precheck.violation_code ? vName(c.precheck.violation_code) : null],
                  ["Ghi chú", c.precheck.notes],
                ]}
              />
              {byLine(c.precheck.by_name, c.precheck.by_role, c.precheck.at)}
            </Section>
          )}

          {c.assignment?.officer_name && (
            <Section title="Phiếu giao việc">
              <InfoGrid
                rows={[
                  ["Cán bộ khu vực", c.assignment.officer_name],
                  ["Hạn kiểm tra", formatDate(c.assignment.due_date)],
                  ["Chỉ đạo", c.assignment.instructions],
                ]}
              />
              {byLine(c.assignment.by_name, c.assignment.by_role, c.assignment.at)}
            </Section>
          )}

          {(c.commitments || []).length > 0 && (
            <Section title={`Cam kết tự tháo dỡ (${c.commitments!.length}/${c.commitment_max ?? "—"} lần)`}>
              <div className="space-y-4">
                {c.commitments!.map((k) => (
                  <div key={k.no} className="border-t border-border-subtle pt-4 first:border-0 first:pt-0">
                    <p className="font-semibold">Lần {k.no}</p>
                    <InfoGrid
                      rows={[
                        ["Nội dung", k.content],
                        ["Hẹn tháo dỡ", formatDate(k.due_date)],
                        [
                          "Kiểm tra lại",
                          k.result === "done" ? (
                            <span className="font-semibold text-accent-success">Đã tháo dỡ</span>
                          ) : k.result === "not_done" ? (
                            <span className="font-semibold text-accent-alert">Chưa tháo dỡ</span>
                          ) : (
                            "Chưa kiểm tra"
                          ),
                        ],
                        ["Ghi chú", k.check_note],
                      ]}
                    />
                    <PhotoGrid photos={k.photos} label="Biên bản cam kết" />
                    <PhotoGrid photos={k.check_photos} label="Ảnh kiểm tra lại" />
                    {byLine(k.by_name, k.by_role, k.at)}
                  </div>
                ))}
              </div>
            </Section>
          )}

          {ins && !ins.record_no && ins.submitted_at && (
            <Section title="Kiểm tra thực địa">
              <InfoGrid rows={[["Kết quả", ins.description]]} />
              <PhotoGrid photos={ins.photos} label="Ảnh hiện trạng" />
              {byLine(ins.by_name, null, ins.submitted_at)}
            </Section>
          )}

          {ins?.record_no && (
            <Section title="Biên bản vi phạm hành chính">
              <InfoGrid
                rows={[
                  ["Số biên bản", ins.record_no],
                  ["Nội dung", ins.description],
                  ["Diện tích vi phạm", ins.area_m2 != null ? `${ins.area_m2} m²` : null],
                  ["Hành vi", c.violation_code ? vName(c.violation_code) : null],
                  ["Loại công trình", c.work_type ? `${c.work_type}) ${catalog.work_types[c.work_type]}` : null],
                  [
                    "Tình trạng",
                    c.construction_state ? catalog.construction_states[c.construction_state] : null,
                  ],
                  [
                    "Yêu cầu dừng thi công",
                    ins.stop_order ? (
                      <span className="font-semibold text-accent-alert">Đã yêu cầu chấm dứt hành vi vi phạm</span>
                    ) : null,
                  ],
                  ["Gửi lúc", ins.submitted_at ? formatDateTime(ins.submitted_at) : null],
                ]}
              />
              {c.violator && (
                <div className="mt-4 border-t border-border-subtle pt-3">
                  <p className="mb-2 text-xs font-semibold text-text-muted">Người vi phạm</p>
                  <InfoGrid
                    rows={[
                      ["Họ tên / Tên", c.violator.name],
                      [
                        "Đối tượng",
                        c.violator.subject_type ? catalog.subject_types[c.violator.subject_type] : null,
                      ],
                      ["Điện thoại", c.violator.phone],
                      ["Địa chỉ", c.violator.address],
                    ]}
                  />
                </div>
              )}
              <PhotoGrid photos={ins.record_photos} label="Ảnh biên bản" />
              <PhotoGrid photos={ins.photos} label="Ảnh bằng chứng" />
              {byLine(ins.by_name, ins.by_role, ins.at)}
            </Section>
          )}

          {c.repeat && (
            <Section title="Tiếp tục thi công sau biên bản">
              <Notice tone="warning">
                {c.repeat.clause === "k12"
                  ? "Tiếp tục vi phạm sau khi đã có quyết định xử phạt (khoản 12 Điều 25)."
                  : "Tiếp tục vi phạm sau khi đã lập biên bản, trước khi ra quyết định (khoản 11 Điều 25)."}
              </Notice>
              {c.repeat.note && <p className="mt-2 whitespace-pre-wrap">{c.repeat.note}</p>}
            </Section>
          )}

          {(c.previous_decisions || []).length > 0 && (
            <Section title="Quyết định trước đó">
              {c.previous_decisions!.map((d) => (
                <InfoGrid
                  key={d.decision_no}
                  rows={[
                    ["Số quyết định", d.decision_no],
                    ["Ngày ban hành", formatDate(d.issued_date)],
                    ["Hành vi", vName(d.violation_code)],
                    ["Mức phạt", formatVnd(d.fine_amount)],
                  ]}
                />
              ))}
            </Section>
          )}

          {dec?.decision_no && (
            <Section title="Quyết định xử phạt">
              <InfoGrid
                rows={[
                  ["Số quyết định", dec.decision_no],
                  ["Ngày ban hành", formatDate(dec.issued_date)],
                  ["Hành vi", vName(dec.violation_code)],
                  ["Căn cứ", dec.legal_basis],
                  [
                    "Đối tượng / loại CT",
                    `${dec.subject_type ? catalog.subject_types[dec.subject_type] : "—"} · loại ${dec.work_type || "—"}`,
                  ],
                  [
                    "Mức phạt",
                    <span>
                      <strong>{formatVnd(dec.fine_amount)}</strong>
                      {dec.fine_min != null && dec.fine_max != null && (
                        <span className="text-text-muted">
                          {" "}
                          (khung {formatVnd(dec.fine_min).replace(" đồng", "")} – {formatVnd(dec.fine_max)})
                        </span>
                      )}
                    </span>,
                  ],
                  ["Biện pháp khắc phục", dec.remedy],
                  ["Hạn khắc phục", dec.remedy_deadline ? formatDate(dec.remedy_deadline) : null],
                  ["Hình thức bổ sung", dec.extra_penalties],
                ]}
              />
              {dec.exceeds_commune_authority && (
                <div className="mt-3">
                  <Notice tone="alert">Mức phạt vượt thẩm quyền Chủ tịch UBND cấp xã.</Notice>
                </div>
              )}
              <PhotoGrid photos={dec.photos} label="Ảnh quyết định" />
              {byLine(dec.by_name, dec.by_role, dec.at)}
            </Section>
          )}

          {pt?.deadline && (
            <Section title="Theo dõi cấp phép (Điều 85)">
              <InfoGrid
                rows={[
                  ["Trạng thái", pt.status ? PERMIT_STATUS[pt.status] || pt.status : null],
                  [
                    "Hạn xin cấp phép",
                    <span>
                      <strong>{formatDate(pt.deadline)}</strong>
                      {pt.days ? <span className="text-text-muted"> ({pt.days} ngày)</span> : null}
                    </span>,
                  ],
                  ["Số giấy phép", pt.permit_no],
                  ["Nộp lúc", pt.submitted_at ? formatDateTime(pt.submitted_at) : null],
                ]}
              />
            </Section>
          )}

          {rem && (
            <Section title="Khắc phục">
              <InfoGrid
                rows={[
                  [
                    "Người vi phạm báo",
                    rem.fine_paid ? (
                      <span>Đã nộp phạt</span>
                    ) : (
                      <span className="text-accent-alert">Chưa nộp phạt</span>
                    ),
                  ],
                  ["Ghi chú", rem.notes],
                ]}
              />
              <PhotoGrid photos={rem.receipt_photo ? [rem.receipt_photo] : []} label="Biên lai" />
              <PhotoGrid photos={rem.photos} label="Ảnh sau khắc phục" />
              {byLine(rem.by_name, rem.by_role, rem.at)}
            </Section>
          )}

          {re && (
            <Section title="Hậu kiểm">
              <InfoGrid
                rows={[
                  ["Loại", re.kind ? REINSPECTION_KIND[re.kind] || re.kind : null],
                  ["Hạn", formatDate(re.due_date)],
                  [
                    "Kết quả",
                    re.result === "pass" ? (
                      <span className="font-semibold text-accent-success">Đạt</span>
                    ) : re.result === "fail" ? (
                      <span className="font-semibold text-accent-alert">Không đạt</span>
                    ) : (
                      "Đang chờ"
                    ),
                  ],
                  ["Ghi chú", re.notes],
                  ["Cán bộ", re.by_name],
                  ["Hoàn thành", re.done_at ? formatDateTime(re.done_at) : null],
                ]}
              />
              <PhotoGrid photos={re.photos} label="Ảnh hậu kiểm" />
            </Section>
          )}

          {(c.fine_payments || []).length > 0 && (
            <Section title="Đã thu tiền phạt">
              {c.fine_payments!.map((p) => (
                <div key={p.decision_no} className="mb-3 last:mb-0">
                  <InfoGrid
                    rows={[
                      ["Quyết định", p.decision_no],
                      ["Số tiền", formatVnd(p.amount)],
                      ["Ghi chú", p.note],
                    ]}
                  />
                  <PhotoGrid photos={[p.receipt_photo]} label="Biên lai" />
                  {byLine(p.by_name, p.by_role, p.at)}
                </div>
              ))}
            </Section>
          )}

          {(c.reminders || []).length > 0 && (
            <Section title={`Đã nhắc chủ nhà (${c.reminders!.length} lần)`}>
              <ol className="space-y-2">
                {c.reminders!.map((r, i) => (
                  <li key={i}>
                    Lần {i + 1}: {catalog.remind_methods[r.method] || r.method}
                    {r.note ? ` — ${r.note}` : ""}
                    <span className="block text-xs text-text-muted">
                      {r.by_name} · {formatDateTime(r.at)}
                    </span>
                  </li>
                ))}
              </ol>
            </Section>
          )}

          {c.enforcement && (
            <Section title="Cưỡng chế">
              <InfoGrid
                rows={[
                  ["Lý do đề xuất", c.enforcement.reason],
                  ["Đề xuất lúc", formatDateTime(c.enforcement.proposed_at)],
                  ["Số quyết định", c.enforcement.decision_no],
                  ["Kết quả", c.enforcement.result],
                  ["Thi hành lúc", c.enforcement.done_at ? formatDateTime(c.enforcement.done_at) : null],
                ]}
              />
              <PhotoGrid photos={c.enforcement.photos} label="Ảnh, biên bản thi hành" />
            </Section>
          )}

          <FilesSection c={c} catalog={catalog} onUpdated={setCase} />

          {c.closed && (
            <Section title="Đóng hồ sơ">
              <InfoGrid rows={[["Lý do", c.closed.reason]]} />
              {byLine(c.closed.by_name, c.closed.by_role, c.closed.at)}
            </Section>
          )}
        </div>

        <div className="space-y-5">
          <CaseActionPanel c={c} catalog={catalog} onUpdated={(updated) => {
              setCase(updated);
              load();
            }} />

          <Section title="Dòng thời gian">
            {timeline.length === 0 ? (
              <p className="text-text-muted">Chưa có sự kiện.</p>
            ) : (
              <ol>
                {timeline.map((t, i) => (
                  <li key={i} className="flex gap-3 pb-4 last:pb-0">
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                        i === timeline.length - 1 ? "bg-primary" : "bg-stage-3"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="font-medium">{t.label}</p>
                      <p className="text-xs text-text-muted">
                        {[
                          `Bước ${t.step}`,
                          formatDateTime(t.at),
                          t.by_name,
                          t.by_role ? ROLE_LABEL[t.by_role] || t.by_role : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {t.note && <p className="mt-1 whitespace-pre-wrap break-words">{t.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
