// Chart — a simple line chart (readings) or bar chart (daily totals),
// drawn with react-native-svg. Blood pressure shows two lines (top and
// bottom numbers). Highest and lowest values are labelled on the left.

import { useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { AppText } from '../../components/AppText';
import { colors, space } from '../../design/tokens';
import { Series } from './series';

const HEIGHT = 180;
const PAD = { top: 12, bottom: 22, left: 40, right: 10 };
const SECOND_LINE = '#5B7DB1'; // diastolic line

type Props = { series: Series; decimals: number };

export function Chart({ series, decimals }: Props) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const { points, xMin, xMax, bars } = series;
  if (!points.length) {
    return (
      <View style={[styles.empty]}>
        <AppText variant="small" color={colors.inkMuted}>No entries in this period.</AppText>
      </View>
    );
  }

  const values = points.flatMap((p) => (p.y2 !== undefined ? [p.y, p.y2] : [p.y]));
  let lo = bars ? 0 : Math.min(...values);
  let hi = Math.max(...values);
  if (hi === lo) {
    hi += 1;
    lo = bars ? 0 : lo - 1;
  }
  const spread = hi - lo;
  if (!bars) {
    lo -= spread * 0.1;
    hi += spread * 0.1;
  }

  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const span = Math.max(1, xMax - xMin);
  const sx = (x: number) => PAD.left + ((x - xMin) / span) * plotW;
  const sy = (y: number) => PAD.top + (1 - (y - lo) / (hi - lo)) * plotH;
  const fmt = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: decimals });

  const barW = Math.max(3, Math.min(22, (plotW / (span + 1)) * 0.6));
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <View onLayout={onLayout} style={{ height: HEIGHT }}>
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          {/* guide lines */}
          {[0, 0.5, 1].map((f) => {
            const y = PAD.top + f * plotH;
            return (
              <Line key={f} x1={PAD.left} x2={width - PAD.right} y1={y} y2={y} stroke={colors.border} strokeWidth={1} />
            );
          })}
          <SvgText x={PAD.left - 6} y={PAD.top + 4} fontSize={10} fill={colors.inkMuted} textAnchor="end">
            {fmt(hi)}
          </SvgText>
          <SvgText x={PAD.left - 6} y={PAD.top + plotH} fontSize={10} fill={colors.inkMuted} textAnchor="end">
            {fmt(lo)}
          </SvgText>

          {bars
            ? points.map((p, i) => (
                <Rect
                  key={i}
                  x={sx(p.x) - barW / 2}
                  y={sy(p.y)}
                  width={barW}
                  height={Math.max(1, PAD.top + plotH - sy(p.y))}
                  rx={3}
                  fill={colors.accent}
                />
              ))
            : null}

          {!bars ? (
            <>
              {points.length > 1 ? (
                <Polyline
                  points={points.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')}
                  fill="none"
                  stroke={colors.accent}
                  strokeWidth={2}
                />
              ) : null}
              {points.map((p, i) => (
                <Circle key={`a${i}`} cx={sx(p.x)} cy={sy(p.y)} r={3.5} fill={colors.accent} />
              ))}
              {points.some((p) => p.y2 !== undefined) ? (
                <>
                  {points.length > 1 ? (
                    <Polyline
                      points={points.map((p) => `${sx(p.x)},${sy(p.y2 ?? p.y)}`).join(' ')}
                      fill="none"
                      stroke={SECOND_LINE}
                      strokeWidth={2}
                    />
                  ) : null}
                  {points.map((p, i) => (
                    <Circle key={`b${i}`} cx={sx(p.x)} cy={sy(p.y2 ?? p.y)} r={3.5} fill={SECOND_LINE} />
                  ))}
                </>
              ) : null}
            </>
          ) : null}

          <SvgText x={sx(first.x)} y={HEIGHT - 6} fontSize={10} fill={colors.inkMuted} textAnchor="start">
            {first.label}
          </SvgText>
          {last !== first ? (
            <SvgText x={Math.min(sx(last.x), width - PAD.right)} y={HEIGHT - 6} fontSize={10} fill={colors.inkMuted} textAnchor="end">
              {last.label}
            </SvgText>
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
}

export function ChartLegend() {
  return (
    <View style={styles.legend}>
      <View style={styles.legendItem}>
        <View style={[styles.dot, { backgroundColor: colors.accent }]} />
        <AppText variant="caption" color={colors.inkMuted}>Top (systolic)</AppText>
      </View>
      <View style={styles.legendItem}>
        <View style={[styles.dot, { backgroundColor: SECOND_LINE }]} />
        <AppText variant="caption" color={colors.inkMuted}>Bottom (diastolic)</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { height: 120, alignItems: 'center', justifyContent: 'center' },
  legend: { flexDirection: 'row', gap: space.lg },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
