import { useState, type FormEvent } from "react";
import { formatDate, formatVnd } from "../lib/caseUtils";
import { useOfficers, type FormProps } from "./CaseActions";
import { Notice, PhotoGrid, inputCls, primaryBtn } from "./CaseUi";
import { Label, PhotoPicker } from "./FormParts";

/** Nhắc chủ nhà: mỗi lần bấm tăng số lần nhắc, là căn cứ đề xuất cưỡng chế. */
export function RemindForm({ c, catalog, submit, busy }: FormProps) {
  const [method, setMethod] = useState("goi_dien");
  const [note, setNote] = useState("");
  const max = c.remind_max ?? catalog.deadlines.remind_max;
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit("remind_owner", { method, ...(note.trim() ? { note: note.trim() } : {}) });
  };
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <p className="text-xs text-text-muted">
        Đã nhắc {c.reminder_count ?? 0} lần{c.deadline ? `, hạn ${formatDate(c.deadline)}` : ""}.
        {c.status === "cho_khac_phuc"
          ? ` Quá hạn và đã nhắc từ ${max} lần trong bước này thì hồ sơ tự chuyển sang đề xuất cưỡng chế.`
          : ""}
      </p>
      <label className="block">
        <Label>Hình thức nhắc</Label>
        <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
          {Object.entries(catalog.remind_methods).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <Label>Ghi chú</Label>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={inputCls} />
      </label>
      <button type="submit" disabled={busy} className={primaryBtn}>
        {busy ? "Đang lưu…" : "Ghi nhận đã nhắc"}
      </button>
    </form>
  );
}

export function ConfirmFineForm({ c, submit, busy }: FormProps) {
  const unpaid = c.unpaid_decisions || [];
  const [decisionNo, setDecisionNo] = useState(unpaid[0]?.decision_no || "");
  const [receipt, setReceipt] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const chosen = unpaid.find((d) => d.decision_no === decisionNo) || unpaid[0];
  const sent = chosen?.decision_no === c.decision?.decision_no ? c.remediation?.receipt_photo : null;
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit("confirm_fine", {
      decision_no: chosen?.decision_no,
      ...(receipt[0] ? { receipt_photo: receipt[0] } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });
  };
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        <Label>Quyết định</Label>
        <select value={chosen?.decision_no} onChange={(e) => setDecisionNo(e.target.value)} className={inputCls}>
          {unpaid.map((d) => (
            <option key={d.decision_no} value={d.decision_no}>
              {d.decision_no} · {formatVnd(d.fine_amount)}
            </option>
          ))}
        </select>
      </label>
      <PhotoGrid photos={[sent]} label="Biên lai người vi phạm đã gửi" />
      <PhotoPicker
        photos={receipt}
        onChange={setReceipt}
        max={1}
        label={sent ? "Ảnh biên lai khác (nếu cần)" : "Ảnh biên lai (bắt buộc)"}
      />
      <label className="block">
        <Label>Ghi chú</Label>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={inputCls} />
      </label>
      <button type="submit" disabled={busy || (!sent && !receipt.length)} className={primaryBtn}>
        {busy ? "Đang lưu…" : "Xác nhận đã thu tiền phạt"}
      </button>
    </form>
  );
}

export function EnforcementForm({ c, submit, busy }: FormProps) {
  const [decisionNo, setDecisionNo] = useState("");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit("record_enforcement", {
      note: note.trim(),
      photos,
      ...(decisionNo.trim() ? { decision_no: decisionNo.trim() } : {}),
    });
  };
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <Notice tone="alert">{c.enforcement?.reason || "Hồ sơ được đề xuất cưỡng chế."}</Notice>
      <p className="text-xs text-text-muted">
        Cơ quan có thẩm quyền ra quyết định và tổ chức cưỡng chế bên ngoài ứng dụng. Ở đây chỉ ghi kết quả và lưu
        chứng cứ.
      </p>
      <label className="block">
        <Label hint="(nếu có)">Số quyết định cưỡng chế</Label>
        <input value={decisionNo} onChange={(e) => setDecisionNo(e.target.value)} className={inputCls} />
      </label>
      <label className="block">
        <Label>Kết quả thi hành (bắt buộc)</Label>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className={inputCls} required />
      </label>
      <PhotoPicker photos={photos} onChange={setPhotos} max={6} label="Ảnh, biên bản thi hành (bắt buộc)" />
      <button type="submit" disabled={busy || !note.trim() || !photos.length} className={primaryBtn}>
        {busy ? "Đang lưu…" : "Ghi nhận đã thi hành"}
      </button>
    </form>
  );
}

export function ReassignForm({ c, submit, busy }: FormProps) {
  const { officers, error } = useOfficers(c.id);
  const others = officers.filter((o) => o.id !== c.assignment?.officer_id);
  const [officerId, setOfficerId] = useState("");
  const [note, setNote] = useState("");
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit("reassign", { officer_id: officerId, ...(note.trim() ? { note: note.trim() } : {}) });
  };
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {error && <Notice tone="alert">{error}</Notice>}
      <p className="text-xs text-text-muted">Đang phụ trách: {c.assignment?.officer_name || "chưa có"}.</p>
      <label className="block">
        <Label>Chuyển cho</Label>
        <select value={officerId} onChange={(e) => setOfficerId(e.target.value)} className={inputCls} required>
          <option value="" disabled>
            {others.length ? "— Chọn cán bộ —" : "Không có cán bộ khác phụ trách khu vực này"}
          </option>
          {others.map((o) => (
            <option key={o.id} value={o.id}>
              {o.full_name}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <Label>Lý do</Label>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={inputCls} />
      </label>
      <button type="submit" disabled={busy || !officerId} className={primaryBtn}>
        {busy ? "Đang lưu…" : "Đổi cán bộ phụ trách"}
      </button>
    </form>
  );
}
