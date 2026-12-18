import maplibregl from "maplibre-gl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { fetchCasePoints, getApiBase, getToken } from "../api/client";
import { PhotoGrid } from "../components/CaseUi";
import { Icon } from "../components/Icon";
import { StatusChip } from "../components/StatusChip";
import { SOURCE_LABEL, formatDateTime, plain } from "../lib/caseUtils";
import type { CadastreExtent, CasePoint, GeoJSONFeatureCollection } from "../api/types";

// Opens on a dense part of the cadastral GDB (Cao Lãnh). The current GDB has no
// parcels in the inner-city wards around 105.634, 10.457, so centring there showed "0 thửa".
const FALLBACK_CENTER: [number, number] = [105.62, 10.478];
const INITIAL_ZOOM = 14;
const MIN_PARCEL_ZOOM = 11;

const RULE_LABEL: Record<string, string> = {
  SAI_MDSD: "Sai mục đích sử dụng đất",
  LAN_RANH: "Lấn ranh thửa",
  NHA_MOI: "Nhà mới so với địa chính",
};

const STATUS_LABEL: Record<string, string> = {
  pending_review: "Chờ duyệt",
  confirmed: "Đã xác nhận",
  rejected: "Bác bỏ",
};

const QGIS_FIELDS: [string, string][] = [
  ["SoTo", "Số tờ"],
  ["SoThua", "Số thửa"],
  ["KyHieuLoaiDat", "Ký hiệu loại đất"],
  ["MucDichSuDungDat", "Mục đích sử dụng đất"],
  ["DienTich", "Diện tích"],
  ["DienTichPhapLy", "Diện tích pháp lý"],
  ["DiaChi", "Địa chỉ"],
  ["SoNha", "Số nhà"],
  ["TenConDuong", "Tên con đường"],
  ["TenChuSoHuu", "Tên chủ sở hữu"],
  ["TenNha", "Tên nhà"],
  ["MaPhuongXa", "Mã phường xã"],
  ["KhuPho", "Khu phố"],
  ["Ap", "Ấp"],
  ["GhiChu", "Ghi chú"],
  ["thuaDatID", "Mã đối tượng"],
  ["SoThuaMoi", "Số thửa mới"],
  ["SoHieuToBanDoCu", "Tờ bản đồ cũ"],
  ["SoThuTuThuaCu", "Thửa cũ"],
];

const FIELD_FALLBACK: Record<string, string[]> = {
  SoTo: ["so_to"],
  SoThua: ["so_thua"],
  KyHieuLoaiDat: ["loai_dat"],
  DiaChi: ["dia_chi"],
  DienTich: ["dien_tich"],
  thuaDatID: ["id", "parcel_id"],
};

interface PlanningMapProps {
  /** Buttons shown next to the search box. */
  toolbar?: ReactNode;
  className?: string;
  missionId?: string;
  /** Phóng tới chấm đỏ của hồ sơ này. */
  focusCaseId?: string;
}

const EMPTY: GeoJSONFeatureCollection = { type: "FeatureCollection", features: [] };

const PARCEL_FILL = {
  "fill-color": "#d62828",
  "fill-opacity": 0.22,
};

const PARCEL_LINE = { "line-color": "#d62828", "line-width": 1 };

