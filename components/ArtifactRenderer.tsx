"use client";

import dynamic from 'next/dynamic';
import { useSyncExternalStore } from 'react';
import TableArtifact from './TableArtifact';

function subscribeToTheme(change: () => void) {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

function useDarkTheme() {
  return useSyncExternalStore(
    subscribeToTheme,
    () => document.documentElement.classList.contains('dark'),
    () => false,
  );
}

function themedTitle(
  title: Record<string, unknown> | string | undefined,
  color: string,
) {
  if (!title) return title;
  if (typeof title === 'string') return { text: title, font: { color } };
  const font = typeof title.font === 'object' && title.font !== null
    ? title.font as Record<string, unknown>
    : {};
  return { ...title, font: { ...font, color } };
}

function themedAxis(axis: unknown, isDark: boolean) {
  const value = typeof axis === 'object' && axis !== null
    ? axis as Record<string, unknown>
    : {};
  if (!isDark) return value;
  const tickfont = typeof value.tickfont === 'object' && value.tickfont !== null
    ? value.tickfont as Record<string, unknown>
    : {};
  return {
    ...value,
    color: '#d1d5db',
    gridcolor: '#374151',
    linecolor: '#6b7280',
    zerolinecolor: '#6b7280',
    tickfont: { ...tickfont, color: '#d1d5db' },
    title: themedTitle(value.title as Record<string, unknown> | string | undefined, '#e5e7eb'),
  };
}

function applyPlotTheme(sourceLayout: Record<string, unknown>, isDark: boolean) {
  const layout: Record<string, unknown> = {
    ...sourceLayout,
    autosize: true,
    width: undefined,
    margin: {
      t: 30,
      r: 12,
      b: 48,
      l: 36,
      ...(typeof sourceLayout.margin === 'object' && sourceLayout.margin !== null
        ? sourceLayout.margin as Record<string, unknown>
        : {}),
    },
  };
  if (!isDark) return layout;

  const font = typeof sourceLayout.font === 'object' && sourceLayout.font !== null
    ? sourceLayout.font as Record<string, unknown>
    : {};
  const legend = typeof sourceLayout.legend === 'object' && sourceLayout.legend !== null
    ? sourceLayout.legend as Record<string, unknown>
    : {};
  const legendFont = typeof legend.font === 'object' && legend.font !== null
    ? legend.font as Record<string, unknown>
    : {};
  const hoverlabel = typeof sourceLayout.hoverlabel === 'object' && sourceLayout.hoverlabel !== null
    ? sourceLayout.hoverlabel as Record<string, unknown>
    : {};
  const hoverfont = typeof hoverlabel.font === 'object' && hoverlabel.font !== null
    ? hoverlabel.font as Record<string, unknown>
    : {};
  for (const key of Object.keys(sourceLayout)) {
    if (/^(?:x|y)axis\d*$/.test(key)) layout[key] = themedAxis(sourceLayout[key], true);
  }

  return {
    ...layout,
    template: 'plotly_dark',
    paper_bgcolor: '#111827',
    plot_bgcolor: '#111827',
    colorway: sourceLayout.colorway ?? ['#60a5fa', '#34d399', '#fbbf24', '#fb7185', '#a78bfa', '#22d3ee'],
    font: { ...font, color: '#e5e7eb' },
    title: themedTitle(sourceLayout.title as Record<string, unknown> | string | undefined, '#f3f4f6'),
    legend: {
      ...legend,
      bgcolor: 'rgba(17, 24, 39, 0.92)',
      bordercolor: '#4b5563',
      font: { ...legendFont, color: '#e5e7eb' },
    },
    hoverlabel: {
      ...hoverlabel,
      bgcolor: '#1f2937',
      bordercolor: '#4b5563',
      font: { ...hoverfont, color: '#f9fafb' },
    },
  };
}

// Plotly must run client-side; disable SSR
// Explicit generic loosens prop typing so TS doesn't complain about Plot props
const Plot = dynamic<any>(() => import('react-plotly.js'), { ssr: false, loading: () => (
  <div className="rounded border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">Loading chart…</div>
)});

function PlotlyGraph({ figure, style, responsive, config }: { figure: any; style?: Record<string, any>; responsive?: boolean; config?: any }) {
  const isDark = useDarkTheme();
  const data = figure?.data ?? [];
  const sourceLayout = figure?.layout ?? { autosize: true, margin: { t: 30, r: 10, b: 40, l: 40 } };
  const layout = applyPlotTheme(sourceLayout, isDark);
  const finalConfig = {
    displayModeBar: true,
    responsive: true,
    ...(figure?.config ?? {}),
    ...(config ?? {}),
  };
  const defaultHeight = (typeof layout?.height === 'number' && layout.height > 0) ? layout.height : 420;
  return (
    <div className="artifact-plot-wrapper w-full max-w-full overflow-hidden rounded border border-blue-200 bg-white dark:border-gray-700 dark:bg-gray-900">
      {/* @ts-ignore - react-plotly.js types */}
      <Plot
        data={data}
        layout={layout}
        config={finalConfig}
        style={{ width: '100%', maxWidth: '100%', height: defaultHeight, ...(style || {}) }}
        useResizeHandler={responsive ?? true}
      />
    </div>
  );
}

export default function ArtifactRenderer({
  artifact,
}: {
  artifact: Record<string, unknown>;
}) {
  const type = (artifact?.['type'] as string) || '';

  // Graphs (Plotly)
  if (type === 'graph') {
    const renderer = (artifact['renderer'] as string) || '';
    if (renderer === 'plotly') {
      const format = (artifact['format'] as string) || 'json';
      if (format === 'json') {
        // Support multiple shapes:
        // 1) data is a JSON string of {data, layout, config}
        // 2) data is an object {data, layout, config}
        // 3) data is an object { props: { figure: string|object, responsive?: bool, config?: object, style?: object } }
        const raw = artifact['data'];
        let figure: any = undefined;
        let responsive: boolean | undefined;
        let configOverride: any | undefined;
        let style: Record<string, any> | undefined;

        if (typeof raw === 'string') {
          try { figure = JSON.parse(raw); } catch { /* ignore */ }
        } else if (raw && typeof raw === 'object') {
          const rawObject = raw as Record<string, any>;
          const maybeProps = rawObject.props;
          if (maybeProps && typeof maybeProps === 'object') {
            const f = (maybeProps as any).figure;
            if (typeof f === 'string') {
              try { figure = JSON.parse(f); } catch { /* ignore */ }
            } else if (f && typeof f === 'object') {
              figure = f;
            }
            responsive = (maybeProps as any).responsive ?? true;
            configOverride = (maybeProps as any).config;
            style = (maybeProps as any).style;
          } else if (Array.isArray(rawObject.data)) {
            figure = rawObject;
          }
        }
        if (figure) return <PlotlyGraph figure={figure} responsive={responsive} config={configOverride} style={style} />;
      }
      if (
        format !== 'json' ||
        typeof artifact['html'] === 'string' ||
        typeof artifact['url'] === 'string'
      ) {
        return (
          <p role="alert" className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            HTML and hosted chart artifacts are not supported for security reasons. Generate a JSON chart instead.
          </p>
        );
      }
      // Otherwise fallback to JSON
    }
  }

  if (type === 'table') return <TableArtifact artifact={artifact} />;

  // Default: show expandable JSON for unknown artifact shapes
  return (
    <details className="rounded border border-blue-200 bg-blue-50 px-3 py-2 text-xs dark:border-blue-800 dark:bg-blue-950/60" open>
      <summary className="cursor-pointer font-medium text-blue-700 select-none dark:text-blue-300">
        📊 UI block
      </summary>
      <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap break-all text-blue-900 dark:text-blue-200">{JSON.stringify(artifact, null, 2)}</pre>
    </details>
  );
}
