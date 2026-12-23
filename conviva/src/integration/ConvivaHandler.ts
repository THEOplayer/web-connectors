import type {
    ChromelessPlayer,
    CurrentSourceChangeEvent,
    ErrorEvent,
    Event as PlayerEvent,
    SourceDescription,
    VideoQuality
} from 'theoplayer';
import {
    type AdAnalytics,
    Analytics,
    Constants,
    type ConvivaDeviceMetadata,
    type ConvivaMetadata,
    type VideoAnalytics
} from '../utils/ConvivaSdk';
import type { YospaceConnector } from '@theoplayer/yospace-connector-web';
import { CONVIVA_CALLBACK_FUNCTIONS } from './ConvivaCallbackFunctions';
import {
    calculateAdType,
    calculateBufferLength,
    calculateConvivaOptions,
    calculateEncodingType,
    calculateStreamType,
    collectDefaultDeviceMetadata,
    collectPlaybackConfigMetadata,
    collectPlayerInfo,
    collectAdDescriptionMetadata,
    playerVersionAtLeast,
    supportsLiveMetrics
} from '../utils/Utils';
import { AdReporter } from './ads/AdReporter';
import { YospaceAdReporter } from './ads/YospaceAdReporter';
import { UplynkAdReporter } from './ads/UplynkAdReporter';
import { ErrorReportBuilder } from '../utils/ErrorReportBuilder';
import { acquireAnalytics, releaseAnalytics } from '../utils/AnalyticsLease';
import { THEOliveReporter } from './theolive/THEOliveReporter';
import { LiveReporter } from './live/LiveReporter';

enum CustomConstants {
    ENCODING_TYPE = 'encoding_type'
}

// `manifesterror` and `segmenterror` events. Their public typings are plain `Event`;
// these properties exist at runtime.
interface LoadingErrorEvent extends PlayerEvent<string> {
    statusCode?: number;
    retryCount?: number;
}

export interface ConvivaConfiguration {
    customerKey: string;
    debug?: boolean;
    gatewayUrl?: string;
    deviceMetadata?: ConvivaDeviceMetadata;
}

export class ConvivaHandler {
    private readonly player: ChromelessPlayer;
    private readonly convivaMetadata: ConvivaMetadata;
    private readonly convivaConfig: ConvivaConfiguration;
    private customMetadata: ConvivaMetadata = {};
    private upcomingSourceMetadata: ConvivaMetadata | undefined;
    private upcomingSource: SourceDescription | undefined;
    // Metadata supplied by the application through `setContentInfo`, kept apart from the
    // connector-generated values in `customMetadata` so it is not overridden by them.
    private appMetadata: ConvivaMetadata = {};
    private upcomingAppMetadata: ConvivaMetadata | undefined;
    private manifestOfflineReported: boolean = false;

    private convivaVideoAnalytics: VideoAnalytics | undefined;
    private convivaAdAnalytics: AdAnalytics | undefined;

    private adReporter: AdReporter | undefined;
    private THEOliveReporter: THEOliveReporter | undefined;
    private yospaceAdReporter: YospaceAdReporter | undefined;
    private uplynkAdReporter: UplynkAdReporter | undefined;
    private liveReporter: LiveReporter | undefined;

    private currentSource: SourceDescription | undefined;
    private playbackRequested: boolean = false;
    private contentMetadataPending: boolean = false;

    private yospaceConnector: YospaceConnector | undefined;

    private errorReportBuilder: ErrorReportBuilder | undefined;

    // `manifesterror` and `segmenterror` were added in THEOplayer 10.1.0; on older players the
    // deprecated `offline` and `segmentnotfound` events are still the only ones available.
    protected supportsLoadingErrorEvents(): boolean {
        return playerVersionAtLeast(10, 1);
    }

    private destroyed: boolean = false;

