import { useState, type ReactNode } from "react";
import { compressImage, errMsg } from "../lib/caseUtils";
import { Icon } from "./Icon";

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <span className="block text-sm font-medium">
      {children}
      {hint && <span className="ml-1 text-xs font-normal text-text-muted">{hint}</span>}
    </span>
  );
}

export function PhotoPicker({
  photos,
  onChange,
  max,
  label,
}: {
  photos: string[];
  onChange: (p: string[]) => void;
  max: number;
  label: string;
}) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const onFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError("");
    setLoading(true);
    try {
      const room = max - photos.length;
      const picked = Array.from(files).slice(0, room);
      const urls = await Promise.all(picked.map((f) => compressImage(f)));
      onChange([...photos, ...urls]);
      if (files.length > room) setError(`Chỉ giữ tối đa ${max} ảnh.`);
    } catch (e) {
      setError(errMsg(e, "Lỗi xử lý ảnh"));
    } finally {
      setLoading(false);
    }
  };
  return (
    <div>
      <Label hint={`(${photos.length}/${max})`}>{label}</Label>
      {photos.length < max && (
        <input
          type="file"
          accept="image/*"
          multiple={max > 1}
          onChange={(e) => {
            onFiles(e.target.files);
            e.target.value = "";
          }}
          className="mt-1 block text-sm"
        />
      )}
      {loading && <p className="mt-1 text-xs text-text-muted">Đang nén ảnh…</p>}
      {error && <p className="mt-1 text-xs text-accent-alert">{error}</p>}
      {photos.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {photos.map((p, i) => (
            <div key={i} className="relative h-20 w-20 overflow-hidden rounded-[10px] border border-border-subtle">
              <img src={p} alt={`Ảnh ${i + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(photos.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white"
                aria-label={`Xóa ảnh ${i + 1}`}
              >
                <Icon name="x" size={13} stroke={2.6} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
