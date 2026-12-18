import { useState } from "react";
import { View } from "react-native";
import { daysUntil, formatDate, formatMoney, isValidIsoDate, isoInDays, notify } from "../cases";
import PhotoPicker from "./PhotoPicker";
import { Chips, DateField, FieldLabel, InfoBox, Input, SubmitButton, styles, type FormProps } from "./FormParts";
import { Text } from "./Type";

export function OfficerPicker({
  officers,
  value,
  onChange,
}: {
  officers: FormProps["officers"];
  value: string | null;
  onChange: (v: string) => void;
}) {
  if (!officers) return <Text style={styles.ctxMuted}>Đang tải danh sách cán bộ...</Text>;
  if (!officers.length) {
    return (
      <InfoBox tone="danger">
        Chưa có Cán bộ khu vực phụ trách xã/phường này. Phân khu vực trên web quản trị, mục Người dùng.
      </InfoBox>
    );
  }
  return (
    <Chips
      testIDPrefix="officer"
      options={officers.map((o) => ({ value: o.id, label: o.full_name }))}
      value={value}
      onChange={onChange}
    />
  );
}

/** Kiểm tra thực địa thấy không vi phạm: lưu chứng cứ rồi đóng hồ sơ. */
export function NoViolationForm({ submit, busy }: FormProps) {
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  return (
    <View>
      <FieldLabel>Kết quả kiểm tra *</FieldLabel>
      <Input value={note} onChangeText={setNote} multiline placeholder="Công trình đúng giấy phép, đúng loại đất..." />
      <PhotoPicker label="Ảnh hiện trạng * (1–6)" photos={photos} onChange={setPhotos} max={6} />
      <SubmitButton
        busy={busy}
        label="Kết luận không vi phạm, đóng hồ sơ"
        testID="action-no-violation-submit"
        onPress={() => {
          if (!note.trim()) return notify("Thiếu thông tin", "Ghi rõ kết quả kiểm tra thực địa.");
          if (!photos.length) return notify("Thiếu ảnh", "Cần ít nhất 1 ảnh hiện trạng.");
          submit(
            { note: note.trim(), photos },
            { confirm: { title: "Đóng hồ sơ?", message: "Hồ sơ sẽ được đóng với kết luận không vi phạm." } }
          );
        }}
      />
    </View>
  );
}

/** Biên bản thực tế: chủ nhà cam kết tự tháo dỡ trong thời hạn Admin cấu hình. */
export function CommitForm({ caseData, catalog, submit, busy }: FormProps) {
  const days = catalog?.deadlines.commitment_days ?? 7;
  const max = caseData.commitment_max ?? catalog?.deadlines.commitment_max ?? 3;
  const done = caseData.commitments?.length ?? 0;
  const prev = caseData.violator || {};
  const [name, setName] = useState(prev.name || "");
  const [phone, setPhone] = useState(prev.phone || "");
  const [address, setAddress] = useState(prev.address || "");
  const [content, setContent] = useState("");
  const [due, setDue] = useState(isoInDays(days));
  const [photos, setPhotos] = useState<string[]>([]);
  return (
    <View>
      <InfoBox>
        Cam kết lần {done + 1}/{max}. Hạn tháo dỡ tối đa {days} ngày kể từ hôm nay.
      </InfoBox>
      <FieldLabel>Chủ nhà / chủ công trình *</FieldLabel>
      <Input value={name} onChangeText={setName} placeholder="Họ tên chủ nhà" testID="commit-name-input" />
      <Input value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Số điện thoại chủ nhà" style={{ marginTop: 8 }} />
      <Input value={address} onChangeText={setAddress} placeholder="Địa chỉ chủ nhà" style={{ marginTop: 8 }} />
      <FieldLabel>Nội dung cam kết *</FieldLabel>
      <Input value={content} onChangeText={setContent} multiline placeholder="Tự tháo dỡ phần mái che xây lấn..." testID="commit-content-input" />
      <FieldLabel>Hạn tự tháo dỡ *</FieldLabel>
      <DateField value={due} onChange={setDue} quick={[5, 6, 7].filter((n) => n < days).concat(days)} />
      <PhotoPicker label="Ảnh biên bản cam kết có chữ ký * (1–6)" photos={photos} onChange={setPhotos} max={6} />
      <SubmitButton
        busy={busy}
        label="Lưu cam kết"
        testID="action-commit-submit"
        onPress={() => {
          if (!name.trim() || !content.trim()) return notify("Thiếu thông tin", "Nhập tên chủ nhà và nội dung cam kết.");
          const left = isValidIsoDate(due) ? daysUntil(due) : null;
          if (left == null || left < 0 || left > days) {
            return notify("Ngày không hợp lệ", `Hạn tháo dỡ phải trong vòng ${days} ngày kể từ hôm nay.`);
          }
          if (!photos.length) return notify("Thiếu ảnh", "Cần ảnh biên bản cam kết có chữ ký chủ nhà.");
          submit({
            violator_name: name.trim(),
            violator_phone: phone.trim() || undefined,
            violator_address: address.trim() || undefined,
            content: content.trim(),
            due_date: due,
            photos,
          });
        }}
      />
    </View>
  );
}

