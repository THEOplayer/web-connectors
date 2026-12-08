import type { DRMConfiguration } from 'theoplayer';

/**
 * The identifier of the legacy {@link AzureDrmConfiguration | Azure Media Services DRM integration}.
 */
export type AzureIntegrationId = 'azure';

/**
 * Configuration for the legacy Azure Media Services DRM integration. Azure Media Services retired on June 30, 2024.
 * Compatible servers must accept Bearer-token authentication for license requests and, for FairPlay,
 * support the certificate and SPC/CKC exchange used by Azure Media Services.
 */
export interface AzureDrmConfiguration extends DRMConfiguration {
    /**
     * The identifier of the DRM integration.
     */
    integration: AzureIntegrationId;

    /**
     * An object of key/value pairs which can be used to pass in specific parameters related to a source into a
     * ContentProtectionIntegration.
     */
    integrationParameters: {
        /**
         * The Azure Media Services Authorization Token.
         *
         * <br/> - This token will be used for the license request.
         */
        token: string;
    };
}
