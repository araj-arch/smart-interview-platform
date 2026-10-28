import { Line } from 'react-chartjs-2';
import type { ChartData, ChartOptions, Plugin } from 'chart.js';
import { formatDate, formatShortDate } from '../utils/format';

// Okabe-Ito colorblind-safe palette
export const OKABE_ITO = ['#0072B2', '#E69F00', '#009E73', '#CC79A7'];

export interface ProgressSeries {
  key: string;
  label: string;
  color?: string;
}

interface ProgressPoint {
  date: string;
  [key: string]: string | number;
}

interface ProgressLineChartProps {
  points: ProgressPoint[];
  series: ProgressSeries[];
  defaultHidden?: string[];
  labelColor?: string;
  gridColor?: string;
}

// Vertical crosshair drawn while the tooltip is active
const crosshair: Plugin<'line'> = {
  id: 'crosshair',
  afterDatasetsDraw(chart) {
    const active = chart.tooltip?.getActiveElements();
    if (!active || active.length === 0) return;
    const point = active[0];
    if (!point || point.index == null) return;

    const x = chart.scales.x.getPixelForTick(point.index);
    if (x == null || Number.isNaN(x)) return;

    const { left, right, top, bottom } = chart.chartArea;
    if (x < left || x > right) return;

    const { ctx } = chart;
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(148,163,184,0.8)';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  },
};

export function ProgressLineChart({
  points,
  series,
  defaultHidden = [],
  labelColor = '#6B7280',
  gridColor = 'rgba(124,58,237,0.10)',
}: ProgressLineChartProps) {
  const labels = points.map((p) => p.date);

  const datasets = series.map((s, i) => ({
    label: s.label,
    data: points.map((p) => Number(p[s.key]) || 0),
    borderColor: s.color || OKABE_ITO[i % OKABE_ITO.length],
    backgroundColor: s.color || OKABE_ITO[i % OKABE_ITO.length],
    fill: false,
    tension: 0.3,
    borderWidth: 3,
    pointRadius: 4,
    pointHoverRadius: 5,
    pointBorderWidth: 2,
    pointBackgroundColor: '#ffffff',
    hidden: defaultHidden.includes(s.key),
  }));

  const data: ChartData<'line'> = { labels, datasets };

  const options: ChartOptions<'line'> = {
    responsive: true,
    interaction: { mode: 'index', intersect: false },
    scales: {
      y: {
        min: 0,
        max: 100,
        grid: { color: gridColor },
        ticks: { color: labelColor, stepSize: 25 },
      },
      x: {
        grid: { color: gridColor },
        ticks: {
          color: labelColor,
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 8,
          callback: (value) => formatShortDate(String(value)),
        },
      },
    },
    plugins: {
      legend: {
        position: 'top',
        labels: {
          usePointStyle: true,
          pointStyle: 'line',
          boxWidth: 24,
          boxHeight: 3,
          padding: 14,
          color: labelColor,
          font: { weight: 600, size: 12 },
        },
      },
      tooltip: {
        mode: 'index',
        intersect: false,
        backgroundColor: 'rgba(17,24,39,0.95)',
        titleColor: '#F3F4F6',
        bodyColor: '#D1D5DB',
        borderColor: 'rgba(255,255,255,0.12)',
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
        titleFont: { weight: 600, size: 12 },
        displayColors: true,
        callbacks: {
          title: (items) => formatDate(items[0]?.label),
          label: (item) => {
            const label = item.dataset.label || '';
            return `${label}: ${Number(item.parsed.y).toFixed(0)}`;
          },
          labelPointStyle: () => ({ pointStyle: 'line', rotation: 0 }),
        },
      },
    },
  };

  return <Line data={data} options={options} plugins={[crosshair]} />;
}