import type { ChromelessPlayer, TypedSource } from 'theoplayer';
import { Constants, type VideoAnalytics } from '../../utils/ConvivaSdk';
import { calculateAdType, calculateIsAtLiveEdge, calculateLiveLatency } from '../../utils/Utils';

// Conviva recommends reporting LIVE_LATENCY every 5 seconds.
const LIVE_LATENCY_INTERVAL = 5000;

export class LiveReporter {
    private readonly player: ChromelessPlayer;
    private readonly convivaVideoAnalytics: VideoAnalytics;
    private readonly liveEdgeThreshold: number;
    private readonly currentSource: () => TypedSource | undefined;
    private isAtLiveEdge: boolean | undefined;
    private liveLatencyTimer: ReturnType<typeof setInterval> | undefined;

    constructor(
        player: ChromelessPlayer,
        videoAnalytics: VideoAnalytics,
        liveEdgeThreshold: number,
        currentSource: () => TypedSource | undefined
    ) {
        this.player = player;
        this.convivaVideoAnalytics = videoAnalytics;
        this.liveEdgeThreshold = liveEdgeThreshold;
        this.currentSource = currentSource;
        this.addEventListeners();
        this.liveLatencyTimer = setInterval(this.reportLiveLatency, LIVE_LATENCY_INTERVAL);
        this.updateLiveEdge();
    }

    private isInClientSideAdBreak(): boolean {
        const adBreak = this.player.ads?.currentAdBreak;
        return !!adBreak && calculateAdType(adBreak) === Constants.AdType.CLIENT_SIDE;
    }

    private readonly reportLiveLatency = () => {
        if (this.isInClientSideAdBreak()) {
            return;
        }
        const latency = calculateLiveLatency(this.player, this.currentSource());
        if (latency !== undefined) {
            this.convivaVideoAnalytics.reportPlaybackMetric(Constants.Playback.LIVE_LATENCY, latency);
        }
    };

    private updateLiveEdge(): void {
        const isAtLiveEdge = calculateIsAtLiveEdge(this.player, this.liveEdgeThreshold);
        if (isAtLiveEdge === undefined || isAtLiveEdge === this.isAtLiveEdge || this.isInClientSideAdBreak()) {
            return;
        }
        this.isAtLiveEdge = isAtLiveEdge;
        this.convivaVideoAnalytics.reportPlaybackMetric(Constants.Playback.IS_AT_LIVE_EDGE, isAtLiveEdge);
    }

    private readonly onLiveKnown = () => {
        if (this.isAtLiveEdge === undefined) {
            this.updateLiveEdge();
        }
    };

    private readonly onPause = () => {
        this.updateLiveEdge();
    };

    private readonly onPlaying = () => {
        if (this.isAtLiveEdge !== true) {
            this.updateLiveEdge();
        }
    };

    private readonly onSeeked = () => {
        if (!this.player.paused) {
            this.updateLiveEdge();
        }
    };

    private addEventListeners(): void {
        this.player.addEventListener('durationchange', this.onLiveKnown);
        this.player.addEventListener('loadedmetadata', this.onLiveKnown);
        this.player.addEventListener('pause', this.onPause);
        this.player.addEventListener('playing', this.onPlaying);
        this.player.addEventListener('seeked', this.onSeeked);
    }

    private removeEventListeners(): void {
        this.player.removeEventListener('durationchange', this.onLiveKnown);
        this.player.removeEventListener('loadedmetadata', this.onLiveKnown);
        this.player.removeEventListener('pause', this.onPause);
        this.player.removeEventListener('playing', this.onPlaying);
        this.player.removeEventListener('seeked', this.onSeeked);
    }

    destroy(): void {
        this.removeEventListeners();
        if (this.liveLatencyTimer !== undefined) {
            clearInterval(this.liveLatencyTimer);
            this.liveLatencyTimer = undefined;
        }
    }
}
