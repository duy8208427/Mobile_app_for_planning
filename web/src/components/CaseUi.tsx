import { useState, type ReactNode } from "react";

export const inputCls = "mt-1 w-full border border-border-subtle bg-white px-3 py-2 text-sm";
export const primaryBtn =
  "min-h-10 rounded-[10px] bg-primary px-5 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60";
export const dangerBtn =
  "min-h-10 border border-accent-alert px-5 py-2 text-sm font-semibold text-accent-alert hover:bg-alert-soft disabled:opacity-60";

export function Section({
  title,
  children,
  aside,
}: {
  title: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="border border-border-subtle bg-surface-white">
      <div className="flex items-center justify-between gap-2 px-5 pt-4">
        <h2 className="font-semibold">{title}</h2>
        {aside}
      </div>
      <div className="px-5 pb-5 pt-3 text-sm">{children}</div>
    </section>
  );
}

/** Lưới thông tin dạng nhãn – giá trị; bỏ qua dòng không có dữ liệu. */
export function InfoGrid({ rows }: { rows: [string, ReactNode][] }) {
  const visible = rows.filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== false);
  if (visible.length === 0) return null;
  return (
    <dl className="grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-2 sm:grid-cols-[9.5rem_1fr] sm:gap-x-6">
      {visible.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-text-muted">{k}</dt>
          <dd className="whitespace-pre-wrap break-words font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** `lead`: show the first photo large, as on the map card. */
export function PhotoGrid({ photos, label, lead }: {
  photos?: (string | null | undefined)[];
  label?: string;
  lead?: boolean;
}) {
  const list = (photos || []).filter((p): p is string => !!p);
  const [open, setOpen] = useState<string | null>(null);
  if (list.length === 0) return null;
  return (
    <div className="mt-3">
      {label && <p className="mb-1.5 text-xs text-text-muted">{label}</p>}
      <div className={`grid grid-cols-3 gap-2 sm:grid-cols-4 ${lead ? "" : "lg:grid-cols-6"}`}>
        {list.map((src, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setOpen(src)}
            className={`overflow-hidden rounded-[10px] border border-border-subtle bg-background-base ${
              lead && i === 0 ? "col-span-full aspect-[2/1]" : "aspect-square"
            }`}
            title="Xem ảnh lớn"
          >
            <img src={src} alt={`Ảnh ${i + 1}`} className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => setOpen(null)}
          role="dialog"
        >
          <img src={open} alt="Ảnh phóng to" className="max-h-full max-w-full" />
          <button
            type="button"
            className="absolute right-4 top-4 bg-white px-3 py-1 text-sm font-medium"
            onClick={() => setOpen(null)}
          >
            Đóng
          </button>
        </div>
      )}
    </div>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "warning" | "alert" | "success";
  children: ReactNode;
}) {
  const cls = {
    info: "border-primary-soft bg-primary-soft text-text-main",
    warning: "border-warning-soft bg-warning-soft text-text-main",
    alert: "border-alert-soft bg-alert-soft text-accent-alert",
    success: "border-success-soft bg-success-soft text-text-main",
  }[tone];
  return <div className={`border px-3.5 py-2.5 text-sm ${cls}`}>{children}</div>;
}