    constructor(player: ChromelessPlayer, convivaMetaData: ConvivaMetadata, config: ConvivaConfiguration) {
        this.player = player;
        this.convivaMetadata = convivaMetaData;
        this.convivaConfig = config;
        this.currentSource = player.source;

        Analytics.setDeviceMetadata(this.convivaConfig.deviceMetadata ?? collectDefaultDeviceMetadata());
        acquireAnalytics(
            this.convivaConfig.customerKey,
            CONVIVA_CALLBACK_FUNCTIONS,
            calculateConvivaOptions(this.convivaConfig)
        );

        this.addEventListeners();
        this.errorReportBuilder = new ErrorReportBuilder(this.player);
    }

    private initializeSession(): void {
        this.convivaVideoAnalytics = Analytics.buildVideoAnalytics();
        this.convivaVideoAnalytics.setPlayerInfo(collectPlayerInfo());
        this.convivaVideoAnalytics.setCallback(this.convivaCallback);

        this.convivaAdAnalytics = Analytics.buildAdAnalytics(this.convivaVideoAnalytics);

        this.adReporter = new AdReporter(
            this.player,
            this.convivaVideoAnalytics,
            this.convivaAdAnalytics,
            () => this.customMetadata
        );

        if (this.player.uplynk !== undefined) {
            this.uplynkAdReporter = new UplynkAdReporter(
                this.player,
                this.convivaVideoAnalytics,
                this.convivaAdAnalytics
            );
        }

        if (this.yospaceConnector !== undefined) {
            this.yospaceAdReporter = new YospaceAdReporter(
                this.player,
                this.convivaVideoAnalytics!,
                this.convivaAdAnalytics!,
                this.yospaceConnector
            );
        }

        this.THEOliveReporter = new THEOliveReporter(this.player, this.convivaVideoAnalytics);
    }

    connect(connector: YospaceConnector): void {
        if (!this.convivaVideoAnalytics) {
            this.initializeSession();
        }
        this.yospaceAdReporter?.destroy();
        this.yospaceAdReporter = new YospaceAdReporter(
            this.player,
            this.convivaVideoAnalytics!,
            this.convivaAdAnalytics!,
            connector
        );
        this.yospaceConnector = connector;
    }

    setContentInfo(metadata: ConvivaMetadata): void {
        if (this.isSourceChangePending()) {
            this.resetUpcomingMetadataIfSuperseded();
            this.upcomingAppMetadata = { ...this.upcomingAppMetadata, ...metadata };
        } else {
            this.appMetadata = { ...this.appMetadata, ...metadata };
        }
        this.updateContentInfo(metadata);
    }

    private updateContentInfo(metadata: ConvivaMetadata): void {
        if (this.isSourceChangePending()) {
            // `sourcechange` is only dispatched after the source setter returns, so it arrives too late
            // to mark the boundary: metadata written in between already belongs to the upcoming load.
            // Hold it back instead of sending it to the still open session of the previous load.
            this.resetUpcomingMetadataIfSuperseded();
            this.upcomingSourceMetadata = { ...this.upcomingSourceMetadata, ...metadata };
            return;
        }
        if (!this.convivaVideoAnalytics) {
            this.initializeSession();
        }
        this.customMetadata = { ...this.customMetadata, ...metadata };
        this.convivaVideoAnalytics!.setContentInfo(this.customMetadata);
    }

    private isSourceChangePending(): boolean {
        // The setter updates `player.source` synchronously; `sourcechange` follows later.
        return this.player.source !== this.currentSource;
    }

    private resetUpcomingMetadataIfSuperseded(): void {
        // A newer source assigned before `sourcechange` supersedes metadata held for an earlier one.
        if (this.player.source !== this.upcomingSource) {
            this.upcomingAppMetadata = undefined;
            this.upcomingSourceMetadata = undefined;
            this.upcomingSource = this.player.source;
        }
    }

    private appMetadataForCurrentLoad(): ConvivaMetadata | undefined {
        if (!this.isSourceChangePending()) {
            return this.appMetadata;
        }
        if (this.upcomingSource === this.player.source) {
            return this.upcomingAppMetadata;
        }
        return undefined;
    }

