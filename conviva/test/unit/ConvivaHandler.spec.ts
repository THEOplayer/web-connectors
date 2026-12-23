import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import type { ChromelessPlayer } from 'theoplayer';
import { ConvivaHandler } from '../../src/integration/ConvivaHandler';
import { Analytics, Constants, type AdAnalytics, type VideoAnalytics } from '../../src/utils/ConvivaSdk';
import { Dispatcher } from './util/Dispatcher';

interface MockQuality {
    bandwidth: number;
    averageBandwidth?: number;
    frameRate?: number;
}

interface MockTrack {
    enabled: boolean;
    activeQuality: MockQuality | null;
}

type AnyMock = Mock<(...args: any[]) => any>;

type FakeVideoAnalytics = {
    setPlayerInfo: AnyMock;
    setCallback: AnyMock;
    setContentInfo: AnyMock;
    reportPlaybackRequested: AnyMock;
    reportPlaybackMetric: AnyMock;
    reportPlaybackEvent: AnyMock;
    reportPlaybackError: AnyMock;
    reportPlaybackFailed: AnyMock;
    reportPlaybackEnded: AnyMock;
    reportAdBreakStarted: AnyMock;
    reportAdBreakEnded: AnyMock;
    release: AnyMock;
};

type FakeAdAnalytics = {
    setCallback: AnyMock;
    setAdPlayerInfo: AnyMock;
    setAdInfo: AnyMock;
    release: AnyMock;
};

class LegacyConvivaHandler extends ConvivaHandler {
    protected override supportsLoadingErrorEvents(): boolean {
        return false;
    }
}

class MockAds extends Dispatcher {
    playing = false;
    currentAdBreak: unknown = null;
}

const CONTENT_DURATION = 600;
const AD_DURATION = 15;

