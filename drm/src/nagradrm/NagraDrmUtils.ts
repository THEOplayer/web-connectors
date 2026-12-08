import type { NagraDrmConfiguration } from './NagraDrmConfiguration';

/** Checks whether the configuration includes a Nagra token. */
export function isNagraDrmDRMConfiguration(configuration: NagraDrmConfiguration): boolean {
    return configuration.integrationParameters.token !== undefined;
}
