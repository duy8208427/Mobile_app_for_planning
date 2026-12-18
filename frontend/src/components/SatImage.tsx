import type { ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";
import { colors } from "../theme";
import { Text } from "./Type";

const ZOOM = 18;
const TILE = 256;

/** Satellite map tiles laid out so that the point sits in the middle of the parent box. */
export function SatTiles({ lat, lon }: { lat: number; lon: number }) {
  const n = 2 ** ZOOM;
  const rad = (lat * Math.PI) / 180;
  const x = ((lon + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  const tiles = [];
  for (let ty = Math.floor(y) - 1; ty <= Math.floor(y) + 1; ty++) {
    for (let tx = Math.floor(x) - 2; tx <= Math.floor(x) + 2; tx++) {
      tiles.push(
        <Image
          key={`${tx}-${ty}`}
          source={{ uri: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${ZOOM}/${ty}/${tx}` }}
          style={{ position: "absolute", width: TILE + 1, height: TILE + 1, left: Math.round((tx - x) * TILE), top: Math.round((ty - y) * TILE) }}
        />
      );
    }
  }
  return <View style={styles.centre}>{tiles}</View>;
}

/** Still satellite picture centred on a point, with the red dot of the report. */
export default function SatImage({ lat, lon, height = 168, children }: {
  lat: number;
  lon: number;
  height?: number;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.wrap, { height }]} accessibilityLabel="Ảnh vệ tinh tại vị trí">
      <SatTiles lat={lat} lon={lon} />
      <View style={styles.halo}>
        <View style={styles.dot} />
      </View>
      <Text style={styles.credit}>Ảnh vệ tinh: Esri, Maxar</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 14, overflow: "hidden", backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  centre: { position: "absolute", left: "50%", top: "50%", width: 0, height: 0 },
  halo: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(224,40,28,0.32)",
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 3, borderColor: "#fff", backgroundColor: colors.dot },
  credit: {
    position: "absolute",
    right: 6,
    bottom: 6,
    fontSize: 11,
    color: colors.text,
    backgroundColor: "rgba(255,255,255,0.9)",
    paddingHorizontal: 6,
    borderRadius: 4,
    overflow: "hidden",
  },
});