    setAdInfo(metadata: ConvivaMetadata): void {
        if (!this.convivaVideoAnalytics) {
            this.initializeSession();
        }
        this.convivaAdAnalytics!.setAdInfo(metadata);
    }

    reportPlaybackFailed(errorMessage: string): void {
        this.convivaVideoAnalytics?.reportPlaybackFailed(errorMessage);
        this.releaseSession();
    }

    reportPlaybackEvent(eventType: string, eventDetail?: object): void {
        this.convivaVideoAnalytics?.reportPlaybackEvent(eventType, eventDetail);
    }

    stopAndStartNewSession(metadata: ConvivaMetadata): void {
        // End current session if one had already started
        this.maybeReportPlaybackEnded();

        // If play-out was paused, the session will start once play-out resumes.
        if (!this.player.paused) {
            // Start new session
            this.maybeReportPlaybackRequested();
        }
        // Pass new metadata
        this.setContentInfo(metadata);

        // Notify current playback state
        this.convivaVideoAnalytics?.reportPlaybackMetric(Constants.Playback.PLAYER_STATE, this.getPlaybackState());
    }

    private getPlaybackState() {
        if (this.player.ended) return Constants.PlayerState.STOPPED;
        if (this.player.paused) return Constants.PlayerState.PAUSED;
        if (this.player.readyState >= 3 /*HAVE_FUTURE_DATA*/) return Constants.PlayerState.PLAYING;
        return Constants.PlayerState.BUFFERING;
    }

    private addEventListeners(): void {
        this.player.addEventListener('play', this.onPlay);
        this.player.addEventListener('playing', this.onPlaying);
        this.player.addEventListener('pause', this.onPause);
        this.player.addEventListener('waiting', this.onWaiting);
        this.player.addEventListener('seeking', this.onSeeking);
        this.player.addEventListener('seeked', this.onSeeked);
        this.player.addEventListener('error', this.onError);
        if (this.supportsLoadingErrorEvents()) {
            this.player.addEventListener('manifesterror', this.onManifestError);
            this.player.addEventListener('segmenterror', this.onSegmentError);
        } else {
            this.player.addEventListener('segmentnotfound', this.onSegmentNotFound);
            this.player.network.addEventListener('offline', this.onNetworkOffline);
            this.player.network.addEventListener('online', this.onNetworkOnline);
        }
        this.player.addEventListener('sourcechange', this.onSourceChange);
        this.player.addEventListener('currentsourcechange', this.onCurrentSourceChange);
        this.player.addEventListener('ended', this.onEnded);
        this.player.addEventListener('durationchange', this.onDurationChange);
        this.player.addEventListener('timeupdate', this.onTimeUpdate);
        this.player.addEventListener('destroy', this.onDestroy);

        document.addEventListener('visibilitychange', this.onVisibilityChange);
        window.addEventListener('beforeunload', this.onBeforeUnload);
    }

    private removeEventListeners(): void {
        this.player.removeEventListener('play', this.onPlay);
        this.player.removeEventListener('playing', this.onPlaying);
        this.player.removeEventListener('pause', this.onPause);
        this.player.removeEventListener('waiting', this.onWaiting);
        this.player.removeEventListener('seeking', this.onSeeking);
        this.player.removeEventListener('seeked', this.onSeeked);
        this.player.removeEventListener('error', this.onError);
        if (this.supportsLoadingErrorEvents()) {
            this.player.removeEventListener('manifesterror', this.onManifestError);
            this.player.removeEventListener('segmenterror', this.onSegmentError);
        } else {
            this.player.removeEventListener('segmentnotfound', this.onSegmentNotFound);
            this.player.network.removeEventListener('offline', this.onNetworkOffline);
            this.player.network.removeEventListener('online', this.onNetworkOnline);
        }
        this.player.removeEventListener('sourcechange', this.onSourceChange);
        this.player.removeEventListener('currentsourcechange', this.onCurrentSourceChange);
        this.player.removeEventListener('ended', this.onEnded);
        this.player.removeEventListener('durationchange', this.onDurationChange);
        this.player.removeEventListener('timeupdate', this.onTimeUpdate);
        this.player.removeEventListener('destroy', this.onDestroy);

        document.removeEventListener('visibilitychange', this.onVisibilityChange);
        window.removeEventListener('beforeunload', this.onBeforeUnload);
    }

