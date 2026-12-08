import type { VudrmDrmConfiguration } from './VudrmDrmConfiguration';

/** Checks whether the configuration includes a VuDRM token. */
export function isVudrmDRMConfiguration(configuration: VudrmDrmConfiguration): boolean {
    return configuration.integrationParameters.token !== undefined;
}
