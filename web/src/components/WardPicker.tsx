import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { AdminUnits, ProvinceWard } from "../api/types";
import { errMsg } from "../lib/caseUtils";

/** Chọn tỉnh/thành rồi xã/phường từ danh mục hành chính từ 1/7/2025. */
export function WardPicker({
  value,
  names,
  onChange,
}: {
  value: string[];
  names: Record<string, string>;
  onChange: (codes: string[], names: Record<string, string>) => void;
}) {
  const [units, setUnits] = useState<AdminUnits | null>(null);
  const [province, setProvince] = useState("");
  const [wards, setWards] = useState<ProvinceWard[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api<AdminUnits>("/admin-units")
      .then((u) => {
        setUnits(u);
        setProvince(u.default_province);
      })
      .catch((e) => setError(errMsg(e, "Không tải được danh sách tỉnh")));
  }, []);
  useEffect(() => {
    if (!province) return;
    let live = true;
    setWards([]);
    setError("");
    api<ProvinceWard[]>(`/admin-units/${province}/wards`)
      .then((rows) => live && setWards([...rows].sort((a, b) => a.name.localeCompare(b.name, "vi"))))
      .catch((e) => live && setError(errMsg(e, "Không tải được danh sách xã/phường")));
    return () => {
      live = false;
    };
  }, [province]);

  const add = (rows: ProvinceWard[]) => {
    const fresh = rows.filter((w) => !value.includes(w.code));
    onChange(
      [...value, ...fresh.map((w) => w.code)],
      { ...names, ...Object.fromEntries(fresh.map((w) => [w.code, w.name])) },
    );
  };
  const open = wards.filter((w) => !value.includes(w.code));
  const withData = open.filter((w) => w.has_parcels);
  const withoutData = open.filter((w) => !w.has_parcels);
  const option = (w: ProvinceWard) => (
    <option key={w.code} value={w.code}>
      {w.name}
    </option>
  );
  const selectCls = "mt-1 w-full border border-border-subtle px-3 py-2";

  return (
    <fieldset className="mt-4 border border-border-subtle p-3 text-sm">
      <legend className="px-1 font-medium">Khu vực phụ trách</legend>
      {error && <p className="mb-2 text-accent-alert">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          Tỉnh/thành
          <select
            value={province}
            onChange={(e) => setProvince(e.target.value)}
            className={selectCls}
            data-testid="ward-province"
          >
            {units?.provinces.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          Xã/phường
          <select
            value=""
            disabled={!open.length}
            onChange={(e) => add(wards.filter((w) => w.code === e.target.value))}
            className={selectCls}
            data-testid="ward-select"
          >
            <option value="">{wards.length ? "Chọn để thêm…" : "Đang tải…"}</option>
            {withData.length > 0 && <optgroup label="Có dữ liệu thửa đất">{withData.map(option)}</optgroup>}
            {withoutData.length > 0 && <optgroup label="Chưa có dữ liệu thửa đất">{withoutData.map(option)}</optgroup>}
          </select>
        </label>
      </div>
      {withData.length > 1 && (
        <button type="button" onClick={() => add(withData)} className="mt-2 text-xs text-primary underline">
          Thêm cả {withData.length} xã/phường có dữ liệu thửa đất
        </button>
      )}
      {value.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2" data-testid="ward-chosen">
          {value.map((code) => (
            <li key={code} className="flex items-center gap-2 rounded-full bg-primary-soft py-1 pl-3 pr-2 font-medium">
              {names[code] || `Mã ${code}`}
              <button
                type="button"
                aria-label={`Bỏ ${names[code] || code}`}
                onClick={() => onChange(value.filter((c) => c !== code), names)}
                className="font-bold text-accent-alert"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-accent-warning">
          Chưa chọn khu vực: cán bộ này chưa nhận được hồ sơ nào.
        </p>
      )}
    </fieldset>
  );
}