    private convivaCallback = () => {
        const currentTime = this.player.currentTime * 1000;
        this.convivaVideoAnalytics!.reportPlaybackMetric(Constants.Playback.PLAY_HEAD_TIME, currentTime);
        this.convivaVideoAnalytics!.reportPlaybackMetric(
            Constants.Playback.BUFFER_LENGTH,
            calculateBufferLength(this.player)
        );
        this.convivaVideoAnalytics!.reportPlaybackMetric(
            Constants.Playback.RESOLUTION,
            this.player.videoWidth,
            this.player.videoHeight
        );
        const activeVideoTrack = this.player.videoTracks.find((track) => track.enabled);
        const activeQuality = activeVideoTrack
            ? activeVideoTrack.activeQuality
            : this.player.audioTracks.find((track) => track.enabled)?.activeQuality;
        if (activeQuality) {
            this.convivaVideoAnalytics!.reportPlaybackMetric(
                Constants.Playback.BITRATE,
                Math.round(activeQuality.bandwidth / 1000)
            );
            if (activeQuality.averageBandwidth) {
                this.convivaVideoAnalytics!.reportPlaybackMetric(
                    Constants.Playback.AVG_BITRATE,
                    Math.round(activeQuality.averageBandwidth / 1000)
                );
            }
            const frameRate = activeVideoTrack && (activeQuality as VideoQuality).frameRate;
            if (frameRate) {
                this.convivaVideoAnalytics!.reportPlaybackMetric(Constants.Playback.RENDERED_FRAMERATE, frameRate);
            }
        }
    };

    private readonly onPlay = () => {
        this.maybeReportPlaybackRequested();
    };

    private maybeReportPlaybackRequested() {
        if (!this.playbackRequested && this.player.source !== undefined) {
            this.playbackRequested = true;
            if (!this.convivaVideoAnalytics) {
                this.initializeSession();
            }
            this.convivaVideoAnalytics!.reportPlaybackRequested(this.convivaMetadata);
            this.reportMetadata();
            if (supportsLiveMetrics()) {
                this.liveReporter = new LiveReporter(this.player, this.convivaVideoAnalytics!);
            }
        }
    }

    private maybeReportPlaybackEnded() {
        if (this.playbackRequested) {
            this.convivaVideoAnalytics?.reportPlaybackEnded();
            this.releaseSession();
            this.playbackRequested = false;
        }
    }

    private reportMetadata() {
        const streamUrl =
            this.appMetadata[Constants.STREAM_URL] ??
            this.convivaMetadata[Constants.STREAM_URL] ??
            this.player.src ??
            '';
        const assetName =
            this.customMetadata[Constants.ASSET_NAME] ??
            this.convivaMetadata[Constants.ASSET_NAME] ??
            this.currentSource?.metadata?.title ??
            'NA';
        const playerName =
            this.customMetadata[Constants.PLAYER_NAME] ?? this.convivaMetadata[Constants.PLAYER_NAME] ?? 'THEOplayer';

        const metadata: ConvivaMetadata = {
            [Constants.STREAM_URL]: streamUrl,
            [Constants.ASSET_NAME]: assetName,
            [Constants.PLAYER_NAME]: playerName,
            ...collectPlaybackConfigMetadata(this.player),
            ...collectAdDescriptionMetadata(this.player)
        };
        // While an ad is routed, `player.duration` is the ad's, so neither the content length
        // nor the stream type may be derived from it.
        if (this.isClientSideAdActive()) {
            this.contentMetadataPending = true;
        } else {
            this.contentMetadataPending = false;
            // Do not override the `isLive` value if already set by the consumer, as the value
            // is read-only for a given session.
            if (!this.customMetadata[Constants.IS_LIVE] && !this.convivaMetadata[Constants.IS_LIVE]) {
                // Only pass `isLive` property if we have a valid duration
                const streamType = calculateStreamType(this.player);
                if (streamType) {
                    metadata[Constants.IS_LIVE] = streamType;
                }
            }
            // Only pass a finite duration value, never NaN or Infinite.
            if (isFinite(this.player.duration)) {
                metadata[Constants.DURATION] = this.player.duration;
            }
        }
        this.updateContentInfo(metadata);
    }

