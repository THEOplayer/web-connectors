import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChromelessPlayer } from 'theoplayer';
import { YospaceAdReporter } from '../../src/integration/ads/YospaceAdReporter';
import { type AdAnalytics, Constants, type VideoAnalytics } from '../../src/utils/ConvivaSdk';
import { Dispatcher } from './util/Dispatcher';

describe('YospaceAdReporter', () => {
    let reporter: YospaceAdReporter;
    let player: ChromelessPlayer;
    let yospace: Dispatcher;
    let videoAnalytics: VideoAnalytics;
    let adAnalytics: AdAnalytics;
    let observer: any;

    beforeEach(() => {
        yospace = new Dispatcher();
        (yospace as any).registerAnalyticEventObserver = vi.fn((o: any) => {
            observer = o;
        });
        (yospace as any).unregisterAnalyticEventObserver = vi.fn();
        player = {
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            src: 'content.m3u8',
            videoTracks: [],
            videoWidth: 1920,
            videoHeight: 1080
        } as unknown as ChromelessPlayer;
        videoAnalytics = {
            reportAdBreakStarted: vi.fn(),
            reportAdBreakEnded: vi.fn(),
            reportPlaybackError: vi.fn()
        } as unknown as VideoAnalytics;
        adAnalytics = {
            setAdPlayerInfo: vi.fn(),
            setAdInfo: vi.fn(),
            reportAdStarted: vi.fn(),
            reportAdMetric: vi.fn(),
            reportAdEnded: vi.fn()
        } as unknown as AdAnalytics;
        reporter = new YospaceAdReporter(player, videoAnalytics, adAnalytics, yospace as any);
        yospace.dispatch('sessionavailable');
    });

    afterEach(() => {
        reporter.destroy();
    });

    it('reports the bitrate of the active quality rounded to int kbps on advert start', () => {
        const advert = {
            getProperty: vi.fn(() => undefined),
            getDuration: vi.fn(() => 30000),
            getIdentifier: vi.fn(() => 'ad-1'),
            isFiller: vi.fn(() => false),
            getLinearCreative: vi.fn(() => ({ getCreativeIdentifier: vi.fn(() => 'creative-1') }))
        };
        observer.onAdvertBreakStart({});

        (player as any).videoTracks = [{ activeQuality: { bandwidth: 188900, frameRate: 0 } }];
        observer.onAdvertStart(advert);
        expect(adAnalytics.reportAdMetric).toHaveBeenCalledWith(Constants.Playback.BITRATE, 189);
    });
});