describe('ConvivaHandler', () => {
    let player: ChromelessPlayer;
    let playerDispatcher: Dispatcher;
    let ads: MockAds;
    let networkDispatcher: Dispatcher;
    let videoAnalytics: FakeVideoAnalytics;
    let adAnalytics: FakeAdAnalytics;
    let handler: ConvivaHandler | undefined;
    let handlers: ConvivaHandler[];
    let HandlerClass: typeof ConvivaHandler;
    let buildVideoAnalytics: AnyMock;
    let buildAdAnalytics: AnyMock;

    function createHandler(convivaMetadata: Record<string, unknown> = {}, target: ChromelessPlayer = player) {
        handler = new HandlerClass(target, convivaMetadata, { customerKey: 'test' });
        handlers.push(handler);
        return handler;
    }

    function createPlayer() {
        const dispatcher = new Dispatcher();
        const network = new Dispatcher();
        const mockAds = new MockAds();
        (network as any).addResponseInterceptor = vi.fn();
        (network as any).removeResponseInterceptor = vi.fn();
        const mockPlayer = {
            addEventListener: dispatcher.addEventListener.bind(dispatcher),
            removeEventListener: dispatcher.removeEventListener.bind(dispatcher),
            ads: mockAds,
            theoads: new Dispatcher(),
            network,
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
        return { player: mockPlayer, dispatcher, network, ads: mockAds };
    }

    function play(duration?: number) {
        if (duration !== undefined) {
            (player as any).duration = duration;
        }
        playerDispatcher.dispatch('play');
    }

    function durationchange(duration: number) {
        (player as any).duration = duration;
        playerDispatcher.dispatch('durationchange');
    }

    function timeupdate() {
        playerDispatcher.dispatch('timeupdate');
    }

    function convivaCallback() {
        const callback = videoAnalytics.setCallback.mock.calls[0]?.[0] as () => void;
        callback();
    }

    function metricValues(key: string): unknown[] {
        return videoAnalytics.reportPlaybackMetric.mock.calls
            .filter((call) => call[0] === key)
            .map((call) => call.slice(1));
    }

    function contentInfoCalls(): Record<string, unknown>[] {
        return videoAnalytics.setContentInfo.mock.calls.map((call) => call[0] as Record<string, unknown>);
    }

    function callsWithDuration(): Record<string, unknown>[] {
        return contentInfoCalls().filter((info) => Constants.DURATION in info);
    }

    function setSource(source: { sources?: { src?: string } } | undefined) {
        (player as any).source = source;
        (player as any).src = source?.sources?.src;
    }

    function sourcechange() {
        (player as any).readyState = 4;
        playerDispatcher.dispatch('sourcechange');
    }

    beforeEach(() => {
        handlers = [];
        ({ player, dispatcher: playerDispatcher, network: networkDispatcher, ads } = createPlayer());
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
        };
        adAnalytics = {
            setCallback: vi.fn(),
            setAdPlayerInfo: vi.fn(),
            setAdInfo: vi.fn(),
            release: vi.fn()
        };
        vi.spyOn(Analytics, 'init').mockImplementation(() => {});
        vi.spyOn(Analytics, 'release').mockImplementation(() => {});
        vi.spyOn(Analytics, 'setDeviceMetadata').mockImplementation(() => {});
        vi.spyOn(Analytics, 'reportAppForegrounded').mockImplementation(() => {});
        vi.spyOn(Analytics, 'reportAppBackgrounded').mockImplementation(() => {});
        buildVideoAnalytics = vi
            .spyOn(Analytics, 'buildVideoAnalytics')
            .mockReturnValue(videoAnalytics as unknown as VideoAnalytics);
        buildAdAnalytics = vi
            .spyOn(Analytics, 'buildAdAnalytics')
            .mockReturnValue(adAnalytics as unknown as AdAnalytics);
        HandlerClass = ConvivaHandler;
    });

    afterEach(() => {
        handlers.forEach((h) => h.destroy());
        handlers = [];
        handler = undefined;
        vi.restoreAllMocks();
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

    describe('metadata for a new source', () => {
        it('reports metadata set right after setting a source to the new session', () => {
            createHandler();
            play();
            expect(videoAnalytics.reportPlaybackRequested).toHaveBeenCalledTimes(1);

            setSource({ sources: { src: 'next.m3u8' } });
            handler!.setContentInfo({ [Constants.ASSET_NAME]: 'Next asset', customKey: 'customValue' });

            // The write must not reach the still open session of the previous source.
            expect(contentInfoCalls()).not.toContainEqual(
                expect.objectContaining({ [Constants.ASSET_NAME]: 'Next asset' })
            );

            sourcechange();
            play();
            expect(videoAnalytics.reportPlaybackRequested).toHaveBeenCalledTimes(2);
            expect(videoAnalytics.setContentInfo).toHaveBeenCalledWith(
                expect.objectContaining({ [Constants.ASSET_NAME]: 'Next asset', customKey: 'customValue' })
            );
        });

        it('still reports metadata set in a sourcechange listener', () => {
            createHandler();
            play();
            setSource({ sources: { src: 'next.m3u8' } });
            sourcechange();
            handler!.setContentInfo({ [Constants.ASSET_NAME]: 'Next asset' });
            expect(videoAnalytics.setContentInfo).toHaveBeenCalledWith(
                expect.objectContaining({ [Constants.ASSET_NAME]: 'Next asset' })
            );
        });

        it.each(['before', 'after'])(
            'reports metadata set in a sourcechange listener registered %s the connector',
            (order) => {
                if (order === 'before') {
                    player.addEventListener('sourcechange', () => {
                        handler!.setContentInfo({ appKey: 'next' });
                    });
                }
                createHandler();
                if (order === 'after') {
                    player.addEventListener('sourcechange', () => {
                        handler!.setContentInfo({ appKey: 'next' });
                    });
                }
                play();

                setSource({ sources: { src: 'next.m3u8' } });
                sourcechange();
                const endedAt = videoAnalytics.reportPlaybackEnded.mock.invocationCallOrder[0];
                play();
                expect(videoAnalytics.reportPlaybackRequested).toHaveBeenCalledTimes(2);

                const appKeyCalls = videoAnalytics.setContentInfo.mock.calls
                    .map((call, index) => ({
                        callOrder: videoAnalytics.setContentInfo.mock.invocationCallOrder[index],
                        data: call[0] as Record<string, unknown>
                    }))
                    .filter(({ data }) => data.appKey !== undefined);
                expect(appKeyCalls.length).toBeGreaterThan(0);
                appKeyCalls.forEach(({ callOrder }) => expect(callOrder).toBeGreaterThan(endedAt));
            }
        );

        it('does not carry over metadata of the previous source', () => {
            createHandler();
            play();
            handler!.setContentInfo({ staleKey: 'staleValue' });
            expect(videoAnalytics.setContentInfo).toHaveBeenCalledWith(
                expect.objectContaining({ staleKey: 'staleValue' })
            );

            setSource({ sources: { src: 'next.m3u8' } });
            sourcechange();
            play();
            videoAnalytics.setContentInfo.mockClear();
            playerDispatcher.dispatch('durationchange');
            expect(contentInfoCalls()).not.toContainEqual(expect.objectContaining({ staleKey: expect.anything() }));
        });

        it('keeps metadata passed to stopAndStartNewSession for the same load', () => {
            createHandler();
            play();
            handler!.stopAndStartNewSession({ [Constants.ASSET_NAME]: 'New program' });
            expect(videoAnalytics.setContentInfo).toHaveBeenCalledWith(
                expect.objectContaining({ [Constants.ASSET_NAME]: 'New program' })
            );
        });

        // Known limit: re-assigning the same source object is not detected, so metadata set
        // right after it goes to the still open session and is cleared by the following
        // `sourcechange`.
        it('does not detect assigning the same source object again', () => {
            createHandler();
            play();
            handler!.setContentInfo({ staleKey: 'staleValue' });

            handler!.setContentInfo({ [Constants.ASSET_NAME]: 'Reloaded asset' });
            expect(videoAnalytics.setContentInfo).toHaveBeenCalledWith(
                expect.objectContaining({ [Constants.ASSET_NAME]: 'Reloaded asset' })
            );

            sourcechange();
            videoAnalytics.setContentInfo.mockClear();
            play();
            expect(videoAnalytics.reportPlaybackRequested).toHaveBeenCalledTimes(2);
            expect(videoAnalytics.setContentInfo).toHaveBeenCalled();
            expect(contentInfoCalls()).not.toContainEqual(
                expect.objectContaining({ [Constants.ASSET_NAME]: 'Reloaded asset' })
            );
            expect(contentInfoCalls()).not.toContainEqual(expect.objectContaining({ staleKey: expect.anything() }));
        });

        it('reports the encoding type of the new source once it is switched to', () => {
            createHandler();
            playerDispatcher.dispatch('currentsourcechange', {
                currentSource: { src: 'content.m3u8', type: 'application/vnd.apple.mpegurl' }
            });
            expect(videoAnalytics.setContentInfo).toHaveBeenCalledWith(
                expect.objectContaining({ encoding_type: 'HLS' })
            );

            setSource({ sources: { src: 'next.mpd', type: 'application/dash+xml' } });
            playerDispatcher.dispatch('currentsourcechange', {
                currentSource: { src: 'next.mpd', type: 'application/dash+xml' }
            });
            // Still pending: the new encoding type must not reach the previous session.
            expect(contentInfoCalls()).not.toContainEqual(expect.objectContaining({ encoding_type: 'DASH' }));

            sourcechange();
            play();
            expect(videoAnalytics.setContentInfo).toHaveBeenCalledWith(
                expect.objectContaining({ encoding_type: 'DASH' })
            );
            expect(contentInfoCalls().slice(1)).not.toContainEqual(expect.objectContaining({ encoding_type: 'HLS' }));
        });

        it('drops metadata held for a source that was superseded before sourcechange', () => {
            createHandler();
            play();
            const sourceB = { sources: { src: 'b.m3u8' } };
            const sourceC = { sources: { src: 'c.m3u8' } };
            setSource(sourceB);
            handler!.setContentInfo({ [Constants.ASSET_NAME]: 'B' });
            setSource(sourceC);

            sourcechange();
            play();
            expect(contentInfoCalls()).not.toContainEqual(expect.objectContaining({ [Constants.ASSET_NAME]: 'B' }));
        });

        it('keeps metadata held for the source that is switched to', () => {
            createHandler();
            play();
            const sourceB = { sources: { src: 'b.m3u8' } };
            const sourceC = { sources: { src: 'c.m3u8' } };
            setSource(sourceB);
            handler!.setContentInfo({ [Constants.ASSET_NAME]: 'B' });
            setSource(sourceC);
            handler!.setContentInfo({ [Constants.ASSET_NAME]: 'C' });

            sourcechange();
            play();
            expect(videoAnalytics.setContentInfo).toHaveBeenCalledWith(
                expect.objectContaining({ [Constants.ASSET_NAME]: 'C' })
            );
            expect(contentInfoCalls()).not.toContainEqual(expect.objectContaining({ [Constants.ASSET_NAME]: 'B' }));
        });

        it('holds back metadata set after the source was unset', () => {
            createHandler();
            play();
            setSource(undefined);
            handler!.setContentInfo({ [Constants.ASSET_NAME]: 'Orphaned' });
            expect(contentInfoCalls()).not.toContainEqual(
                expect.objectContaining({ [Constants.ASSET_NAME]: 'Orphaned' })
            );
        });
    });

    describe('stream URL reporting', () => {
        function streamUrls(): unknown[] {
            return contentInfoCalls().map((info) => info[Constants.STREAM_URL]);
        }

        it('keeps the stream URL set with setContentInfo', () => {
            createHandler();
            sourcechange();
            handler!.setContentInfo({ [Constants.STREAM_URL]: 'https://example.com/app.m3u8' });
            play();
            playerDispatcher.dispatch('durationchange');
            expect(streamUrls()).toEqual([
                'https://example.com/app.m3u8',
                'https://example.com/app.m3u8',
                'https://example.com/app.m3u8'
            ]);
        });

        it('keeps the stream URL from the constructor metadata', () => {
            createHandler({ [Constants.STREAM_URL]: 'https://example.com/app.m3u8' });
            play();
            expect(streamUrls()).toEqual(['https://example.com/app.m3u8']);
        });

        it('reports the player source URL when the app sets none', () => {
            createHandler();
            play();
            expect(streamUrls()).toEqual(['content.m3u8']);
        });

        it('reports the player source URL once it is known', () => {
            (player as any).src = undefined;
            createHandler();
            play();
            expect(streamUrls()).toEqual(['']);

            (player as any).src = 'https://example.com/late.m3u8';
            playerDispatcher.dispatch('durationchange');
            expect(streamUrls()).toEqual(['', 'https://example.com/late.m3u8']);
        });

        it('keeps the stream URL set right after setting a source', () => {
            createHandler();
            setSource({ sources: { src: 'next.m3u8' } });
            handler!.setContentInfo({ [Constants.STREAM_URL]: 'https://example.com/app.m3u8' });
            sourcechange();
            play();
            playerDispatcher.dispatch('durationchange');
            expect(streamUrls()).toEqual(['https://example.com/app.m3u8', 'https://example.com/app.m3u8']);
        });

        it('does not carry an app stream URL over to the next source', () => {
            createHandler();
            play();
            handler!.setContentInfo({ [Constants.STREAM_URL]: 'https://example.com/app.m3u8' });
            expect(streamUrls()).toContain('https://example.com/app.m3u8');

            setSource({ sources: { src: 'https://example.com/next.mpd' } });
            sourcechange();
            videoAnalytics.setContentInfo.mockClear();
            play();
            playerDispatcher.dispatch('durationchange');
            expect(streamUrls()).not.toContain('https://example.com/app.m3u8');
            expect(streamUrls()).toContain('https://example.com/next.mpd');
        });
    });

    describe('loading error reporting', () => {
        describe('on players with manifesterror and segmenterror', () => {
            it('reports a manifest error as a warning with its HTTP status', () => {
                createHandler();
                play();
                playerDispatcher.dispatch('manifesterror', { statusCode: 503, retryCount: 0 });
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledWith(
                    'Manifest loading error (HTTP 503)',
                    Constants.ErrorSeverity.WARNING
                );
            });

            it('does not report retries of a failed manifest request', () => {
                createHandler();
                play();
                playerDispatcher.dispatch('manifesterror', { statusCode: 503, retryCount: 0 });
                playerDispatcher.dispatch('manifesterror', { statusCode: 503, retryCount: 1 });
                playerDispatcher.dispatch('manifesterror', { statusCode: 503, retryCount: 2 });
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledTimes(1);
            });

            it('reports a segment error as a warning with its HTTP status, but not its retries', () => {
                createHandler();
                play();
                playerDispatcher.dispatch('segmenterror', { statusCode: 404, retryCount: 0 });
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledWith(
                    'Segment loading error (HTTP 404)',
                    Constants.ErrorSeverity.WARNING
                );
                playerDispatcher.dispatch('segmenterror', { statusCode: 404, retryCount: 1 });
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledTimes(1);
            });

            it('reports a manifest error without status and retry count with a plain message', () => {
                createHandler();
                play();
                playerDispatcher.dispatch('manifesterror', {});
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledWith(
                    'Manifest loading error',
                    Constants.ErrorSeverity.WARNING
                );
            });

            it('does not listen to the deprecated loading error events', () => {
                createHandler();
                expect(playerDispatcher.listenerCount('offline')).toBe(0);
                expect(playerDispatcher.listenerCount('segmentnotfound')).toBe(0);
                expect(networkDispatcher.listenerCount('offline')).toBe(0);
                expect(networkDispatcher.listenerCount('online')).toBe(0);
            });
        });

        describe('on players without manifesterror and segmenterror', () => {
            beforeEach(() => {
                HandlerClass = LegacyConvivaHandler;
            });

            it('reports a manifest outage once until the network comes back online', () => {
                createHandler();
                play();
                networkDispatcher.dispatch('offline');
                networkDispatcher.dispatch('offline');
                networkDispatcher.dispatch('offline');
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledTimes(1);
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledWith(
                    'A Video Playback Failure has occurred: Waiting for the manifest to come back online',
                    Constants.ErrorSeverity.WARNING
                );
                networkDispatcher.dispatch('online');
                networkDispatcher.dispatch('offline');
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledTimes(2);
            });

            it('reports a manifest outage again after a source change', () => {
                createHandler();
                play();
                networkDispatcher.dispatch('offline');
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledTimes(1);
                setSource({
                    sources: [{ src: 'https://example.com/next.mpd', type: 'application/dash+xml' }]
                });
                sourcechange();
                play();
                networkDispatcher.dispatch('offline');
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledTimes(2);
            });

            it('reports each missing segment as a warning', () => {
                createHandler();
                play();
                playerDispatcher.dispatch('segmentnotfound');
                playerDispatcher.dispatch('segmentnotfound');
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledTimes(2);
                expect(videoAnalytics.reportPlaybackError).toHaveBeenCalledWith(
                    'A Video Playback Failure has occurred: Segment not found',
                    Constants.ErrorSeverity.WARNING
                );
            });

            it('does not listen to manifesterror and segmenterror', () => {
                createHandler();
                expect(playerDispatcher.listenerCount('manifesterror')).toBe(0);
                expect(playerDispatcher.listenerCount('segmenterror')).toBe(0);
            });
        });

        it('still reports a player error as fatal', () => {
            createHandler();
            play();
            playerDispatcher.dispatch('error', { type: 'error', errorObject: { message: 'Playback failed' } });
            expect(videoAnalytics.reportPlaybackFailed).toHaveBeenCalledWith('Playback failed', {
                [Constants.DURATION]: -1
            });
        });
    });

    describe('shared Conviva SDK lifetime', () => {
        function freshVideoAnalytics(): FakeVideoAnalytics {
            return {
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
            };
        }

        function createSecondHandler() {
            const second = createPlayer();
            const secondVideoAnalytics = freshVideoAnalytics();
            buildVideoAnalytics.mockReturnValueOnce(secondVideoAnalytics as unknown as VideoAnalytics);
            buildAdAnalytics.mockReturnValueOnce({
                setCallback: vi.fn(),
                setAdPlayerInfo: vi.fn(),
                setAdInfo: vi.fn(),
                release: vi.fn()
            } as unknown as AdAnalytics);
            const secondHandler = createHandler({}, second.player);
            second.dispatcher.dispatch('play');
            return { second, secondHandler, secondVideoAnalytics };
        }

        it('initializes the SDK once for all connectors on the page', () => {
            createHandler();
            createHandler({}, createPlayer().player);
            expect(Analytics.init).toHaveBeenCalledTimes(1);
        });

        it('keeps reporting for the surviving connector when one is destroyed', () => {
            createHandler();
            play();
            const { secondVideoAnalytics } = createSecondHandler();

            handlers[0].destroy();
            expect(Analytics.release).not.toHaveBeenCalled();
            expect(videoAnalytics.reportPlaybackEnded).toHaveBeenCalledTimes(1);
            expect(videoAnalytics.release).toHaveBeenCalledTimes(1);

            const callback = secondVideoAnalytics.setCallback.mock.calls[0]?.[0] as () => void;
            callback();
            expect(secondVideoAnalytics.reportPlaybackMetric).toHaveBeenCalled();
        });

        it('releases the SDK once the last connector is destroyed', () => {
            createHandler();
            const { secondHandler } = createSecondHandler();
            handlers[0].destroy();
            expect(Analytics.release).not.toHaveBeenCalled();
            secondHandler.destroy();
            expect(Analytics.release).toHaveBeenCalledTimes(1);
        });

        it('releases the SDK only once on repeated destroy', () => {
            createHandler();
            handler!.destroy();
            handler!.destroy();
            expect(Analytics.release).toHaveBeenCalledTimes(1);

            playerDispatcher.dispatch('destroy');
            expect(Analytics.release).toHaveBeenCalledTimes(1);
        });

        it('releases the analytics created before the first session on destroy', () => {
            createHandler();
            handler!.setContentInfo({ [Constants.ASSET_NAME]: 'asset' });
            expect(Analytics.buildVideoAnalytics).toHaveBeenCalledTimes(1);
            handler!.destroy();
            expect(videoAnalytics.release).toHaveBeenCalledTimes(1);
            expect(Analytics.release).toHaveBeenCalledTimes(1);
        });

        it('initializes the SDK again when a connector is created after the last was destroyed', () => {
            createHandler();
            createHandler({}, createPlayer().player);
            expect(Analytics.init).toHaveBeenCalledTimes(1);
            handlers[0].destroy();
            createHandler({}, createPlayer().player);
            expect(Analytics.init).toHaveBeenCalledTimes(1);
            handlers.forEach((h) => h.destroy());
            createHandler({}, createPlayer().player);
            expect(Analytics.init).toHaveBeenCalledTimes(2);
        });
    });
    describe('content duration reporting with a preroll', () => {
        it('sends startup metadata at play while the ad is already routed, and reports the content duration later', () => {
            createHandler();
            // The ad player is already routed when the first `play` arrives.
            ads.playing = true;
            play(NaN);
            expect(videoAnalytics.reportPlaybackRequested).toHaveBeenCalledTimes(1);
            expect(videoAnalytics.setContentInfo).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    [Constants.STREAM_URL]: expect.anything(),
                    [Constants.ASSET_NAME]: expect.anything(),
                    [Constants.PLAYER_NAME]: expect.anything()
                })
            );
            expect(callsWithDuration()).toHaveLength(0);

            durationchange(AD_DURATION);
            const callsAfterAdDurationChange = videoAnalytics.setContentInfo.mock.calls.length;
            // Ad players fire timeupdate too; it must not trigger the deferred report.
            timeupdate();
            expect(videoAnalytics.setContentInfo.mock.calls.length).toBe(callsAfterAdDurationChange);
            expect(callsWithDuration()).toHaveLength(0);

            // The content durationchange on switch-back can arrive while the ad is still routed.
            durationchange(CONTENT_DURATION);
            expect(callsWithDuration()).toHaveLength(0);

            ads.playing = false;
            timeupdate();
            expect(videoAnalytics.setContentInfo).toHaveBeenLastCalledWith(
                expect.objectContaining({ [Constants.DURATION]: CONTENT_DURATION })
            );
            expect(contentInfoCalls()).not.toContainEqual(
                expect.objectContaining({ [Constants.DURATION]: AD_DURATION })
            );
            timeupdate();
            expect(callsWithDuration()).toHaveLength(1);
        });

        it('reports the content duration only once after the break', () => {
            createHandler();
            play(NaN);

            // The ad player is routed before the ad's durationchange arrives.
            ads.playing = true;
            ads.currentAdBreak = { integration: 'google-ima', timeOffset: 0 };
            durationchange(AD_DURATION);
            expect(callsWithDuration()).toHaveLength(0);

            // The content durationchange on switch-back can arrive while the ad is still routed.
            durationchange(CONTENT_DURATION);
            expect(callsWithDuration()).toHaveLength(0);

            ads.playing = false;
            ads.currentAdBreak = null;
            timeupdate();
            expect(videoAnalytics.setContentInfo).toHaveBeenLastCalledWith(
                expect.objectContaining({ [Constants.DURATION]: CONTENT_DURATION })
            );

            timeupdate();
            expect(callsWithDuration()).toHaveLength(1);
        });

        it('forgets the pending content duration on a source change', () => {
            createHandler();
            // A durationchange can arrive before `play`; the ad-routed report arms the
            // pending flag even though no session exists yet.
            ads.playing = true;
            durationchange(AD_DURATION);

            // The source change must drop the stale pending flag: it must not fire on
            // the next session's first timeupdate.
            playerDispatcher.dispatch('sourcechange');
            ads.playing = false;
            play(NaN);
            (player as any).duration = CONTENT_DURATION;
            const callsBeforeTimeupdate = videoAnalytics.setContentInfo.mock.calls.length;

            timeupdate();
            expect(videoAnalytics.setContentInfo.mock.calls.length).toBe(callsBeforeTimeupdate);
            expect(callsWithDuration()).toHaveLength(0);
        });

        it('reports the content duration on a later durationchange when it is only known after the break', () => {
            createHandler();
            play(NaN);
            ads.playing = true;
            ads.currentAdBreak = { integration: 'google-ima', timeOffset: 0 };
            durationchange(AD_DURATION);
            ads.playing = false;
            ads.currentAdBreak = null;

            // The content duration is not known yet when playback resumes.
            (player as any).duration = NaN;
            timeupdate();
            expect(callsWithDuration()).toHaveLength(0);

            durationchange(CONTENT_DURATION);
            expect(videoAnalytics.setContentInfo).toHaveBeenLastCalledWith(
                expect.objectContaining({ [Constants.DURATION]: CONTENT_DURATION })
            );
            expect(contentInfoCalls()).not.toContainEqual(
                expect.objectContaining({ [Constants.DURATION]: AD_DURATION })
            );
            timeupdate();
            expect(callsWithDuration()).toHaveLength(1);
        });

        it('still reports the content duration when the preroll fails and no ad break ever starts', () => {
            createHandler();
            play(NaN);

            // An empty or failed preroll still routes the ad player without an ad break.
            ads.playing = true;
            durationchange(CONTENT_DURATION);
            expect(callsWithDuration()).toHaveLength(0);

            ads.playing = false;
            timeupdate();
            expect(videoAnalytics.setContentInfo).toHaveBeenLastCalledWith(
                expect.objectContaining({ [Constants.DURATION]: CONTENT_DURATION })
            );
        });

        it('reports the duration immediately during a server-side ad break', () => {
            createHandler();
            play(NaN);
            ads.playing = true;
            ads.currentAdBreak = { integration: 'google-dai', timeOffset: 0 };
            durationchange(CONTENT_DURATION);
            expect(videoAnalytics.setContentInfo).toHaveBeenLastCalledWith(
                expect.objectContaining({ [Constants.DURATION]: CONTENT_DURATION })
            );
        });
    });

    describe('isLive reporting with a preroll', () => {
        it('never derives isLive from the ad duration and reports live content as LIVE', () => {
            createHandler();
            play(NaN);
            ads.playing = true;
            ads.currentAdBreak = { integration: 'google-ima', timeOffset: 0 };
            durationchange(AD_DURATION);
            expect(contentInfoCalls()).not.toContainEqual(
                expect.objectContaining({ [Constants.IS_LIVE]: expect.anything() })
            );

            ads.playing = false;
            ads.currentAdBreak = null;
            durationchange(Infinity);
            timeupdate();
            expect(videoAnalytics.setContentInfo).toHaveBeenLastCalledWith(
                expect.objectContaining({ [Constants.IS_LIVE]: Constants.StreamType.LIVE })
            );
        });

        it('leaves a consumer-configured isLive untouched', () => {
            createHandler({ [Constants.IS_LIVE]: Constants.StreamType.VOD });
            play(NaN);
            ads.playing = true;
            ads.currentAdBreak = { integration: 'google-ima', timeOffset: 0 };
            durationchange(AD_DURATION);
            ads.playing = false;
            ads.currentAdBreak = null;
            durationchange(Infinity);
            timeupdate();
            expect(contentInfoCalls()).not.toContainEqual(
                expect.objectContaining({ [Constants.IS_LIVE]: expect.anything() })
            );
        });
    });

    describe('without ads', () => {
        it('reports the content duration on durationchange', () => {
            createHandler();
            play(NaN);
            durationchange(CONTENT_DURATION);
            expect(videoAnalytics.setContentInfo).toHaveBeenLastCalledWith(
                expect.objectContaining({ [Constants.DURATION]: CONTENT_DURATION })
            );
        });
    });

    describe('onError', () => {
        function dispatchError() {
            playerDispatcher.dispatch('error', { type: 'error', errorObject: { message: 'Playback failed' } });
        }

        it('reports -1 as the duration when playback fails during a preroll', () => {
            createHandler();
            play(NaN);
            ads.playing = true;
            ads.currentAdBreak = { integration: 'google-ima', timeOffset: 0 };
            durationchange(AD_DURATION);
            dispatchError();
            expect(videoAnalytics.reportPlaybackFailed).toHaveBeenCalledWith('Playback failed', {
                [Constants.DURATION]: -1
            });
        });

        it('reports no duration override when playback fails during a midroll', () => {
            createHandler();
            play(CONTENT_DURATION);
            ads.playing = true;
            ads.currentAdBreak = { integration: 'google-ima', timeOffset: 300 };
            durationchange(AD_DURATION);
            dispatchError();
            expect(videoAnalytics.reportPlaybackFailed).toHaveBeenCalledWith('Playback failed', {});
        });

        it('reports -1 as the duration when playback fails without a known duration', () => {
            createHandler();
            play(NaN);
            dispatchError();
            expect(videoAnalytics.reportPlaybackFailed).toHaveBeenCalledWith('Playback failed', {
                [Constants.DURATION]: -1
            });
        });

        it('reports no duration override when playback fails during content', () => {
            createHandler();
            play(CONTENT_DURATION);
            dispatchError();
            expect(videoAnalytics.reportPlaybackFailed).toHaveBeenCalledWith('Playback failed', {});
        });
    });

    it('does not report metadata on a timeupdate after the session was released', () => {
        createHandler();
        play(NaN);
        ads.playing = true;
        durationchange(AD_DURATION);

        // An error releases the session directly, leaving `playbackRequested` set.
        playerDispatcher.dispatch('error', { type: 'error', errorObject: { message: 'Playback failed' } });
        ads.playing = false;
        const callsAfterError = videoAnalytics.setContentInfo.mock.calls.length;
        timeupdate();
        expect(videoAnalytics.setContentInfo.mock.calls.length).toBe(callsAfterError);
    });
});
