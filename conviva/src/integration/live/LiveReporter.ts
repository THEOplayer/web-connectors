import type { ChromelessPlayer } from 'theoplayer';
import { Constants, type VideoAnalytics } from '../../utils/ConvivaSdk';
import { calculateAdType, calculateIsAtLiveEdge, calculateLiveLatency } from '../../utils/Utils';

// Conviva recommends reporting LIVE_LATENCY every 5 seconds.
const LIVE_LATENCY_INTERVAL = 5000;

export class LiveReporter {
    private readonly player: ChromelessPlayer;
    private readonly convivaVideoAnalytics: VideoAnalytics;
    private isAtLiveEdge: boolean | undefined;
    private liveLatencyTimer: ReturnType<typeof setInterval> | undefined;

    constructor(player: ChromelessPlayer, videoAnalytics: VideoAnalytics) {
        this.player = player;
        this.convivaVideoAnalytics = videoAnalytics;
        this.addEventListeners();
        this.liveLatencyTimer = setInterval(this.reportLiveLatency, LIVE_LATENCY_INTERVAL);
        if (!player.paused && player.readyState >= 3 /*HAVE_FUTURE_DATA*/) {
            this.updateLiveEdge();
        }
    }

    private isInClientSideAdBreak(): boolean {
        const adBreak = this.player.ads?.currentAdBreak;
        return !!adBreak && calculateAdType(adBreak) === Constants.AdType.CLIENT_SIDE;
    }

    private readonly reportLiveLatency = () => {
        if (this.isInClientSideAdBreak()) {
            return;
        }
        const latency = calculateLiveLatency(this.player);
        if (latency !== undefined) {
            this.convivaVideoAnalytics.reportPlaybackMetric(Constants.Playback.LIVE_LATENCY, latency);
        }
    };

    private updateLiveEdge(duringAdBreakEnd = false): void {
        const isAtLiveEdge = calculateIsAtLiveEdge(this.player);
        if (
            isAtLiveEdge === undefined ||
            isAtLiveEdge === this.isAtLiveEdge ||
            (!duringAdBreakEnd && this.isInClientSideAdBreak())
        ) {
            return;
        }
        this.isAtLiveEdge = isAtLiveEdge;
        this.convivaVideoAnalytics.reportPlaybackMetric(Constants.Playback.IS_AT_LIVE_EDGE, isAtLiveEdge);
    }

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

    // Changes are ignored during a client-side ad break, so re-check once it ends.
    private readonly onAdBreakEnd = () => {
        this.updateLiveEdge(true);
    };

    private addEventListeners(): void {
        this.player.addEventListener('pause', this.onPause);
        this.player.addEventListener('playing', this.onPlaying);
        this.player.addEventListener('seeked', this.onSeeked);
        this.player.ads?.addEventListener('adbreakend', this.onAdBreakEnd);
    }

    private removeEventListeners(): void {
        this.player.removeEventListener('pause', this.onPause);
        this.player.removeEventListener('playing', this.onPlaying);
        this.player.removeEventListener('seeked', this.onSeeked);
        this.player.ads?.removeEventListener('adbreakend', this.onAdBreakEnd);
    }

    destroy(): void {
        this.removeEventListeners();
        if (this.liveLatencyTimer !== undefined) {
            clearInterval(this.liveLatencyTimer);
            this.liveLatencyTimer = undefined;
        }
    }
}