    private isClientSideAdActive(): boolean {
        const ads = this.player.ads;
        if (!ads?.playing) {
            return false;
        }
        // Without a break, `playing` means the ad player is already routed. With one, only
        // client-side breaks make `player.duration` the ad's; server-side breaks keep the
        // stream's duration.
        const adBreak = ads.currentAdBreak;
        return adBreak == null || calculateAdType(adBreak) !== Constants.AdType.SERVER_SIDE;
    }

    private readonly onPlaying = () => {
        this.convivaVideoAnalytics?.reportPlaybackMetric(
            Constants.Playback.PLAYER_STATE,
            Constants.PlayerState.PLAYING
        );
    };

    private readonly onPause = () => {
        this.convivaVideoAnalytics?.reportPlaybackMetric(Constants.Playback.PLAYER_STATE, Constants.PlayerState.PAUSED);
    };

    private readonly onWaiting = () => {
        this.convivaVideoAnalytics?.reportPlaybackMetric(
            Constants.Playback.PLAYER_STATE,
            Constants.PlayerState.BUFFERING
        );
    };

    private readonly onSeeking = () => {
        this.convivaVideoAnalytics?.reportPlaybackMetric(Constants.Playback.SEEK_STARTED);
    };

    private readonly onSeeked = () => {
        this.convivaVideoAnalytics?.reportPlaybackMetric(Constants.Playback.SEEK_ENDED);
    };

    private readonly onError = (errorEvent: ErrorEvent) => {
        const metadata: ConvivaMetadata = {};
        if (
            Number.isNaN(this.player.duration) ||
            (this.isClientSideAdActive() &&
                this.customMetadata[Constants.DURATION] == null &&
                this.convivaMetadata[Constants.DURATION] == null)
        ) {
            metadata[Constants.DURATION] = -1;
        }
        const error = errorEvent.errorObject;

        // Report error details in a separate event, which should be passed a flat <String, String> map.
        const errorDetails = this.errorReportBuilder?.withPlayerBuffer().withErrorDetails(error).build();
        if (errorDetails) {
            this.convivaVideoAnalytics?.reportPlaybackEvent('ErrorDetailsEvent', errorDetails);
        }
        this.convivaVideoAnalytics?.reportPlaybackFailed(error?.message ?? 'Fatal error occurred', metadata);

        this.releaseSession();
    };

    private readonly onManifestError = (event: PlayerEvent<'manifesterror'>) => {
        this.reportLoadingError('Manifest', event);
    };

    private readonly onSegmentError = (event: PlayerEvent<'segmenterror'>) => {
        this.reportLoadingError('Segment', event);
    };

    private reportLoadingError(kind: string, event: LoadingErrorEvent) {
        // Report the first failed attempt only; retries of the same request are not reported.
        if ((event.retryCount ?? 0) > 0) {
            return;
        }
        const status = event.statusCode !== undefined ? ` (HTTP ${event.statusCode})` : '';
        this.convivaVideoAnalytics?.reportPlaybackError(
            `${kind} loading error${status}`,
            Constants.ErrorSeverity.WARNING
        );
    }

    private readonly onSegmentNotFound = () => {
        this.convivaVideoAnalytics?.reportPlaybackError(
            'A Video Playback Failure has occurred: Segment not found',
            Constants.ErrorSeverity.WARNING
        );
    };

