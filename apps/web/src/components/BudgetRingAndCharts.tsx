'use client';

import type { DailyTrackerSummary, ProgressSeriesPoint } from '@fitnesstrek/shared';
import React from 'react';

export function WebCalorieBudgetRing({ summary }: { summary: DailyTrackerSummary }) {
  const effectiveBudget = Math.max(summary.goalKcal + summary.burnedKcal, 1);
  const progress = Math.min(1, Math.max(0, summary.eatenKcal / effectiveBudget));
  const size = 148;
  const strokeWidth = 12;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);
  const isOver = summary.remainingKcal < 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-8">
      <div className="relative flex items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={`Calorie budget ring: ${Math.round(summary.remainingKcal)} kcal remaining`}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#1E293B"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={isOver ? '#F87171' : '#10B981'}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        <div className="absolute text-center">
          <p className={`text-2xl font-extrabold ${isOver ? 'text-red-400' : 'text-slate-50'}`}>
            {Math.round(Math.abs(summary.remainingKcal))}
          </p>
          <p className="text-xs font-medium text-slate-400">{isOver ? 'kcal over' : 'kcal left'}</p>
        </div>
      </div>

      <div className="grid w-full flex-1 grid-cols-3 gap-3 text-center sm:text-left">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <p className="text-xs text-slate-400">Goal</p>
          <p className="text-base font-bold text-slate-100">{Math.round(summary.goalKcal)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <p className="text-xs text-slate-400">Eaten</p>
          <p className="text-base font-bold text-emerald-400">{Math.round(summary.eatenKcal)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <p className="text-xs text-slate-400">Burned</p>
          <p className="text-base font-bold text-sky-400">{Math.round(summary.burnedKcal)}</p>
        </div>
      </div>
    </div>
  );
}

export function WebMacroBars({ summary }: { summary: DailyTrackerSummary }) {
  const rows = [
    {
      label: 'Protein',
      actual: summary.proteinG,
      target: summary.macroTargets.proteinG,
      color: 'bg-sky-400',
    },
    {
      label: 'Carbs',
      actual: summary.carbsG,
      target: summary.macroTargets.carbsG,
      color: 'bg-amber-400',
    },
    {
      label: 'Fat',
      actual: summary.fatG,
      target: summary.macroTargets.fatG,
      color: 'bg-rose-400',
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {rows.map((row) => {
        const pct = Math.min(100, Math.round((row.actual / Math.max(row.target, 1)) * 100));
        return (
          <div key={row.label} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-200">{row.label}</span>
              <span className="text-slate-400">
                {row.actual}g / {row.target}g
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function WebProgressCharts({ points }: { points: ProgressSeriesPoint[] }) {
  const recent = points.slice(-10);
  const weightPoints = recent
    .map((pt, idx) => ({ pt, idx }))
    .filter(
      (entry): entry is { pt: ProgressSeriesPoint & { avgWeightKg: number }; idx: number } =>
        entry.pt.avgWeightKg !== null,
    );

  const weights = weightPoints.map((w) => w.pt.avgWeightKg);
  const minW = weights.length > 0 ? Math.min(...weights) - 0.5 : 65;
  const maxW = weights.length > 0 ? Math.max(...weights) + 0.5 : 85;
  const spanW = Math.max(maxW - minW, 1);

  const width = 320;
  const height = 110;
  const padX = 16;
  const padY = 14;

  const polylinePoints = weightPoints
    .map(({ pt, idx }) => {
      const x =
        recent.length <= 1
          ? width / 2
          : padX + (idx / Math.max(recent.length - 1, 1)) * (width - padX * 2);
      const y = height - padY - ((pt.avgWeightKg - minW) / spanW) * (height - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const maxKcal = Math.max(...recent.map((p) => p.eatenKcal), 1200);
  const maxWater = Math.max(...recent.map((p) => p.waterMl), 2000);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <h3 className="text-sm font-bold text-slate-100">Weight Trend (kg)</h3>
        {weightPoints.length === 0 ? (
          <p className="mt-4 text-xs text-slate-400">No weight entries in this period yet.</p>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="mt-3 w-full"
            role="img"
            aria-label="Weight trend chart"
          >
            <polyline
              fill="none"
              stroke="#10B981"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />
            {weightPoints.map(({ pt, idx }) => {
              const x =
                recent.length <= 1
                  ? width / 2
                  : padX + (idx / Math.max(recent.length - 1, 1)) * (width - padX * 2);
              const y = height - padY - ((pt.avgWeightKg - minW) / spanW) * (height - padY * 2);
              return <circle key={pt.bucketDate} cx={x} cy={y} r="3.5" fill="#34D399" />;
            })}
          </svg>
        )}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <h3 className="text-sm font-bold text-slate-100">Calories Intake</h3>
        <div
          className="mt-3 flex h-28 items-end gap-1.5"
          role="img"
          aria-label="Daily calorie intake bars"
        >
          {recent.map((p) => {
            const pct = Math.max(4, Math.round((p.eatenKcal / maxKcal) * 100));
            return (
              <div key={p.bucketDate} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex h-20 w-full items-end">
                  <div
                    className="w-full rounded-t bg-emerald-400"
                    style={{ height: `${pct}%` }}
                    title={`${p.label}: ${Math.round(p.eatenKcal)} kcal`}
                  />
                </div>
                <span className="text-[10px] text-slate-400">{p.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <h3 className="text-sm font-bold text-slate-100">Water Intake (ml)</h3>
        <div
          className="mt-3 flex h-28 items-end gap-1.5"
          role="img"
          aria-label="Daily water intake bars"
        >
          {recent.map((p) => {
            const pct = Math.max(4, Math.round((p.waterMl / maxWater) * 100));
            return (
              <div key={p.bucketDate} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex h-20 w-full items-end">
                  <div
                    className="w-full rounded-t bg-sky-400"
                    style={{ height: `${pct}%` }}
                    title={`${p.label}: ${p.waterMl} ml`}
                  />
                </div>
                <span className="text-[10px] text-slate-400">{p.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
