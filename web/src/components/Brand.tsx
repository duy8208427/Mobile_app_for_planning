import { Icon } from "./Icon";

/** The one place that draws the logo: swap the icon for the unit's logo file here. */
export function Brand({ subtitle, dark = false }: { subtitle: string; dark?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] ${
          dark ? "bg-side-on text-white" : "bg-primary text-white"
        }`}
      >
        <Icon name="map" size={21} />
      </span>
      <span className="leading-tight">
        <span className={`block font-bold ${dark ? "text-white" : ""}`}>QuyHoạch AI</span>
        <span className={`block text-xs ${dark ? "text-side-muted" : "text-text-muted"}`}>{subtitle}</span>
      </span>
    </div>
  );
}
