import { kgToLb, mlToFlOz, type ProgressSeriesPoint, type Units } from '@fitnesstrek/shared';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect } from 'react-native-svg';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

const CHART_WIDTH = 300;
const CHART_HEIGHT = 120;
const PAD_X = 12;
const PAD_Y = 14;

function renderAxisLabels(points: readonly ProgressSeriesPoint[]) {
  if (points.length === 0) {
    return null;
  }
  const first = points[0]?.label ?? '';
  const middle = points[Math.floor(points.length / 2)]?.label ?? '';
  const last = points[points.length - 1]?.label ?? '';
  return (
    <View style={styles.axisRow}>
      <Text style={styles.axisText}>{first}</Text>
      {points.length > 2 && <Text style={styles.axisText}>{middle}</Text>}
      <Text style={styles.axisText}>{last}</Text>
    </View>
  );
}

export function WeightTrendChart({
  series,
  units,
}: {
  series: readonly ProgressSeriesPoint[];
  units: Units;
}) {
  const isImperial = units === 'imperial';
  const unitLabel = isImperial ? 'lb' : 'kg';

  const validPoints = series
    .map((pt, index) => ({
      index,
      label: pt.label,
      value:
        pt.avgWeightKg !== null
          ? Number((isImperial ? kgToLb(pt.avgWeightKg) : pt.avgWeightKg).toFixed(1))
          : null,
    }))
    .filter((pt): pt is { index: number; label: string; value: number } => pt.value !== null);

  if (validPoints.length === 0) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="subtitle">Weight Trend</ThemedText>
        <Text style={styles.emptyText}>No weight entries recorded in this period.</Text>
      </ThemedView>
    );
  }

  const values = validPoints.map((p) => p.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(0.5, maxVal - minVal);
  const latest = validPoints[validPoints.length - 1]?.value ?? minVal;

  const innerW = CHART_WIDTH - PAD_X * 2;
  const innerH = CHART_HEIGHT - PAD_Y * 2;
  const maxIdx = Math.max(1, series.length - 1);

  const coords = validPoints.map((pt) => {
    const x = validPoints.length === 1 ? CHART_WIDTH / 2 : PAD_X + (pt.index / maxIdx) * innerW;
    const y = PAD_Y + innerH - ((pt.value - minVal) / span) * innerH;
    return { x, y };
  });

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.chartHeader}>
        <ThemedText type="subtitle">Weight Trend</ThemedText>
        <Text style={styles.metricReadout} accessibilityLabel="Latest weight chart value">
          Latest: {latest.toFixed(1)} {unitLabel}
        </Text>
      </View>

      <Svg width="100%" height={CHART_HEIGHT} viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}>
        <Line
          x1={PAD_X}
          y1={CHART_HEIGHT - PAD_Y}
          x2={CHART_WIDTH - PAD_X}
          y2={CHART_HEIGHT - PAD_Y}
          stroke="#1E293B"
          strokeWidth={1}
        />
        {coords.length > 1 && (
          <Polyline fill="none" stroke="#10B981" strokeWidth={2.5} points={polylinePoints} />
        )}
        {coords.map((pt, idx) => (
          <Circle key={idx} cx={pt.x} cy={pt.y} r={3.5} fill="#34D399" />
        ))}
      </Svg>

      {renderAxisLabels(series)}
      <Text style={styles.rangeFooter}>
        Min: {minVal.toFixed(1)} {unitLabel} • Max: {maxVal.toFixed(1)} {unitLabel}
      </Text>
    </ThemedView>
  );
}

