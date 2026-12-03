import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChromelessPlayer, Interstitial, TypedSource } from 'theoplayer';
import {
    calculateIsAtLiveEdge,
    calculateLiveEdgeThreshold,
    calculateLiveLatency,
    DEFAULT_LIVE_EDGE_THRESHOLD,
    isPastInterstitial,
    supportsLiveMetrics
} from '../../src/utils/Utils';

function interstitial(startTime: number, duration: number | undefined): Interstitial {
    return { startTime, duration } as Interstitial;
}

describe('isPastInterstitial', () => {
    it('is false for a break which has not been reached yet', () => {
        expect(isPastInterstitial(interstitial(60, 30), 10)).toBe(false);
    });

    it('is false for the break currently being entered', () => {
        expect(isPastInterstitial(interstitial(60, 30), 60)).toBe(false);
    });

    it('is true for a break which lies entirely behind the current time', () => {
        expect(isPastInterstitial(interstitial(60, 30), 120)).toBe(true);
    });

    it('is false for a post-roll', () => {
        expect(isPastInterstitial(interstitial(-1, 30), 120)).toBe(false);
        expect(isPastInterstitial(interstitial(Infinity, 30), 120)).toBe(false);
    });
});

interface FakePlayerOptions {
    duration?: number;
    currentTime?: number;
    paused?: boolean;
    seekableEnd?: number;
    programDateTime?: Date | null;
    currentLatency?: number;
}

function fakePlayer({
    duration = Infinity,
    currentTime = 100,
    paused = false,
    seekableEnd,
    programDateTime = null,
    currentLatency
}: FakePlayerOptions = {}): ChromelessPlayer {
    const ranges = seekableEnd === undefined ? [] : [[0, seekableEnd]];
    return {
        duration,
        currentTime,
        paused,
        seekable: {
            length: ranges.length,
            start: (index: number) => ranges[index][0],
            end: (index: number) => ranges[index][1]
        },
        currentProgramDateTime: programDateTime,
        latency: { currentLatency }
    } as unknown as ChromelessPlayer;
}

describe('supportsLiveMetrics', () => {
    it('is true for Conviva SDK 4.9.0 or newer', () => {
        expect(supportsLiveMetrics()).toBe(true);
    });
});

describe('calculateLiveEdgeThreshold', () => {
    it('defaults to 10 seconds', () => {
        expect(DEFAULT_LIVE_EDGE_THRESHOLD).toBe(10);
        expect(calculateLiveEdgeThreshold({ customerKey: 'key' })).toBe(10);
    });

    it('uses a configured threshold', () => {
        expect(calculateLiveEdgeThreshold({ customerKey: 'key', liveEdgeThreshold: 18 })).toBe(18);
        expect(calculateLiveEdgeThreshold({ customerKey: 'key', liveEdgeThreshold: 0 })).toBe(0);
    });

    it('ignores an invalid threshold', () => {
        expect(calculateLiveEdgeThreshold({ customerKey: 'key', liveEdgeThreshold: -1 })).toBe(10);
        expect(calculateLiveEdgeThreshold({ customerKey: 'key', liveEdgeThreshold: NaN })).toBe(10);
        expect(calculateLiveEdgeThreshold({ customerKey: 'key', liveEdgeThreshold: Infinity })).toBe(10);
    });
});

describe('calculateLiveLatency', () => {
    const now = Date.UTC(2026, 11, 3, 12, 0, 0);
    const hls: TypedSource = { src: 'stream.m3u8', type: 'application/x-mpegurl' };

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(now);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('uses the player latency in whole milliseconds', () => {
        const player = fakePlayer({ programDateTime: new Date(now - 9000), currentLatency: 8.2346 });
        expect(calculateLiveLatency(player, hls)).toBe(8235);
    });

    it('falls back to the program date time without player latency', () => {
        const player = fakePlayer({ programDateTime: new Date(now - 7500) });
        expect(calculateLiveLatency(player, hls)).toBe(7500);
    });

    it('reports nothing for VOD or an unknown duration', () => {
        expect(calculateLiveLatency(fakePlayer({ duration: 600, currentLatency: 8 }), hls)).toBeUndefined();
        expect(calculateLiveLatency(fakePlayer({ duration: NaN, currentLatency: 8 }), hls)).toBeUndefined();
    });

    it('reports nothing without a program date time, as the player only estimates the latency', () => {
        expect(calculateLiveLatency(fakePlayer({ currentLatency: 8 }), hls)).toBeUndefined();
        expect(calculateLiveLatency(fakePlayer({ currentLatency: 8 }), undefined)).toBeUndefined();
    });

    it('uses the player latency without a program date time for protocols that measure it', () => {
        expect(calculateLiveLatency(fakePlayer({ currentLatency: 1.5 }), { src: 'id', type: 'theolive' })).toBe(1500);
        expect(
            calculateLiveLatency(fakePlayer({ currentLatency: 2 }), {
                src: 'stream.json',
                type: 'application/vnd.theo.hesp+json'
            })
        ).toBe(2000);
    });

    it('reports nothing for an implausible program date time', () => {
        expect(calculateLiveLatency(fakePlayer({ programDateTime: new Date(0) }), hls)).toBeUndefined();
        expect(
            calculateLiveLatency(fakePlayer({ programDateTime: new Date(0), currentLatency: now / 1000 }), hls)
        ).toBeUndefined();
        expect(calculateLiveLatency(fakePlayer({ programDateTime: new Date(NaN) }), hls)).toBeUndefined();
    });

    it('reports nothing for a latency of zero or less, or over 24 hours', () => {
        expect(calculateLiveLatency(fakePlayer({ programDateTime: new Date(now) }), hls)).toBeUndefined();
        expect(calculateLiveLatency(fakePlayer({ programDateTime: new Date(now + 2000) }), hls)).toBeUndefined();
        expect(
            calculateLiveLatency(fakePlayer({ programDateTime: new Date(now - 25 * 60 * 60 * 1000) }), hls)
        ).toBeUndefined();
    });
});

describe('calculateIsAtLiveEdge', () => {
    it('is true within the threshold of the live point', () => {
        expect(calculateIsAtLiveEdge(fakePlayer({ currentTime: 100, seekableEnd: 104 }), 10)).toBe(true);
        expect(calculateIsAtLiveEdge(fakePlayer({ currentTime: 100, seekableEnd: 110 }), 10)).toBe(true);
    });

    it('is false beyond the threshold', () => {
        expect(calculateIsAtLiveEdge(fakePlayer({ currentTime: 100, seekableEnd: 110.5 }), 10)).toBe(false);
        expect(calculateIsAtLiveEdge(fakePlayer({ currentTime: 100, seekableEnd: 104 }), 2)).toBe(false);
    });

    it('is false while paused', () => {
        expect(calculateIsAtLiveEdge(fakePlayer({ currentTime: 100, seekableEnd: 101, paused: true }), 10)).toBe(false);
    });

    it('is unknown for VOD, an unknown duration or an empty seekable range', () => {
        expect(calculateIsAtLiveEdge(fakePlayer({ duration: 600, seekableEnd: 600 }), 10)).toBeUndefined();
        expect(calculateIsAtLiveEdge(fakePlayer({ duration: NaN, seekableEnd: 100 }), 10)).toBeUndefined();
        expect(calculateIsAtLiveEdge(fakePlayer({}), 10)).toBeUndefined();
    });
});
