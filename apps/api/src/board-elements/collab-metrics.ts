import { Logger } from '@nestjs/common';
import {
  monitorEventLoopDelay,
  performance,
  type IntervalHistogram,
} from 'node:perf_hooks';

interface DurationBucket {
  count: number;
  samples: number[];
}

const LOG_INTERVAL_MS = 30_000;
const MAX_SAMPLES_PER_BUCKET = 512;

function isMetricsEnabled(): boolean {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  return process.env.COLLAB_METRICS === '1';
}

function computeP95(samples: readonly number[]): number {
  if (samples.length === 0) {
    return 0;
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.floor(sorted.length * 0.95),
  );
  return Math.round((sorted[idx] ?? 0) * 100) / 100;
}

function pushSample(bucket: DurationBucket, durationMs: number): void {
  bucket.count += 1;
  if (bucket.samples.length < MAX_SAMPLES_PER_BUCKET) {
    bucket.samples.push(durationMs);
  }
}

class CollabMetricsCollector {
  private readonly logger = new Logger('CollabMetrics');
  private readonly applyOps: DurationBucket = { count: 0, samples: [] };
  private readonly presence: DurationBucket = { count: 0, samples: [] };
  private histogram: IntervalHistogram | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  private ensureStarted(): void {
    if (this.timer !== null) {
      return;
    }
    this.histogram = monitorEventLoopDelay({ resolution: 20 });
    this.histogram.enable();
    this.timer = setInterval(() => this.flushAndLog(), LOG_INTERVAL_MS);
    this.timer.unref?.();
  }

  public recordApplyOps(durationMs: number): void {
    if (!isMetricsEnabled()) {
      return;
    }
    this.ensureStarted();
    pushSample(this.applyOps, durationMs);
  }

  public recordPresence(durationMs: number): void {
    if (!isMetricsEnabled()) {
      return;
    }
    this.ensureStarted();
    pushSample(this.presence, durationMs);
  }

  public startTimer(): number {
    return isMetricsEnabled() ? performance.now() : 0;
  }

  private flushAndLog(): void {
    if (this.applyOps.count === 0 && this.presence.count === 0) {
      return;
    }
    const loopP95Ms = this.histogram
      ? Math.round((this.histogram.percentile(95) / 1e6) * 100) / 100
      : 0;
    this.logger.log(
      JSON.stringify({
        eventLoopP95Ms: loopP95Ms,
        applyOpsCount: this.applyOps.count,
        applyOpsP95Ms: computeP95(this.applyOps.samples),
        presenceCount: this.presence.count,
        presenceP95Ms: computeP95(this.presence.samples),
      }),
    );
    this.applyOps.count = 0;
    this.applyOps.samples.length = 0;
    this.presence.count = 0;
    this.presence.samples.length = 0;
    this.histogram?.reset();
  }
}

const collector = new CollabMetricsCollector();

export function startCollabMetricTimer(): number {
  return collector.startTimer();
}

export function recordApplyOpsMetric(startMs: number): void {
  if (startMs === 0) {
    return;
  }
  collector.recordApplyOps(performance.now() - startMs);
}

export function recordPresenceMetric(startMs: number): void {
  if (startMs === 0) {
    return;
  }
  collector.recordPresence(performance.now() - startMs);
}