export function CalorieMacrosChart({ series }: { series: readonly ProgressSeriesPoint[] }) {
  const hasData = series.some((pt) => pt.eatenKcal > 0);
  if (!hasData) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="subtitle">Calorie Intake (Stacked Macros)</ThemedText>
        <Text style={styles.emptyText}>No meals logged in this period.</Text>
      </ThemedView>
    );
  }

  const maxKcal = Math.max(
    1,
    ...series.map((pt) => Math.max(pt.eatenKcal, pt.carbsKcal + pt.proteinKcal + pt.fatKcal)),
  );
  const nonZero = series.filter((pt) => pt.eatenKcal > 0);
  const avgKcal = Math.round(
    nonZero.reduce((sum, pt) => sum + pt.eatenKcal, 0) / Math.max(1, nonZero.length),
  );

  const innerW = CHART_WIDTH - PAD_X * 2;
  const innerH = CHART_HEIGHT - PAD_Y * 2;
  const slotW = innerW / Math.max(1, series.length);
  const barW = Math.max(6, Math.min(18, slotW * 0.68));

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.chartHeader}>
        <ThemedText type="subtitle">Calorie Intake</ThemedText>
        <Text style={styles.metricReadout} accessibilityLabel="Average calorie intake">
          Avg: {avgKcal} kcal
        </Text>
      </View>

      <Svg width="100%" height={CHART_HEIGHT} viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}>
        <Line
          x1={PAD_X}
          y1={CHART_HEIGHT - PAD_Y}
          x2={CHART_WIDTH - PAD_X}
          y2={CHART_HEIGHT - PAD_Y}
          stroke="#1E293B"
          strokeWidth={1}
        />
        {series.map((pt, idx) => {
          const x = PAD_X + idx * slotW + (slotW - barW) / 2;
          const baseBottom = CHART_HEIGHT - PAD_Y;
          const carbsH = (pt.carbsKcal / maxKcal) * innerH;
          const proteinH = (pt.proteinKcal / maxKcal) * innerH;
          const fatH = (pt.fatKcal / maxKcal) * innerH;

          return (
            <React.Fragment key={pt.bucketDate}>
              {carbsH > 0 && (
                <Rect x={x} y={baseBottom - carbsH} width={barW} height={carbsH} fill="#38BDF8" />
              )}
              {proteinH > 0 && (
                <Rect
                  x={x}
                  y={baseBottom - carbsH - proteinH}
                  width={barW}
                  height={proteinH}
                  fill="#10B981"
                />
              )}
              {fatH > 0 && (
                <Rect
                  x={x}
                  y={baseBottom - carbsH - proteinH - fatH}
                  width={barW}
                  height={fatH}
                  fill="#F59E0B"
                />
              )}
            </React.Fragment>
          );
        })}
      </Svg>

      {renderAxisLabels(series)}

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: '#38BDF8' }]} />
          <Text style={styles.legendText}>Carbs</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
          <Text style={styles.legendText}>Protein</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: '#F59E0B' }]} />
          <Text style={styles.legendText}>Fat</Text>
        </View>
      </View>
    </ThemedView>
  );
}

export function MetricBarChart({
  title,
  emptyLabel,
  series,
  color,
  unitSuffix,
  readoutLabel,
  getValue,
}: {
  title: string;
  emptyLabel: string;
  series: readonly ProgressSeriesPoint[];
  color: string;
  unitSuffix: string;
  readoutLabel: string;
  getValue: (pt: ProgressSeriesPoint) => number;
}) {
  const values = series.map(getValue);
  const total = values.reduce((sum, v) => sum + v, 0);

  if (total <= 0) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="subtitle">{title}</ThemedText>
        <Text style={styles.emptyText}>{emptyLabel}</Text>
      </ThemedView>
    );
  }

  const maxVal = Math.max(1, ...values);
  const innerW = CHART_WIDTH - PAD_X * 2;
  const innerH = CHART_HEIGHT - PAD_Y * 2;
  const slotW = innerW / Math.max(1, series.length);
  const barW = Math.max(6, Math.min(18, slotW * 0.68));

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.chartHeader}>
        <ThemedText type="subtitle">{title}</ThemedText>
        <Text style={[styles.metricReadout, { color }]} accessibilityLabel={readoutLabel}>
          Total: {Math.round(total).toLocaleString()} {unitSuffix}
        </Text>
      </View>

      <Svg width="100%" height={CHART_HEIGHT} viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}>
        <Line
          x1={PAD_X}
          y1={CHART_HEIGHT - PAD_Y}
          x2={CHART_WIDTH - PAD_X}
          y2={CHART_HEIGHT - PAD_Y}
          stroke="#1E293B"
          strokeWidth={1}
        />
        {series.map((pt, idx) => {
          const val = values[idx] ?? 0;
          if (val <= 0) {
            return null;
          }
          const barH = (val / maxVal) * innerH;
          const x = PAD_X + idx * slotW + (slotW - barW) / 2;
          return (
            <Rect
              key={pt.bucketDate}
              x={x}
              y={CHART_HEIGHT - PAD_Y - barH}
              width={barW}
              height={barH}
              rx={2}
              fill={color}
            />
          );
        })}
      </Svg>

      {renderAxisLabels(series)}
    </ThemedView>
  );
}

export function WaterIntakeChart({
  series,
  units,
}: {
  series: readonly ProgressSeriesPoint[];
  units: Units;
}) {
  const isImperial = units === 'imperial';
  return (
    <MetricBarChart
      title="Water Intake"
      emptyLabel="No water logged in this period."
      series={series}
      color="#06B6D4"
      unitSuffix={isImperial ? 'fl oz' : 'ml'}
      readoutLabel="Total water intake"
      getValue={(pt) => (isImperial ? Math.round(mlToFlOz(pt.waterMl)) : pt.waterMl)}
    />
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 16, gap: 10 },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  metricReadout: { color: '#10B981', fontSize: 13, fontWeight: '700' },
  emptyText: { color: '#94A3B8', fontSize: 13 },
  axisRow: { flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { color: '#64748B', fontSize: 11 },
  rangeFooter: { color: '#94A3B8', fontSize: 11 },
  legendRow: { flexDirection: 'row', gap: 14, marginTop: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { color: '#CBD5E1', fontSize: 11, fontWeight: '600' },
});
