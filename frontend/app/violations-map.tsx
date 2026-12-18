import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import MapHtmlView from "../src/components/MapHtmlView";
import { api } from "../src/api";
import { useAuth } from "../src/auth";
import { colors, spacing } from "../src/theme";
import { violationMapHtml, type MapPoint } from "../src/mapHtml";
import { caseDetailHref, formatDateTime } from "../src/cases";
import PhotoStrip from "../src/components/PhotoStrip";

type Violation = {
  id: string;
  reason: string;
  rule_id: string;
  status: string;
  so_to?: string;
  so_thua?: string;
  loai_dat?: string;
  area_m2?: number;
  latitude?: number;
  longitude?: number;
  geometry?: unknown;
};

type CasePoint = MapPoint & {
  address?: string | null;
  created_at: string;
  overdue?: boolean;
  aerial_photos?: { image: string; sample?: boolean }[];
};

const pointPhotos = (p: CasePoint) => [...(p.photos || []), ...(p.aerial_photos || []).map((a) => a.image)];

const RULE: Record<string, string> = {
  SAI_MDSD: "Sai mục đích đất",
  LAN_RANH: "Lấn ranh",
  NHA_MOI: "Nhà mới",
};

export default function ViolationsMap() {
  const router = useRouter();
  const { user } = useAuth();
  const isStaff = user?.role === "manager" || user?.role === "admin";
  const { height } = useWindowDimensions();
  const [items, setItems] = useState<Violation[]>([]);
  const [points, setPoints] = useState<CasePoint[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [dots, ai] = await Promise.all([api("/cases/map"), isStaff ? api("/violations") : []]);
      setPoints(dots);
      setItems(ai);
    } catch (e: any) {
      setError(e?.message || "Không tải được bản đồ");
    }
  }, [isStaff]);

  useEffect(() => {
    load();
  }, [load]);

  const geojson = useMemo(
    () => ({
      type: "FeatureCollection",
      features: items
        .filter((v) => v.geometry)
        .map((v) => ({
          type: "Feature",
          geometry: v.geometry,
          properties: v,
        })),
    }),
    [items]
  );

  const html = useMemo(() => {
    const at = points[0] || items.find((v) => v.longitude && v.latitude);
    return violationMapHtml(
      geojson,
      [at?.longitude || 105.634, at?.latitude || 10.457],
      points.map((p) => ({
        id: p.id,
        code: p.code,
        title: p.title,
        status_label: p.status_label,
        latitude: p.latitude,
        longitude: p.longitude,
        simulated: p.simulated,
        photos: pointPhotos(p),
      }))
    );
  }, [geojson, points, items]);

  const onMapMessage = useCallback(
    (data: string) => {
      try {
        const id = JSON.parse(data)?.openCase;
        if (points.some((p) => p.id === id)) router.push(caseDetailHref(id));
      } catch {}
    },
    [points, router]
  );

  return (
    <SafeAreaView style={styles.container} testID="violations-map-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="violations-map-back">
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>{isStaff ? "Bản đồ sai phạm" : "Phản ánh của tôi"}</Text>
        <View style={{ width: 24 }} />
      </View>
      <Text style={styles.hint}>
        {isStaff
          ? `${points.length} chấm đỏ là vị trí bị báo cáo, đang xử lý. Vùng tím là nghi vấn AI từ flycam, cần xác minh.`
          : `${points.length} chấm đỏ là các vị trí bạn đã báo cáo và đang được xử lý.`}
      </Text>
      <View style={{ height: Math.min(380, height * 0.42) }}>
        <MapHtmlView html={html} onMessage={onMapMessage} />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        contentContainerStyle={{ padding: spacing.lg }}
        ListHeaderComponent={
          <View>
            {points.map((p) => (
              <View key={p.id} style={styles.card}>
                <View style={{ flex: 1 }}>
                  <TouchableOpacity testID={`case-point-${p.id}`} onPress={() => router.push(caseDetailHref(p.id))}>
                    <View style={styles.pointHead}>
                      <View style={styles.redDot} />
                      <Text style={styles.rule}>{p.code}</Text>
                      {p.simulated ? <Text style={styles.sim}>Giả lập</Text> : null}
                      {p.overdue ? <Text style={styles.late}>Quá hạn</Text> : null}
                    </View>
                    <Text style={styles.reason} numberOfLines={2}>
                      {p.title}
                    </Text>
                    <Text style={styles.meta}>
                      {p.status_label} · {formatDateTime(p.created_at)}
                    </Text>
                  </TouchableOpacity>
                  <PhotoStrip photos={pointPhotos(p)} />
                </View>
              </View>
            ))}
            {isStaff && items.length ? <Text style={styles.section}>NGHI VẤN AI TỪ FLYCAM</Text> : null}
          </View>
        }
        ListEmptyComponent={points.length ? null : <Text style={styles.empty}>Chưa có điểm sai phạm nào</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity
            testID={`violation-row-${item.id}`}
            style={styles.card}
            onPress={() =>
              router.push({ pathname: "/violation-detail", params: { id: item.id } } as unknown as Href)
            }
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.rule}>{RULE[item.rule_id] || item.rule_id}</Text>
              <Text style={styles.reason} numberOfLines={2}>
                {item.reason}
              </Text>
              <Text style={styles.meta}>
                Tờ {item.so_to || "—"} · Thửa {item.so_thua || "—"} · {item.loai_dat || ""}
                {item.area_m2 != null ? ` · ${item.area_m2} m²` : ""}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  title: { fontSize: 18, fontWeight: "800", color: colors.text },
  hint: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    color: colors.textMuted,
    fontSize: 12,
  },
  error: { color: colors.alert, paddingHorizontal: spacing.lg, marginTop: 8 },
  empty: { color: colors.textMuted, textAlign: "center", marginTop: 24 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pointHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  redDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: "#DC2626" },
  sim: { fontSize: 11, fontWeight: "700", color: "#B45309" },
  late: { fontSize: 11, fontWeight: "700", color: colors.alert },
  section: { fontSize: 11, fontWeight: "800", color: colors.textMuted, letterSpacing: 1, marginVertical: 8 },
  rule: { fontWeight: "800", color: colors.primary, fontSize: 12 },
  reason: { color: colors.text, marginTop: 4, fontSize: 14 },
  meta: { color: colors.textMuted, marginTop: 6, fontSize: 12 },
});
