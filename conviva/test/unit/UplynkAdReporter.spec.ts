import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChromelessPlayer } from 'theoplayer';
import { UplynkAdReporter } from '../../src/integration/ads/UplynkAdReporter';
import { type AdAnalytics, Constants, type VideoAnalytics } from '../../src/utils/ConvivaSdk';
import { Dispatcher } from './util/Dispatcher';

describe('UplynkAdReporter', () => {
    let reporter: UplynkAdReporter;
    let player: ChromelessPlayer;
    let adBreaks: Dispatcher;
    let videoAnalytics: VideoAnalytics;
    let adAnalytics: AdAnalytics;

    beforeEach(() => {
        adBreaks = new Dispatcher();
        player = {
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            uplynk: { ads: { adBreaks } },
            videoTracks: [],
            videoWidth: 1920,
            videoHeight: 1080
        } as unknown as ChromelessPlayer;
        videoAnalytics = {
            reportAdBreakStarted: vi.fn(),
            reportAdBreakEnded: vi.fn()
        } as unknown as VideoAnalytics;
        adAnalytics = {
            setAdPlayerInfo: vi.fn(),
            setAdInfo: vi.fn(),
            reportAdStarted: vi.fn(),
            reportAdMetric: vi.fn(),
            reportAdEnded: vi.fn()
        } as unknown as AdAnalytics;
        reporter = new UplynkAdReporter(player, videoAnalytics, adAnalytics);
    });

    afterEach(() => {
        reporter.destroy();
    });

    it('reports the bitrate of the active quality rounded to int kbps on ad begin', () => {
        const ad = new Dispatcher();
        (ad as any).duration = 30;
        (ad as any).creative = 'Ad creative';
        const adBreak = new Dispatcher();
        (adBreak as any).duration = 30;
        (adBreak as any).ads = [ad];
        adBreaks.dispatch('addadbreak', { adBreak });
        adBreak.dispatch('adbreakbegin', { adBreak });

        (player as any).videoTracks = [{ activeQuality: { bandwidth: 188900, frameRate: 0 } }];
        ad.dispatch('adbegin', { ad });
        expect(adAnalytics.reportAdMetric).toHaveBeenCalledWith(Constants.Playback.BITRATE, 189);
    });
});
