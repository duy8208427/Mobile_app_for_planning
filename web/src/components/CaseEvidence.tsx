import { useState } from "react";
import { api } from "../api/client";
import type { CaseDetail, ViolationCatalog } from "../api/types";
import { compressImage, errMsg, formatDate, formatDateTime } from "../lib/caseUtils";
import { Notice, PhotoGrid, Section, inputCls, primaryBtn } from "./CaseUi";

interface Props {
  c: CaseDetail;
  onUpdated: (c: CaseDetail) => void;
}

function useSave({ c, onUpdated }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (path: string, method: string, body?: unknown) => {
    setBusy(true);
    setError("");
    try {
      onUpdated(await api<CaseDetail>(`/cases/${c.id}${path}`, { method, body }));
      return true;
    } catch (e) {
      setError(errMsg(e, "Lỗi lưu tệp"));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

/** Chỗ chèn ảnh bay chụp, tách khỏi ảnh người dân gửi. */
export function AerialSection(props: Props) {
  const { c } = props;
  const { busy, error, setError, run } = useSave(props);
  const photos = c.aerial_photos || [];

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      await run("/aerial-photos", "POST", { image: await compressImage(file, 1920, 0.8) });
    } catch (e) {
      setError(errMsg(e));
    }
  };

  return (
    <Section title="Ảnh bay chụp">
      {photos.length === 0 && <p className="text-text-muted">Chưa có ảnh bay chụp cho điểm này.</p>}
      <div className="space-y-3">
        {photos.map((p) => (
          <div key={p.id}>
            {p.sample && <Notice tone="warning">Ảnh mẫu, không phải ảnh thật tại vị trí này.</Notice>}
            <PhotoGrid photos={[p.image]} />
            <p className="mt-1 text-xs text-text-muted">
              {[p.note, p.taken_on ? `chụp ngày ${formatDate(p.taken_on)}` : null, p.by_name, formatDateTime(p.at)]
                .filter(Boolean)
                .join(" · ")}
              <button
                type="button"
                disabled={busy}
                className="ml-2 text-accent-alert underline"
                onClick={() => window.confirm("Xóa ảnh bay chụp này?") && run(`/aerial-photos/${p.id}`, "DELETE")}
              >
                Xóa
              </button>
            </p>
          </div>
        ))}
      </div>
      {error && <p className="mt-2 text-accent-alert">{error}</p>}
      {photos.length < 5 && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className={`${primaryBtn} cursor-pointer`}>
            {busy ? "Đang tải…" : "Thêm ảnh bay chụp"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={busy}
              data-testid="aerial-input"
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            disabled={busy}
            className="text-primary underline disabled:opacity-60"
            onClick={() => run("/aerial-photos", "POST", { use_sample: true })}
          >
            Dùng ảnh mẫu
          </button>
        </div>
      )}
    </Section>
  );
}

const MAX_FILE = 3 * 1024 * 1024;

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Không đọc được tệp"));
    r.readAsDataURL(file);
  });
}

/** Lưu tệp quyết định, biên lai, hồ sơ cưỡng chế (PDF hoặc ảnh). */
export function FilesSection({ catalog, ...props }: Props & { catalog: ViolationCatalog }) {
  const { c } = props;
  const { busy, error, setError, run } = useSave(props);
  const [kind, setKind] = useState("quyet_dinh");
  const files = c.files || [];

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      const image = file.type.startsWith("image/");
      if (!image && file.size > MAX_FILE) throw new Error("Tệp PDF tối đa 3 MB.");
      const data = image ? await compressImage(file, 1920, 0.8) : await readDataUrl(file);
      await run("/files", "POST", { name: file.name, kind, data });
    } catch (e) {
      setError(errMsg(e));
    }
  };

  return (
    <Section title="Tệp hồ sơ">
      {files.length === 0 && <p className="text-text-muted">Chưa có tệp nào.</p>}
      <ul className="space-y-2">
        {files.map((f) => (
          <li key={f.id}>
            <a href={f.url} target="_blank" rel="noreferrer" className="font-medium text-primary underline">
              {f.name}
            </a>
            <span className="block text-xs text-text-muted">
              {catalog.file_kinds[f.kind] || f.kind} · {f.by_name} · {formatDateTime(f.at)}
            </span>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-accent-alert">{error}</p>}
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="text-xs text-text-muted">Loại tệp</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)} className={inputCls}>
            {Object.entries(catalog.file_kinds).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className={`${primaryBtn} cursor-pointer`}>
          {busy ? "Đang tải…" : "Tải tệp lên (PDF, ảnh)"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            disabled={busy}
            data-testid="file-input"
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
    </Section>
  );
}