async function fetchJson<T>(path: string): Promise<T | null> {
  const token = getToken();
  const res = await fetch(`${getApiBase()}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) return null;
  return res.json() as Promise<T>;
}

type BBox = [number, number, number, number];

function mapBbox(map: maplibregl.Map): BBox {
  const b = map.getBounds();
  const pad = 0.0004;
  return [b.getWest() - pad, b.getSouth() - pad, b.getEast() + pad, b.getNorth() + pad];
}

async function fetchParcelsCovering(map: maplibregl.Map): Promise<GeoJSONFeatureCollection> {
  const q = mapBbox(map).join(",");
  return (
    (await fetchJson<GeoJSONFeatureCollection>(
      `/planning/parcels?bbox=${encodeURIComponent(q)}&cover=true`,
    )) || EMPTY
  );
}

function addFillLine(
  map: maplibregl.Map,
  id: string,
  data: GeoJSONFeatureCollection,
  fill: Record<string, unknown>,
  line: Record<string, unknown>,
) {
  if (!map.getStyle()) return;
  if (map.getSource(id)) {
    (map.getSource(id) as maplibregl.GeoJSONSource).setData(data);
    return;
  }
  map.addSource(id, { type: "geojson", data });
  map.addLayer({
    id: `${id}-fill`,
    type: "fill",
    source: id,
    paint: fill as maplibregl.FillLayerSpecification["paint"],
  });
  map.addLayer({
    id: `${id}-line`,
    type: "line",
    source: id,
    paint: line as maplibregl.LineLayerSpecification["paint"],
  });
}

function setLayerVisible(map: maplibregl.Map, ids: string[], visible: boolean) {
  const value = visible ? "visible" : "none";
  for (const id of ids) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", value);
  }
}

function pickProp(props: Record<string, unknown>, key: string): unknown {
  const keys = [key, ...(FIELD_FALLBACK[key] || [])];
  for (const k of keys) {
    const val = props[k];
    if (val == null || val === "") continue;
    return val;
  }
  return null;
}

function formatValue(key: string, val: unknown): string {
  if (val == null || val === "") return "";
  if (typeof val === "number" && (key === "DienTich" || key === "DienTichPhapLy" || key === "dien_tich")) {
    return `${val.toLocaleString("vi-VN")} m²`;
  }
  return String(val);
}

function qgisRows(props: Record<string, unknown>): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  for (const [key, label] of QGIS_FIELDS) {
    const formatted = formatValue(key, pickProp(props, key));
    if (formatted) rows.push({ label, value: formatted });
  }
  return rows;
}

function ringCentroid(ring: number[][]): [number, number] | null {
  if (!ring.length) return null;
  let x = 0;
  let y = 0;
  let n = 0;
  for (const pt of ring) {
    if (pt.length < 2) continue;
    x += pt[0];
    y += pt[1];
    n += 1;
  }
  return n ? [x / n, y / n] : null;
}

function violationPoints(fc: GeoJSONFeatureCollection): GeoJSONFeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const f of fc.features) {
    const p = (f.properties || {}) as Record<string, unknown>;
    let coords: [number, number] | null = null;
    const lon = Number(p.longitude);
    const lat = Number(p.latitude);
    if (Number.isFinite(lon) && Number.isFinite(lat)) {
      coords = [lon, lat];
    } else if (f.geometry?.type === "Point") {
      const c = f.geometry.coordinates;
      coords = [c[0], c[1]];
    } else if (f.geometry?.type === "Polygon") {
      coords = ringCentroid(f.geometry.coordinates[0] || []);
    } else if (f.geometry?.type === "MultiPolygon") {
      coords = ringCentroid(f.geometry.coordinates[0]?.[0] || []);
    }
    if (!coords) continue;
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: coords },
      properties: p,
    });
  }
  return { type: "FeatureCollection", features };
}

function addViolationPoints(map: maplibregl.Map, data: GeoJSONFeatureCollection) {
  const points = violationPoints(data);
  if (map.getSource("violation-points")) {
    (map.getSource("violation-points") as maplibregl.GeoJSONSource).setData(points);
    return;
  }
  map.addSource("violation-points", { type: "geojson", data: points });
  map.addLayer({
    id: "violation-points",
    type: "circle",
    source: "violation-points",
    paint: {
      "circle-color": [
        "match",
        ["get", "rule_id"],
        "SAI_MDSD",
        "#9333ea",
        "LAN_RANH",
        "#f97316",
        "NHA_MOI",
        "#eab308",
        "#9333ea",
      ],
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 3.5, 14, 5, 17, 7, 19, 9],
      "circle-stroke-width": 1.5,
      "circle-stroke-color": "#ffffff",
    },
  });
}

/** Chấm đỏ: mỗi hồ sơ đang mở là một điểm, đặt trên mọi lớp khác. */
function addCasePoints(map: maplibregl.Map, points: CasePoint[]) {
  map.addSource("case-points", {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: points.map((p) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [p.longitude, p.latitude] },
        properties: { id: p.id },
      })),
    },
  });
  map.addLayer({
    id: "case-points-halo",
    type: "circle",
    source: "case-points",
    paint: { "circle-color": "#ff0000", "circle-opacity": 0.25, "circle-radius": 18 },
  });
  map.addLayer({
    id: "case-points",
    type: "circle",
    source: "case-points",
    paint: {
      "circle-color": "#ff0000",
      "circle-radius": 9,
      "circle-stroke-width": 3,
      "circle-stroke-color": "#ffffff",
    },
  });
}

export function PlanningMap({ className = "", missionId, focusCaseId, toolbar }: PlanningMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const reloadRef = useRef<(() => Promise<void>) | null>(null);
  const showCadastreRef = useRef(true);
  const showBuildingsRef = useRef(true);
  const [selectedProps, setSelectedProps] = useState<Record<string, unknown> | null>(null);
  const [selectedKind, setSelectedKind] = useState("");
  const [hint, setHint] = useState("Đang tải bản đồ địa chính…");
  const [parcelCount, setParcelCount] = useState(0);
  const [showCadastre, setShowCadastre] = useState(true);
  const [showBuildings, setShowBuildings] = useState(true);
  const [showSatellite, setShowSatellite] = useState(true);
  const [showCases, setShowCases] = useState(true);
  const [casePoints, setCasePoints] = useState<CasePoint[] | null>(null);
  const [selectedCases, setSelectedCases] = useState<CasePoint[]>([]);
  const [query, setQuery] = useState("");
  const [layersOpen, setLayersOpen] = useState(() => window.innerWidth >= 640);
  const [pointerCount, setPointerCount] = useState(0);
  const [extentBounds, setExtentBounds] = useState<[[number, number], [number, number]] | null>(
    null,
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "© OpenStreetMap",
          },
          satellite: {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            // Esri's level 19 is a "Map data not yet available" tile in the city,
            // and level 20 is that tile everywhere. Scale the last real imagery.
            maxzoom: 18,
            attribution: "Esri, Maxar, Earthstar Geographics",
          },
        },
        layers: [
          { id: "osm", type: "raster", source: "osm" },
          { id: "satellite", type: "raster", source: "satellite" },
        ],
      },
      center: FALLBACK_CENTER,
      zoom: INITIAL_ZOOM,
      maxZoom: 20,
    });

    map.addControl(new maplibregl.NavigationControl(), "bottom-right");
    mapRef.current = map;
    let ready = false;
    let debounce: number | undefined;
    const reloadParcels = async () => {
      if (!showCadastreRef.current) {
        setLayerVisible(map, ["parcels-fill", "parcels-line"], false);
        setHint("Đã tắt lớp thửa");
        return;
      }
      if (map.getZoom() < MIN_PARCEL_ZOOM) {
        addFillLine(map, "parcels", EMPTY, PARCEL_FILL, PARCEL_LINE);
        setLayerVisible(map, ["parcels-fill", "parcels-line"], true);
        setHint("Phóng to để hiện ranh thửa");
        return;
      }
      const data = await fetchParcelsCovering(map);
      if (mapRef.current !== map) return;
      addFillLine(map, "parcels", data, PARCEL_FILL, PARCEL_LINE);
      setLayerVisible(map, ["parcels-fill", "parcels-line"], true);
      const n = data.features.length;
      const truncated = data.properties?.truncated;
      setHint(
        n === 0
          ? "Khung nhìn này chưa có dữ liệu thửa (GDB hiện chưa phủ các phường nội thị Cao Lãnh). Kéo bản đồ ra ngoài hoặc bấm “Xem toàn ranh GDB”."
          : truncated
            ? `${n} thửa đỏ trong khung (cắt limit — phóng to thêm)`
            : `${n} thửa địa chính (đỏ) trên ảnh vệ tinh`,
      );
    };
    reloadRef.current = reloadParcels;

    const pickLayers = ["case-points", "violation-points", "violations-fill", "buildings-fill", "parcels-fill"];
    const kindForLayer = (layerId: string) => {
      if (layerId.startsWith("parcels")) return "Thửa đất";
      if (layerId.startsWith("buildings")) return "Mái nhà (YOLO)";
      return "Nghi vấn";
    };

    const loadLayers = async () => {
      const qs = missionId ? `?mission_id=${encodeURIComponent(missionId)}` : "";
      const [extent, buildings, violations, points] = await Promise.all([
        fetchJson<CadastreExtent>("/planning/extent"),
        fetchJson<GeoJSONFeatureCollection>(`/planning/buildings${qs}`),
        fetchJson<GeoJSONFeatureCollection>(`/violations/geojson${qs}`),
        fetchCasePoints().catch(() => [] as CasePoint[]),
      ]);
      if (mapRef.current !== map) return; // left the page, or a newer map took over

      if (extent?.count) setParcelCount(extent.count);
      if (
        extent?.west != null &&
        extent.south != null &&
        extent.east != null &&
        extent.north != null
      ) {
        setExtentBounds([
          [extent.west, extent.south],
          [extent.east, extent.north],
        ]);
      }

      addFillLine(map, "parcels", EMPTY, PARCEL_FILL, PARCEL_LINE);
      addFillLine(
        map,
        "buildings",
        buildings || EMPTY,
        { "fill-color": "#f59e0b", "fill-opacity": 0.45 },
        { "line-color": "#b45309", "line-width": 1.2 },
      );
      addFillLine(
        map,
        "violations",
        violations || EMPTY,
        {
          "fill-color": [
            "match",
            ["get", "status"],
            "confirmed",
            "#f97316",
            "rejected",
            "#94a3b8",
            "#ef4444",
          ],
          "fill-opacity": 0.45,
        },
        { "line-color": "#7f1d1d", "line-width": 1.5 },
      );
      addViolationPoints(map, violations || EMPTY);
      addCasePoints(map, points);
      setCasePoints(points);
      const focus = points.find((p) => p.id === focusCaseId);
      if (focus) {
        setSelectedCases([focus]);
        map.jumpTo({ center: [focus.longitude, focus.latitude], zoom: 17 });
      } else if (points.length && !points.some((p) => map.getBounds().contains([p.longitude, p.latitude]))) {
        // Every red dot is off screen: show them instead of an apparently clean map
        const bounds = new maplibregl.LngLatBounds();
        points.forEach((p) => bounds.extend([p.longitude, p.latitude]));
        map.fitBounds(bounds, { padding: 80, maxZoom: 15, duration: 0 });
      }
      setPointerCount(violationPoints(violations || EMPTY).features.length);
      setLayerVisible(map, ["buildings-fill", "buildings-line"], showBuildingsRef.current);

      for (const layer of pickLayers) {
        map.on("mouseenter", layer, () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", layer, () => {
          map.getCanvas().style.cursor = "";
        });
      }

      map.on("click", (e) => {
        const layers = pickLayers.filter((id) => map.getLayer(id));
        const hits = layers.length ? map.queryRenderedFeatures(e.point, { layers }) : [];
        const ids = new Set(hits.filter((h) => h.layer.id === "case-points").map((h) => h.properties?.id));
        const picked = points.filter((p) => ids.has(p.id));
        setSelectedCases(picked);
        if (picked.length) {
          setSelectedProps(null);
          setSelectedKind("");
          return;
        }
        const feat = hits.find((hit) => hit.properties);
        if (!feat?.properties) {
          setSelectedProps(null);
          setSelectedKind("");
          return;
        }
        setSelectedKind(kindForLayer(feat.layer?.id || ""));
        setSelectedProps({ ...(feat.properties as Record<string, unknown>) });
      });

      ready = true;
      await reloadParcels();
    };

    // "load" waits for every basemap tile; if one tile host is slow or blocked
    // (e.g. OSM unreachable on some networks) the data layers never appear.
    // "style.load" only needs the style, which is all addSource/addLayer need.
    map.once("style.load", () => {
      void loadLayers();
    });
    map.on("moveend", () => {
      if (!ready) return;
      window.clearTimeout(debounce);
      debounce = window.setTimeout(() => {
        void reloadParcels();
      }, 250);
    });

    return () => {
      window.clearTimeout(debounce);
      map.remove();
      mapRef.current = null;
    };
  }, [missionId, focusCaseId]);

  const toggleCadastre = (on: boolean) => {
    showCadastreRef.current = on;
    setShowCadastre(on);
    const map = mapRef.current;
    if (map) setLayerVisible(map, ["parcels-fill", "parcels-line"], on);
    if (on) void reloadRef.current?.();
    else setHint("Đã tắt lớp thửa");
  };

  const toggleBuildings = (on: boolean) => {
    showBuildingsRef.current = on;
    setShowBuildings(on);
    const map = mapRef.current;
    if (map) setLayerVisible(map, ["buildings-fill", "buildings-line"], on);
  };

  const toggleCases = (on: boolean) => {
    setShowCases(on);
    setSelectedCases([]);
    const map = mapRef.current;
    if (map) setLayerVisible(map, ["case-points", "case-points-halo"], on);
  };

  const fitCases = () => {
    const bounds = new maplibregl.LngLatBounds();
    (casePoints || []).forEach((p) => bounds.extend([p.longitude, p.latitude]));
    mapRef.current?.fitBounds(bounds, { padding: 80, maxZoom: 17, duration: 400 });
  };

  const toggleSatellite = (on: boolean) => {
    setShowSatellite(on);
    const map = mapRef.current;
    if (map && map.getLayer("satellite")) {
      map.setLayoutProperty("satellite", "visibility", on ? "visible" : "none");
    }
  };

  const found = (casePoints || [])
    .filter((p) => plain([p.code, p.title, p.ward_name].join(" ")).includes(plain(query.trim())))
    .slice(0, 8);
  const qgis = selectedProps ? qgisRows(selectedProps) : [];
  const rule = selectedProps ? String(selectedProps.rule_id || "") : "";

  return (
    <div className={`relative flex flex-1 flex-col ${className}`}>
      <div ref={containerRef} className="h-full min-h-[400px] w-full flex-1" />
      <div className="pointer-events-none absolute inset-x-4 top-4 flex flex-col items-start gap-3 *:pointer-events-auto">
        <div className="flex w-full flex-wrap gap-2.5">
          <div className="relative w-full max-w-sm">
            <label className={`flex min-h-11 items-center gap-2.5 px-3.5 ${float}`}>
              <Icon name="search" className="text-text-muted" />
              <input
                type="search"
                aria-label="Tìm điểm sai phạm"
                placeholder="Tìm mã hồ sơ, địa chỉ…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="min-w-0 flex-1 text-sm !outline-none"
              />
            </label>
            {query.trim() && (
              <ul className={`absolute inset-x-0 top-full z-10 mt-1.5 max-h-72 overflow-auto py-1.5 ${float}`}>
                {found.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="w-full rounded-none px-4 py-2 text-left text-sm hover:bg-background-base"
                      onClick={() => {
                        setQuery("");
                        setSelectedProps(null);
                        setSelectedCases([p]);
                        mapRef.current?.flyTo({ center: [p.longitude, p.latitude], zoom: 17, duration: 600 });
                      }}
                    >
                      <span className="block truncate font-semibold">{p.title}</span>
                      <span className="text-xs text-text-muted">{[p.code, p.ward_name].filter(Boolean).join(" · ")}</span>
                    </button>
                  </li>
                ))}
                {found.length === 0 && <li className="px-4 py-2 text-sm text-text-muted">Không có điểm nào khớp.</li>}
              </ul>
            )}
          </div>
          {toolbar}
        </div>
        <details open={layersOpen} onToggle={(e) => setLayersOpen(e.currentTarget.open)} className={`w-64 px-4 py-3 text-sm ${float}`}>
          <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
            Lớp bản đồ
            <Icon name="down" className={layersOpen ? "rotate-180" : ""} />
          </summary>
          <LayerToggle checked={showCases} onChange={toggleCases} swatch="rounded-full bg-[#ff0000]">
            <span data-testid="case-point-count">{casePoints ? `${casePoints.length} điểm bị báo sai phạm` : "Đang tải điểm bị báo sai phạm…"}</span>
          </LayerToggle>
          <LayerToggle checked={showCadastre} onChange={toggleCadastre} swatch="border-2 border-[#d62828]">
            Thửa địa chính
          </LayerToggle>
          <LayerToggle checked={showBuildings} onChange={toggleBuildings} swatch="border-2 border-[#b45309] bg-[#f59e0b]/50">
            Mái nhà do AI nhận diện
          </LayerToggle>
          <LayerToggle checked={showSatellite} onChange={toggleSatellite} swatch="bg-[#4c6b43]">
            Ảnh vệ tinh
          </LayerToggle>
          <p className="mt-2 border-t border-border-subtle pt-2 text-xs text-text-muted">
            {pointerCount} nghi vấn AI: tím sai mục đích, cam lấn ranh, vàng nhà mới
          </p>
          <p className="mt-1 text-xs text-text-muted">
            {hint}
            {parcelCount > 0 && ` · tổng ${parcelCount.toLocaleString("vi-VN")} thửa`}
          </p>
          {extentBounds && (
            <button
              type="button"
              className="mt-1 text-xs font-semibold text-primary hover:underline"
              onClick={() => mapRef.current?.fitBounds(extentBounds, { padding: 32, duration: 400 })}
            >
              Xem toàn vùng có dữ liệu thửa
            </button>
          )}
        </details>
      </div>
      {!!casePoints?.length && (
        <button
          type="button"
          className={`absolute bottom-4 left-4 min-h-11 px-4 text-sm font-semibold text-primary ${float}`}
          onClick={fitCases}
        >
          Xem tất cả chấm đỏ
        </button>
      )}
      {selectedCases.length > 0 && (
        <aside aria-label="Điểm đang chọn" className={`${card} divide-y divide-border-subtle`}>
          {selectedCases.map((p) => (
            <div key={p.id} data-testid="case-popup" className="px-5 pb-5 pt-2">
              <PhotoGrid photos={p.photos} lead />
              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="shrink-0 text-xs text-text-muted">{p.code}</span>
                <StatusChip c={p} />
              </div>
              <h2 className="mt-1 text-base font-semibold">{p.title}</h2>
              <dl className="mt-3 grid grid-cols-[5.5rem_1fr] gap-y-1.5">
                <dt className="text-text-muted">Vị trí</dt>
                <dd className="font-medium">{p.ward_name || "Chưa rõ xã/phường"}</dd>
                <dt className="text-text-muted">Tọa độ</dt>
                <dd>{p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}</dd>
                <dt className="text-text-muted">Nguồn</dt>
                <dd>
                  {SOURCE_LABEL[p.source] || p.source} · {formatDateTime(p.created_at)}
                </dd>
              </dl>
              {p.overdue && <p className="mt-2 font-semibold text-accent-alert">Quá hạn xử lý</p>}
              {p.simulated && <p className="mt-2 text-xs font-medium text-accent-warning">Hồ sơ giả lập</p>}
              <PhotoGrid photos={(p.aerial_photos || []).map((a) => a.image)} label="Ảnh bay chụp" />
              {!p.photos.length && !p.aerial_photos?.length && (
                <p className="mt-2 text-xs text-text-muted">Chưa có ảnh trên bản đồ. Mở hồ sơ để xem chi tiết.</p>
              )}
              <Link
                to={`/admin/cases/${p.id}`}
                className="mt-4 flex min-h-11 items-center justify-center bg-primary font-semibold text-white hover:bg-primary-hover"
              >
                Mở hồ sơ để xử lý
              </Link>
            </div>
          ))}
          <CloseButton onClick={() => setSelectedCases([])} />
        </aside>
      )}
      {selectedProps && (
        <aside aria-label="Thửa đang chọn" className={`${card} p-5`}>
          <p className="text-xs font-medium text-text-muted">
            {selectedKind}
          </p>
          <p className="mt-1 font-semibold">
            {rule
              ? RULE_LABEL[rule] || rule
              : formatValue("KyHieuLoaiDat", pickProp(selectedProps, "KyHieuLoaiDat")) ||
                formatValue("DiaChi", pickProp(selectedProps, "DiaChi")) ||
                "Thửa đất"}
          </p>
          {selectedProps.reason != null && selectedProps.reason !== "" && (
            <p className="mt-1 text-sm">{String(selectedProps.reason)}</p>
          )}
          {selectedProps.area_m2 != null && (
            <p className="text-sm text-text-muted">Diện tích lệch: {String(selectedProps.area_m2)} m²</p>
          )}
          {selectedProps.confidence != null && (
            <p className="text-sm text-text-muted">
              Độ tin cậy: {Math.round(Number(selectedProps.confidence) * 100)}%
            </p>
          )}
          {selectedProps.status != null && (
            <p className="text-sm text-text-muted">
              Trạng thái: {STATUS_LABEL[String(selectedProps.status)] || String(selectedProps.status)}
            </p>
          )}
          <dl className="mt-2 space-y-1 text-sm">
            {qgis.map((row) => (
              <div key={row.label} className="flex justify-between gap-3">
                <dt className="text-text-muted">{row.label}</dt>
                <dd className="text-right">{row.value}</dd>
              </div>
            ))}
          </dl>
          <CloseButton onClick={() => setSelectedProps(null)} />
        </aside>
      )}
    </div>
  );
}

const float = "rounded-xl bg-surface-white shadow-[0_2px_14px_rgba(0,0,0,0.22)]";
const card = `absolute inset-x-4 bottom-4 max-h-[60%] overflow-auto text-sm sm:bottom-auto sm:left-auto sm:right-4 sm:top-[4.5rem] sm:max-h-[calc(100%-15rem)] sm:w-[21.5rem] ${float}`;

function LayerToggle({ checked, onChange, swatch, children }: {
  checked: boolean;
  onChange: (on: boolean) => void;
  swatch: string;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-9 items-center gap-2.5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="flex-1">{children}</span>
      <span aria-hidden="true" className={`h-3.5 w-3.5 rounded-[3px] ${swatch}`} />
    </label>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Đóng"
      className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white shadow"
      onClick={onClick}
    >
      <Icon name="x" size={16} stroke={2.2} />
    </button>
  );
}
