import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdBreak, ChromelessPlayer, TypedSource } from 'theoplayer';
import { LiveReporter } from '../../src/integration/live/LiveReporter';
import { Constants, type VideoAnalytics } from '../../src/utils/ConvivaSdk';

type Listener = (event: any) => void;

class FakePlayer {
    duration = Infinity;
    currentTime = 100;
    paused = false;
    seekableEnd: number | undefined = 104;
    currentProgramDateTime: Date | null = null;
    latency: { currentLatency: number | undefined } = { currentLatency: undefined };
    ads: { currentAdBreak: AdBreak | null } = { currentAdBreak: null };
    private listeners: Record<string, Listener[]> = {};

    get seekable() {
        const end = this.seekableEnd;
        return {
            length: end === undefined ? 0 : 1,
            start: () => 0,
            end: () => end
        };
    }

    addEventListener(type: string, fn: Listener) {
        (this.listeners[type] ??= []).push(fn);
    }

    removeEventListener(type: string, fn: Listener) {
        this.listeners[type] = (this.listeners[type] ?? []).filter((l) => l !== fn);
    }

    dispatch(type: string) {
        (this.listeners[type] ?? []).forEach((fn) => fn({ type }));
    }

    listenerCount(): number {
        return Object.keys(this.listeners).reduce((count, type) => count + this.listeners[type].length, 0);
    }
}

describe('LiveReporter', () => {
    const now = Date.UTC(2026, 11, 3, 12, 0, 0);
    const hls: TypedSource = { src: 'stream.m3u8', type: 'application/x-mpegurl' };
    let player: FakePlayer;
    let videoAnalytics: VideoAnalytics;
    let reporter: LiveReporter | undefined;

    function createReporter(threshold = 10) {
        reporter = new LiveReporter(player as unknown as ChromelessPlayer, videoAnalytics, threshold, () => hls);
    }

    function liveEdgeReports(): boolean[] {
        return vi
            .mocked(videoAnalytics.reportPlaybackMetric)
            .mock.calls.filter(([key]) => key === Constants.Playback.IS_AT_LIVE_EDGE)
            .map(([, value]) => value as unknown as boolean);
    }

    function latencyReports(): number[] {
        return vi
            .mocked(videoAnalytics.reportPlaybackMetric)
            .mock.calls.filter(([key]) => key === Constants.Playback.LIVE_LATENCY)
            .map(([, value]) => value as unknown as number);
    }

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(now);
        player = new FakePlayer();
        videoAnalytics = { reportPlaybackMetric: vi.fn() } as unknown as VideoAnalytics;
    });

    afterEach(() => {
        reporter?.destroy();
        reporter = undefined;
        vi.useRealTimers();
    });

    describe('IS_AT_LIVE_EDGE', () => {
        it('reports the position at session start', () => {
            createReporter();
            expect(liveEdgeReports()).toEqual([true]);
        });

        it('reports once the stream is known to be live', () => {
            player.duration = NaN;
            player.seekableEnd = undefined;
            createReporter();
            expect(liveEdgeReports()).toEqual([]);

            player.duration = Infinity;
            player.seekableEnd = 104;
            player.dispatch('durationchange');
            expect(liveEdgeReports()).toEqual([true]);
        });

        it('reports false on pause and stays false during a seek while paused', () => {
            createReporter();
            player.paused = true;
            player.dispatch('pause');
            player.currentTime = 103;
            player.dispatch('seeked');
            expect(liveEdgeReports()).toEqual([true, false]);
        });

        it('re-evaluates the position when playing after a pause', () => {
            createReporter();
            player.paused = true;
            player.dispatch('pause');
            player.paused = false;
            player.dispatch('playing');
            expect(liveEdgeReports()).toEqual([true, false, true]);
        });

        it('stays false when resuming after a long pause', () => {
            createReporter();
            player.paused = true;
            player.dispatch('pause');
            player.seekableEnd = 160;
            player.paused = false;
            player.dispatch('playing');
            expect(liveEdgeReports()).toEqual([true, false]);
        });

        it('reports a seek back and a seek back to live', () => {
            createReporter();
            player.currentTime = 60;
            player.dispatch('seeked');
            player.currentTime = 103;
            player.dispatch('seeked');
            expect(liveEdgeReports()).toEqual([true, false, true]);
        });

        it('treats a seek within the threshold as being at the live edge', () => {
            createReporter();
            player.currentTime = 96;
            player.dispatch('seeked');
            expect(liveEdgeReports()).toEqual([true]);
        });

        it('does not change on a stall', () => {
            createReporter();
            player.seekableEnd = 140;
            player.dispatch('waiting');
            player.dispatch('playing');
            vi.advanceTimersByTime(30000);
            expect(liveEdgeReports()).toEqual([true]);
        });

        it('uses the configured threshold', () => {
            player.seekableEnd = 115;
            createReporter(18);
            expect(liveEdgeReports()).toEqual([true]);
        });

        it('reports nothing for VOD', () => {
            player.duration = 600;
            createReporter();
            player.dispatch('pause');
            expect(liveEdgeReports()).toEqual([]);
        });

        it('reports nothing during a client-side ad break', () => {
            player.ads.currentAdBreak = { integration: 'google-ima' } as AdBreak;
            createReporter();
            expect(liveEdgeReports()).toEqual([]);
        });

        it('keeps reporting during a server-guided ad break', () => {
            player.ads.currentAdBreak = { integration: 'theoads' } as AdBreak;
            createReporter();
            expect(liveEdgeReports()).toEqual([true]);
        });
    });

    describe('LIVE_LATENCY', () => {
        it('reports the latency every 5 seconds, also while paused', () => {
            player.currentProgramDateTime = new Date(now - 8000);
            player.latency.currentLatency = 8;
            createReporter();
            expect(latencyReports()).toEqual([]);

            vi.advanceTimersByTime(5000);
            player.paused = true;
            player.latency.currentLatency = 13;
            vi.advanceTimersByTime(5000);
            expect(latencyReports()).toEqual([8000, 13000]);
        });

        it('reports nothing without a program date time on HLS', () => {
            player.latency.currentLatency = 8;
            createReporter();
            vi.advanceTimersByTime(10000);
            expect(latencyReports()).toEqual([]);
        });

        it('reports nothing during a client-side ad break', () => {
            player.currentProgramDateTime = new Date(now - 8000);
            player.ads.currentAdBreak = { integration: 'google-ima' } as AdBreak;
            createReporter();
            vi.advanceTimersByTime(5000);
            expect(latencyReports()).toEqual([]);
        });

        it('stops reporting after destroy', () => {
            player.currentProgramDateTime = new Date(now - 8000);
            createReporter();
            reporter!.destroy();
            vi.advanceTimersByTime(10000);
            expect(latencyReports()).toEqual([]);
            expect(player.listenerCount()).toBe(0);
        });
    });
});