/** Kiểm tra lại sau cam kết. "Chưa tháo dỡ" chỉ ghi được khi đã tới hạn. */
export function RecheckForm({ caseData, submit, busy }: FormProps) {
  const last = caseData.commitments?.[caseData.commitments.length - 1];
  const early = (daysUntil(last?.due_date) ?? 0) > 0;
  const [result, setResult] = useState<"done" | "not_done">("done");
  const [photos, setPhotos] = useState<string[]>([]);
  const [note, setNote] = useState("");
  return (
    <View>
      <InfoBox>
        Cam kết lần {last?.no}: {last?.content} Hẹn tháo dỡ ngày {formatDate(last?.due_date)}.
      </InfoBox>
      <FieldLabel>Kết quả</FieldLabel>
      <Chips
        testIDPrefix="recheck"
        options={[
          { value: "done", label: "Đã tháo dỡ" },
          { value: "not_done", label: "Chưa tháo dỡ" },
        ]}
        value={result}
        onChange={setResult}
      />
      {result === "not_done" && early ? (
        <InfoBox tone="warn">
          Chưa đến hạn cam kết. Nếu hộ dân chống đối hoặc xây tiếp, hãy lập biên bản vi phạm thay vì chờ.
        </InfoBox>
      ) : null}
      <PhotoPicker label="Ảnh hiện trạng * (1–6)" photos={photos} onChange={setPhotos} max={6} />
      <FieldLabel>Ghi chú</FieldLabel>
      <Input value={note} onChangeText={setNote} multiline />
      <SubmitButton
        busy={busy}
        tone={result === "done" ? "success" : "danger"}
        label={result === "done" ? "Đã tháo dỡ, đóng hồ sơ" : "Ghi nhận chưa tháo dỡ"}
        testID="action-recheck-submit"
        onPress={() => {
          if (result === "not_done" && early) return notify("Chưa đến hạn", "Chưa đến hạn cam kết nên chưa ghi được kết quả này.");
          if (!photos.length) return notify("Thiếu ảnh", "Cần ít nhất 1 ảnh hiện trạng.");
          submit({ result, photos, note: note.trim() || undefined });
        }}
      />
    </View>
  );
}

/** Nhắc chủ nhà: mỗi lần bấm tăng số lần nhắc, là căn cứ đề xuất cưỡng chế. */
export function RemindForm({ caseData, catalog, submit, busy }: FormProps) {
  const [method, setMethod] = useState("goi_dien");
  const [note, setNote] = useState("");
  const max = caseData.remind_max ?? catalog?.deadlines.remind_max ?? 3;
  return (
    <View>
      <Text style={styles.paragraph}>
        Đã nhắc {caseData.reminders?.length ?? 0} lần{caseData.deadline ? `, hạn ${formatDate(caseData.deadline)}` : ""}.
        {caseData.status === "cho_khac_phuc"
          ? ` Quá hạn và đã nhắc từ ${max} lần trong bước này thì hồ sơ tự chuyển sang đề xuất cưỡng chế.`
          : ""}
      </Text>
      <FieldLabel>Hình thức nhắc</FieldLabel>
      <Chips
        testIDPrefix="remind"
        options={Object.entries(catalog?.remind_methods || {}).map(([value, label]) => ({ value, label }))}
        value={method}
        onChange={setMethod}
      />
      <FieldLabel>Ghi chú</FieldLabel>
      <Input value={note} onChangeText={setNote} multiline placeholder="Chủ nhà hẹn..." />
      <SubmitButton
        busy={busy}
        label="Ghi nhận đã nhắc"
        testID="action-remind-submit"
        onPress={() => submit({ method, note: note.trim() || undefined })}
      />
    </View>
  );
}

