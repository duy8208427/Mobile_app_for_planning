const ZOOM = 18;
const TILE = 256;

/** Still satellite picture (map tiles centred on a point) with the red violation dot. */
export function SatImage({ lat, lon, className = "" }: { lat: number; lon: number; className?: string }) {
  const n = 2 ** ZOOM;
  const rad = (lat * Math.PI) / 180;
  const x = ((lon + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  const cols = [-3, -2, -1, 0, 1, 2, 3].map((d) => Math.floor(x) + d);
  const rows = [-1, 0, 1].map((d) => Math.floor(y) + d);
  return (
    <div
      role="img"
      aria-label="Ảnh vệ tinh tại vị trí vụ việc"
      className={`relative overflow-hidden rounded-[10px] bg-background-base ${className}`}
    >
      <div className="absolute left-1/2 top-1/2">
        {rows.flatMap((ty) =>
          cols.map((tx) => (
            <img
              key={`${tx}-${ty}`}
              alt=""
              src={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${ZOOM}/${ty}/${tx}`}
              className="absolute max-w-none"
              style={{
                width: TILE + 1,
                height: TILE + 1,
                left: Math.round((tx - x) * TILE),
                top: Math.round((ty - y) * TILE),
              }}
            />
          )),
        )}
      </div>
      <span className="absolute left-1/2 top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#e0281c] shadow-[0_0_0_5px_rgba(224,40,28,0.32)]" />
      <span className="absolute bottom-1.5 right-1.5 rounded bg-white/90 px-1.5 text-[11px]">
        Ảnh vệ tinh: Esri, Maxar
      </span>
    </div>
  );
}