    private readonly onNetworkOffline = () => {
        // Report one warning per outage, until the manifest is back online.
        if (this.manifestOfflineReported) {
            return;
        }
        this.manifestOfflineReported = true;
        this.convivaVideoAnalytics?.reportPlaybackError(
            'A Video Playback Failure has occurred: Waiting for the manifest to come back online',
            Constants.ErrorSeverity.WARNING
        );
    };

    private readonly onNetworkOnline = () => {
        this.manifestOfflineReported = false;
    };

    // eslint-disable-next-line class-methods-use-this
    private readonly onVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
            Analytics.reportAppForegrounded();
        } else {
            Analytics.reportAppBackgrounded();
        }
    };

    private readonly onBeforeUnload = () => {
        this.maybeReportPlaybackEnded();
    };

    private readonly onSourceChange = () => {
        this.maybeReportPlaybackEnded();
        this.currentSource = this.player.source;
        this.manifestOfflineReported = false;
        // Move the metadata held back for the new load into the current one, unless a newer
        // source was assigned in between and superseded it.
        this.customMetadata = this.upcomingSource === this.player.source ? (this.upcomingSourceMetadata ?? {}) : {};
        this.upcomingSourceMetadata = undefined;
        this.appMetadata = this.upcomingSource === this.player.source ? (this.upcomingAppMetadata ?? {}) : {};
        this.upcomingAppMetadata = undefined;
        this.upcomingSource = undefined;
        this.contentMetadataPending = false;
    };

    private readonly onTimeUpdate = () => {
        // A content `timeupdate` is the first signal that content is routed and progressing:
        // ad integrations can dispatch `playing` and even `adbreakend` while the ad player
        // still owns playback and `duration`.
        if (this.contentMetadataPending && this.playbackRequested && !this.isClientSideAdActive()) {
            this.reportMetadata();
        }
    };

    private readonly onCurrentSourceChange = (event: CurrentSourceChangeEvent) => {
        // Do not override `encoding_type` value if already set by the customer.
        // `currentsourcechange` fires before `sourcechange`, so while a change is pending the
        // metadata for the new load is still in `upcomingSourceMetadata`.
        const appMetadata = this.appMetadataForCurrentLoad();
        const configuredEncodingType =
            appMetadata?.[CustomConstants.ENCODING_TYPE] ?? this.convivaMetadata[CustomConstants.ENCODING_TYPE];
        const encodingType = configuredEncodingType ?? calculateEncodingType(event.currentSource);
        if (encodingType) {
            this.updateContentInfo({ [CustomConstants.ENCODING_TYPE]: encodingType });
        }
    };

    private readonly onEnded = () => {
        this.convivaVideoAnalytics?.reportPlaybackMetric(
            Constants.Playback.PLAYER_STATE,
            Constants.PlayerState.STOPPED
        );
        this.maybeReportPlaybackEnded();
    };

    private readonly onDurationChange = () => {
        // Report updated metadata now that we know the duration & streamType.
        this.reportMetadata();
    };

    private readonly onDestroy = () => {
        this.destroy();
    };

    private releaseSession(): void {
        this.contentMetadataPending = false;

        this.adReporter?.destroy();
        this.uplynkAdReporter?.destroy();
        this.yospaceAdReporter?.destroy();
        this.THEOliveReporter?.destroy();
        this.liveReporter?.destroy();
        this.adReporter = undefined;
        this.uplynkAdReporter = undefined;
        this.yospaceAdReporter = undefined;
        this.THEOliveReporter = undefined;
        this.liveReporter = undefined;

        this.convivaAdAnalytics?.release();
        this.convivaVideoAnalytics?.release();
        this.convivaAdAnalytics = undefined;
        this.convivaVideoAnalytics = undefined;
    }

    destroy(): void {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.maybeReportPlaybackEnded();
        // Release this connector's own analytics, also when it never started playing.
        this.releaseSession();
        this.removeEventListeners();
        this.errorReportBuilder?.destroy();
        this.customMetadata = {};
        this.upcomingSourceMetadata = undefined;
        this.appMetadata = {};
        this.upcomingAppMetadata = undefined;
        this.upcomingSource = undefined;
        releaseAnalytics();
    }
}
