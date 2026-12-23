import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChromelessPlayer, Interstitial, TypedSource } from 'theoplayer';
import {
    calculateEncodingType,
    calculateIsAtLiveEdge,
    calculateLiveLatency,
    isPastInterstitial,
    supportsLiveMetrics,
    versionAtLeast
} from '../../src/utils/Utils';

describe('calculateEncodingType', () => {
    it.each([
        ['application/vnd.apple.mpegurl', 'HLS'],
        ['application/x-mpegurl', 'HLS'],
        ['application/x-mpegURL', 'HLS'],
        ['application/vnd.apple.mpegURL', 'HLS'],
        ['application/dash+xml', 'DASH'],
        ['APPLICATION/DASH+XML', 'DASH'],
        ['application/vnd.theo.hesp+json', 'HESP'],
        ['application/unknown', null],
        [undefined, null]
    ])('maps MIME type %s to %s', (type, expected) => {
        expect(calculateEncodingType({ type } as TypedSource)).toBe(expected);
    });
});

describe('versionAtLeast', () => {
    it.each([
        ['8.12.0', false],
        ['10.0.1', false],
        ['10.1.0', true],
        ['10.14.0', true],
        ['11.16.1', true]
    ])('checks whether version %s is at least 10.1', (versionString, expected) => {
        expect(versionAtLeast(versionString, 10, 1)).toBe(expected);
    });
});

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

describe('calculateLiveLatency', () => {
    const now = Date.UTC(2026, 11, 3, 12, 0, 0);

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(now);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('is the wall clock minus the program date time', () => {
        expect(calculateLiveLatency(fakePlayer({ programDateTime: new Date(now - 7500) }))).toBe(7500);
    });

    it('ignores the player latency, which is unavailable while paused', () => {
        const player = fakePlayer({ programDateTime: new Date(now - 9000), currentLatency: 8.2346 });
        expect(calculateLiveLatency(player)).toBe(9000);
    });

    it('reports nothing for VOD or an unknown duration', () => {
        expect(calculateLiveLatency(fakePlayer({ duration: 600, currentLatency: 8 }))).toBeUndefined();
        expect(calculateLiveLatency(fakePlayer({ duration: NaN, currentLatency: 8 }))).toBeUndefined();
    });

    it('reports nothing without a program date time, as the player only estimates the latency', () => {
        expect(calculateLiveLatency(fakePlayer({ currentLatency: 8 }))).toBeUndefined();
    });

    it('passes invalid latencies on, for the Conviva SDK to reject', () => {
        expect(calculateLiveLatency(fakePlayer({ programDateTime: new Date(now) }))).toBe(0);
        expect(calculateLiveLatency(fakePlayer({ programDateTime: new Date(now + 2000) }))).toBe(-2000);
        expect(calculateLiveLatency(fakePlayer({ programDateTime: new Date(NaN) }))).toBeNaN();
    });
});

describe('calculateIsAtLiveEdge', () => {
    it('is true within the threshold of the live point', () => {
        expect(calculateIsAtLiveEdge(fakePlayer({ currentTime: 100, seekableEnd: 104 }))).toBe(true);
        expect(calculateIsAtLiveEdge(fakePlayer({ currentTime: 100, seekableEnd: 110 }))).toBe(true);
    });

    it('is false beyond the threshold', () => {
        expect(calculateIsAtLiveEdge(fakePlayer({ currentTime: 100, seekableEnd: 110.5 }))).toBe(false);
    });

    it('is false while paused', () => {
        expect(calculateIsAtLiveEdge(fakePlayer({ currentTime: 100, seekableEnd: 101, paused: true }))).toBe(false);
    });

    it('is unknown for VOD, an unknown duration or an empty seekable range', () => {
        expect(calculateIsAtLiveEdge(fakePlayer({ duration: 600, seekableEnd: 600 }))).toBeUndefined();
        expect(calculateIsAtLiveEdge(fakePlayer({ duration: NaN, seekableEnd: 100 }))).toBeUndefined();
        expect(calculateIsAtLiveEdge(fakePlayer({}))).toBeUndefined();
    });

    it('is unknown while the live point or current time is not a number', () => {
        expect(calculateIsAtLiveEdge(fakePlayer({ currentTime: 100, seekableEnd: NaN }))).toBeUndefined();
        expect(calculateIsAtLiveEdge(fakePlayer({ currentTime: NaN, seekableEnd: 104 }))).toBeUndefined();
    });
});
