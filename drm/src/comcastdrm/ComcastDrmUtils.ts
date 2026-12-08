import type { ComcastDrmConfiguration } from './ComcastDrmConfiguration';

/** Checks whether the configuration includes the required Comcast credentials. */
export function isComcastDrmDRMConfiguration(configuration: ComcastDrmConfiguration): boolean {
    return (
        configuration.integrationParameters.token !== undefined &&
        configuration.integrationParameters.releasePid !== undefined &&
        configuration.integrationParameters.account !== undefined
    );
}
