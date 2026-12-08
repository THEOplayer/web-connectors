import type { CastLabsDrmConfiguration } from './CastLabsDrmConfiguration';

/** Checks whether the configuration includes the required DRMtoday identifiers. */
export function isCastLabsDrmDRMConfiguration(configuration: CastLabsDrmConfiguration): boolean {
    return (
        configuration.integrationParameters.merchant !== undefined &&
        configuration.integrationParameters.sessionId !== undefined &&
        configuration.integrationParameters.userId !== undefined
    );
}
