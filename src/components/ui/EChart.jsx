import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as echarts from 'echarts/core';
import { LineChart, BarChart, PieChart } from 'echarts/charts';
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  MarkLineComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { cn } from '../../lib/cn';

echarts.use([
  LineChart,
  BarChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

/**
 * Returns institutional chart styling tokens aligned with src/index.css variables.
 * @param {boolean} isDark
 * @param {string} [accentColor]
 */
export function getChartThemeTokens(isDark = false, accentColor) {
  const defaultAccent = isDark ? '#14B8A6' : '#0F766E';
  const accent = accentColor || defaultAccent;

  const bg = isDark ? '#09090B' : '#FAFAFA';
  const surface = isDark ? '#111113' : '#FFFFFF';
  const surfaceSubtle = isDark ? '#18181B' : '#F4F4F5';
  const border = isDark ? '#27272A' : '#E4E4E7';
  const borderStrong = isDark ? '#3F3F46' : '#D4D4D8';
  const fg = isDark ? '#FAFAFA' : '#09090B';
  const fgMuted = isDark ? '#A1A1AA' : '#52525B';
  const fgSubtle = '#71717A';
  const accentSoft = isDark ? '#042F2E' : '#F0FDFA';

  const palette = isDark
    ? [accent, '#60A5FA', '#94A3B8', '#F59E0B', '#A78BFA']
    : [accent, '#1E40AF', '#64748B', '#B45309', '#7C3AED'];

  const fontFamily = '"Inter", system-ui, sans-serif';
  const monoFontFamily = '"JetBrains Mono", ui-monospace, monospace';

  return {
    isDark,
    accent,
    accentSoft,
    bg,
    surface,
    surfaceSubtle,
    border,
    borderStrong,
    fg,
    fgMuted,
    fgSubtle,
    gridLine: border,
    axisLine: border,
    axisLabel: fgMuted,
    tooltipBg: surface,
    tooltipBorder: border,
    tooltipText: fg,
    fontFamily,
    monoFontFamily,
    palette,
    textStyle: {
      fontFamily,
      color: fgMuted,
      fontSize: 12,
    },
    tooltip: {
      backgroundColor: surface,
      borderColor: border,
      borderWidth: 1,
      padding: [8, 12],
      textStyle: {
        color: fg,
        fontFamily,
        fontSize: 12,
      },
      extraCssText:
        'border-radius: 8px; box-shadow: 0 4px 16px -2px rgba(9, 9, 11, 0.12), 0 1px 3px 0 rgba(9, 9, 11, 0.06);',
    },
    splitLine: {
      show: true,
      lineStyle: {
        color: border,
        width: 1,
        type: 'solid',
      },
    },
    axisLineStyle: {
      show: true,
      lineStyle: {
        color: border,
        width: 1,
      },
    },
    axisLabelStyle: {
      color: fgMuted,
      fontFamily: monoFontFamily,
      fontSize: 11,
    },
    legendTextStyle: {
      color: fgMuted,
      fontFamily,
      fontSize: 11,
    },
  };
}

export const EChart = forwardRef(function EChart(
  { option, className, style, onChartClick, theme },
  ref
) {
  const containerRef = useRef(null);
  const instanceRef = useRef(null);
  const onChartClickRef = useRef(onChartClick);

  useEffect(() => {
    onChartClickRef.current = onChartClick;
  }, [onChartClick]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const existing = echarts.getInstanceByDom(el);
    if (existing && !existing.isDisposed()) {
      existing.dispose();
    }

    const chart = echarts.init(el, theme || undefined, { renderer: 'canvas' });
    instanceRef.current = chart;

    const handleClick = (params) => {
      if (typeof onChartClickRef.current === 'function') {
        onChartClickRef.current(params);
      }
    };
    chart.on('click', handleClick);

    let frameId = null;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (frameId !== null) cancelAnimationFrame(frameId);
            frameId = requestAnimationFrame(() => {
              if (instanceRef.current && !instanceRef.current.isDisposed()) {
                instanceRef.current.resize();
              }
            });
          })
        : null;

    if (resizeObserver) {
      resizeObserver.observe(el);
    }

    return () => {
      if (frameId !== null) cancelAnimationFrame(frameId);
      if (resizeObserver) resizeObserver.disconnect();
      chart.off('click', handleClick);
      if (!chart.isDisposed()) {
        chart.dispose();
      }
      if (instanceRef.current === chart) {
        instanceRef.current = null;
      }
    };
  }, [theme]);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart || chart.isDisposed() || !option) return;
    chart.setOption(option, { notMerge: true, lazyUpdate: false });
  }, [option, theme]);

  useImperativeHandle(
    ref,
    () => ({
      getDataURL(opts = {}) {
        const chart = instanceRef.current;
        if (!chart || chart.isDisposed()) return null;
        return chart.getDataURL({
          type: 'png',
          pixelRatio: 2,
          backgroundColor: '#FFFFFF',
          ...opts,
        });
      },
      getInstance() {
        const chart = instanceRef.current;
        return chart && !chart.isDisposed() ? chart : null;
      },
      resize() {
        const chart = instanceRef.current;
        if (chart && !chart.isDisposed()) {
          chart.resize();
        }
      },
    }),
    []
  );

  return (
    <div
      ref={containerRef}
      className={cn('h-full w-full', className)}
      style={style}
    />
  );
});

export default EChart;
