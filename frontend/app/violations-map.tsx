import { useCallback, useEffect, useMemo, useState } from "react";
import { View, StyleSheet, FlatList, TouchableOpacity, RefreshControl, useWindowDimensions } from "react-native";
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
import ScreenHeader from "../src/components/ScreenHeader";
import { Text } from "../src/components/Type";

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
  return <MapScreen />;
}

export function MapScreen({ tab = false }: { tab?: boolean }) {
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
    <SafeAreaView edges={["bottom"]} style={styles.container} testID="violations-map-screen">
      <ScreenHeader title={isStaff ? "Bản đồ sai phạm" : "Phản ánh của tôi"} back={!tab} backTestID="violations-map-back" />
      <View style={{ height: Math.max(280, height * 0.48) }}>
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
        contentContainerStyle={{ padding: spacing.md }}
        ListHeaderComponent={
          <View>
            <Text style={styles.hint}>
              {isStaff
                ? `${points.length} điểm đang xử lý. Chấm đỏ là vị trí bị báo cáo, vùng tím là nghi vấn AI cần xác minh.`
                : `${points.length} vị trí anh/chị đã báo, đang được xử lý.`}
            </Text>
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
            {isStaff && items.length ? <Text style={styles.section}>Nghi vấn AI từ flycam</Text> : null}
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
  title: { fontSize: 18, fontWeight: "700", color: colors.text },
  hint: { color: colors.textMuted, fontSize: 14, lineHeight: 21, marginBottom: 14 },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pointHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  redDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.dot },
  rule: { color: colors.textMuted, fontSize: 13 },
  sim: { fontSize: 13, color: colors.warning },
  late: { fontSize: 13, fontWeight: "600", color: colors.alert },
  reason: { color: colors.text, fontSize: 16, lineHeight: 23, fontWeight: "600", marginTop: 3 },
  meta: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 2 },
  error: { color: colors.alert, paddingHorizontal: spacing.lg, marginTop: 8 },
  empty: { color: colors.textMuted, textAlign: "center", marginTop: 24 },
  section: { fontSize: 16, fontWeight: "600", color: colors.text, marginVertical: 8 },
});