export function ConfirmFineForm({ caseData, submit, busy }: FormProps) {
  const unpaid: { decision_no: string; fine_amount?: number }[] = caseData.unpaid_decisions || [];
  const [decisionNo, setDecisionNo] = useState<string | null>(unpaid[0]?.decision_no || null);
  const [receipt, setReceipt] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const chosen = unpaid.find((d) => d.decision_no === decisionNo) || unpaid[0];
  const sent = chosen?.decision_no === caseData.decision?.decision_no ? caseData.remediation?.receipt_photo : null;
  return (
    <View>
      <FieldLabel>Quyết định</FieldLabel>
      <Chips
        options={unpaid.map((d) => ({ value: d.decision_no, label: `${d.decision_no} · ${formatMoney(d.fine_amount)}` }))}
        value={chosen?.decision_no}
        onChange={setDecisionNo}
      />
      {sent ? <InfoBox>Người vi phạm đã gửi ảnh biên lai, xem ở mục Kết quả khắc phục bên dưới.</InfoBox> : null}
      <PhotoPicker
        label={sent ? "Ảnh biên lai khác (nếu cần)" : "Ảnh biên lai *"}
        photos={receipt}
        onChange={setReceipt}
        max={1}
      />
      <FieldLabel>Ghi chú</FieldLabel>
      <Input value={note} onChangeText={setNote} multiline />
      <SubmitButton
        busy={busy}
        tone="success"
        label="Xác nhận đã thu tiền phạt"
        testID="action-confirm-fine-submit"
        onPress={() => {
          if (!sent && !receipt.length) return notify("Thiếu ảnh", "Cần ảnh biên lai nộp phạt.");
          submit({ decision_no: chosen?.decision_no, receipt_photo: receipt[0], note: note.trim() || undefined });
        }}
      />
    </View>
  );
}

export function EnforcementForm({ caseData, submit, busy }: FormProps) {
  const [decisionNo, setDecisionNo] = useState("");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  return (
    <View>
      <InfoBox tone="danger">{caseData.enforcement?.reason || "Hồ sơ được đề xuất cưỡng chế."}</InfoBox>
      <Text style={styles.paragraph}>
        Cơ quan có thẩm quyền ra quyết định và tổ chức cưỡng chế bên ngoài ứng dụng. Ở đây chỉ ghi kết quả và lưu chứng cứ.
      </Text>
      <FieldLabel>Số quyết định cưỡng chế (nếu có)</FieldLabel>
      <Input value={decisionNo} onChangeText={setDecisionNo} />
      <FieldLabel>Kết quả thi hành *</FieldLabel>
      <Input value={note} onChangeText={setNote} multiline />
      <PhotoPicker label="Ảnh, biên bản thi hành * (1–6)" photos={photos} onChange={setPhotos} max={6} />
      <SubmitButton
        busy={busy}
        label="Ghi nhận đã thi hành"
        testID="action-enforcement-submit"
        onPress={() => {
          if (!note.trim()) return notify("Thiếu thông tin", "Ghi kết quả thi hành.");
          if (!photos.length) return notify("Thiếu ảnh", "Cần ít nhất 1 ảnh hoặc biên bản thi hành.");
          submit({ note: note.trim(), photos, decision_no: decisionNo.trim() || undefined });
        }}
      />
    </View>
  );
}

export function ReassignForm({ caseData, officers, submit, busy }: FormProps) {
  const others = officers?.filter((o) => o.id !== caseData.assignment?.officer_id);
  const [officerId, setOfficerId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  return (
    <View>
      <Text style={styles.paragraph}>Đang phụ trách: {caseData.assignment?.officer_name || "chưa có"}.</Text>
      <FieldLabel>Chuyển cho</FieldLabel>
      {others && !others.length ? (
        <Text style={styles.ctxMuted}>Không có cán bộ khác phụ trách khu vực này.</Text>
      ) : (
        <OfficerPicker officers={others ?? null} value={officerId} onChange={setOfficerId} />
      )}
      <FieldLabel>Lý do</FieldLabel>
      <Input value={note} onChangeText={setNote} multiline />
      <SubmitButton
        busy={busy}
        label="Đổi cán bộ phụ trách"
        testID="action-reassign-submit"
        onPress={() => {
          if (!officerId) return notify("Thiếu thông tin", "Chọn cán bộ nhận hồ sơ.");
          submit({ officer_id: officerId, note: note.trim() || undefined });
        }}
      />
    </View>
  );
}
