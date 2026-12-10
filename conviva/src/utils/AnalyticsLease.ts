import { Analytics, type ConvivaOptions, type ConvivaUtils } from './ConvivaSdk';

// `Conviva.Analytics` is a page-wide singleton: only the first `init` applies, while `release`
// tears down reporting for every connector on the page. Lease it instead, so the SDK is
// initialized once and released only when the last connector is destroyed.
let leaseCount = 0;

export function acquireAnalytics(customerKey: string, callbackFunctions: ConvivaUtils, options: ConvivaOptions): void {
    if (leaseCount === 0) {
        Analytics.init(customerKey, callbackFunctions, options);
    }
    leaseCount++;
}

export function releaseAnalytics(): void {
    leaseCount--;
    if (leaseCount === 0) {
        Analytics.release();
    }
}
