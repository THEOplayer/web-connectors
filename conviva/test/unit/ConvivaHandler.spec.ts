import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChromelessPlayer } from 'theoplayer';
import { ConvivaHandler } from '../../src/integration/ConvivaHandler';
import { Analytics, Constants, type AdAnalytics, type VideoAnalytics } from '../../src/utils/ConvivaSdk';
import { Dispatcher } from './util/Dispatcher';

vi.mock('../../src/utils/ConvivaSdk', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../src/utils/ConvivaSdk')>();
    return {
        ...actual,
        Analytics: {
            setDeviceMetadata: vi.fn(),
            init: vi.fn(),
            buildVideoAnalytics: vi.fn(),
            buildAdAnalytics: vi.fn(),
            reportAppForegrounded: vi.fn(),
            reportAppBackgrounded: vi.fn(),
            release: vi.fn()
        }
    };
});

interface MockQuality {
    bandwidth: number;
    averageBandwidth?: number;
    frameRate?: number;
}

interface MockTrack {
    enabled: boolean;
    activeQuality: MockQuality | null;
}

describe('ConvivaHandler', () => {
    let player: ChromelessPlayer;
    let playerDispatcher: Dispatcher;
    let networkDispatcher: Dispatcher;
    let videoAnalytics: VideoAnalytics;
    let adAnalytics: AdAnalytics;
    let handler: ConvivaHandler | undefined;

    function createHandler(convivaMetadata: Record<string, unknown> = {}) {
        handler = new ConvivaHandler(player, convivaMetadata, { customerKey: 'test' });
    }

    function play() {
        playerDispatcher.dispatch('play');
    }

    function convivaCallback() {
        const callback = vi.mocked(videoAnalytics.setCallback).mock.calls[0]?.[0] as () => void;
        callback();
    }

    function metricValues(key: string): unknown[] {
        return vi
            .mocked(videoAnalytics.reportPlaybackMetric)
            .mock.calls.filter((call) => call[0] === key)
            .map((call) => call.slice(1));
    }

    beforeEach(() => {
        playerDispatcher = new Dispatcher();
        networkDispatcher = new Dispatcher();
        (networkDispatcher as any).addResponseInterceptor = vi.fn();
        (networkDispatcher as any).removeResponseInterceptor = vi.fn();
        player = {
            addEventListener: playerDispatcher.addEventListener.bind(playerDispatcher),
            removeEventListener: playerDispatcher.removeEventListener.bind(playerDispatcher),
            ads: new Dispatcher(),
            theoads: new Dispatcher(),
            network: networkDispatcher,
            abr: {},
            buffered: { length: 0, start: () => 0, end: () => 0 },
            source: { sources: { src: 'content.m3u8' }, metadata: { title: 'Content' } },
            src: 'content.m3u8',
            duration: NaN,
            paused: false,
            ended: false,
            readyState: 4,
            currentTime: 0,
            videoWidth: 1920,
            videoHeight: 1080,
            videoTracks: [],
            audioTracks: []
        } as unknown as ChromelessPlayer;
        videoAnalytics = {
            setPlayerInfo: vi.fn(),
            setCallback: vi.fn(),
            setContentInfo: vi.fn(),
            reportPlaybackRequested: vi.fn(),
            reportPlaybackMetric: vi.fn(),
            reportPlaybackEvent: vi.fn(),
            reportPlaybackError: vi.fn(),
            reportPlaybackFailed: vi.fn(),
            reportPlaybackEnded: vi.fn(),
            reportAdBreakStarted: vi.fn(),
            reportAdBreakEnded: vi.fn(),
            release: vi.fn()
        } as unknown as VideoAnalytics;
        adAnalytics = {
            setCallback: vi.fn(),
            setAdPlayerInfo: vi.fn(),
            setAdInfo: vi.fn(),
            release: vi.fn()
        } as unknown as AdAnalytics;
        vi.mocked(Analytics.buildVideoAnalytics).mockReturnValue(videoAnalytics);
        vi.mocked(Analytics.buildAdAnalytics).mockReturnValue(adAnalytics);
    });

    afterEach(() => {
        handler?.destroy();
        handler = undefined;
        vi.clearAllMocks();
    });

    function audioTrack(quality: MockQuality | null, enabled = true): MockTrack {
        return { enabled, activeQuality: quality };
    }

    function videoTrack(quality: MockQuality | null, enabled = true): MockTrack {
        return { enabled, activeQuality: quality };
    }

    function expectBitrates(bitrate?: number, averageBitrate?: number) {
        expect(metricValues(Constants.Playback.BITRATE)).toEqual(bitrate === undefined ? [] : [[bitrate]]);
        expect(metricValues(Constants.Playback.AVG_BITRATE)).toEqual(
            averageBitrate === undefined ? [] : [[averageBitrate]]
        );
    }

    describe('convivaCallback bitrate reporting', () => {
        it('reports the bitrate of the enabled audio track for audio-only streams', () => {
            (player as any).audioTracks = [audioTrack({ bandwidth: 150000, averageBandwidth: 136000 })];
            createHandler();
            play();
            convivaCallback();
            expectBitrates(150, 136);
            expect(metricValues(Constants.Playback.RENDERED_FRAMERATE)).toEqual([]);
        });

        it('reports no average bitrate when the audio quality has none', () => {
            (player as any).audioTracks = [audioTrack({ bandwidth: 150000 })];
            createHandler();
            play();
            convivaCallback();
            expectBitrates(150);
        });

        it('reports the bitrate of the enabled audio track, also after a track switch', () => {
            const tracks = [audioTrack({ bandwidth: 96000 }, false), audioTrack({ bandwidth: 150000 })];
            (player as any).audioTracks = tracks;
            createHandler();
            play();
            convivaCallback();
            expectBitrates(150);

            tracks[0].enabled = true;
            tracks[1].enabled = false;
            convivaCallback();
            expect(metricValues(Constants.Playback.BITRATE)).toEqual([[150], [96]]);
        });

        it('reports nothing when the enabled audio track has no active quality yet', () => {
            (player as any).audioTracks = [audioTrack(null)];
            createHandler();
            play();
            convivaCallback();
            expectBitrates();
        });

        it('reports no audio bitrate while the player has no future data', () => {
            (player as any).audioTracks = [audioTrack({ bandwidth: 150000 })];
            (player as any).readyState = 2;
            createHandler();
            play();
            convivaCallback();
            expectBitrates();

            (player as any).readyState = 3;
            convivaCallback();
            expectBitrates(150);
        });

        it('reports bitrate, average bitrate and frame rate of the enabled video track', () => {
            (player as any).videoTracks = [
                videoTrack({ bandwidth: 5000000, averageBandwidth: 4000000, frameRate: 30 })
            ];
            (player as any).audioTracks = [audioTrack({ bandwidth: 150000 })];
            createHandler();
            play();
            convivaCallback();
            expectBitrates(5000, 4000);
            expect(metricValues(Constants.Playback.RENDERED_FRAMERATE)).toEqual([[30]]);
        });

        it('reports the bitrate rounded to whole kbps', () => {
            (player as any).videoTracks = [videoTrack({ bandwidth: 14931538, averageBandwidth: 14931538 })];
            createHandler();
            play();
            convivaCallback();
            expectBitrates(14932, 14932);
        });

        it('reports nothing while the enabled video track has no active quality yet', () => {
            (player as any).videoTracks = [videoTrack(null)];
            (player as any).audioTracks = [audioTrack({ bandwidth: 150000 })];
            createHandler();
            play();
            convivaCallback();
            expectBitrates();
        });

        it('falls back to the enabled audio track while the video track is disabled', () => {
            const video = videoTrack({ bandwidth: 14931538, frameRate: 30 }, false);
            (player as any).videoTracks = [video];
            (player as any).audioTracks = [audioTrack({ bandwidth: 67000 })];
            createHandler();
            play();
            convivaCallback();
            expectBitrates(67);
            expect(metricValues(Constants.Playback.RENDERED_FRAMERATE)).toEqual([]);

            video.enabled = true;
            convivaCallback();
            expect(metricValues(Constants.Playback.BITRATE)).toEqual([[67], [14932]]);
            expect(metricValues(Constants.Playback.RENDERED_FRAMERATE)).toEqual([[30]]);
        });
    });
});
