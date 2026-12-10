import { describe, expect, it } from 'vitest';
import type { Interstitial } from 'theoplayer';
import { calculateEncodingType, isPastInterstitial, versionAtLeast } from '../../src/utils/Utils';
import type { TypedSource } from 'theoplayer';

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
        ['10.0.9', false],
        ['10.1.0', true],
        ['10.1.0-beta.2', true],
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
