import type { DRMConfiguration } from 'theoplayer';
import type { VerimatrixCoreIntegrationParameters } from './VerimatrixCoreIntegrationParameters';

/**
 * The identifier of the Ezdrm integration.
 */
export type VerimatrixIntegrationId = 'verimatrix';

/**
 * Describes the configuration of the Verimatrix Core DRM integration.
 *
 * ```
 * const drmConfiguration = {
 *      integration : 'verimatrix',
 *      fairplay: {
 *          certificateURL: 'yourCertificateUrl',
 *          licenseAcquisitionURL: 'yourLicenseAcquisitionURL'
 *      }
 * }
 * ```
 */
export interface VerimatrixCoreDrmConfiguration extends DRMConfiguration {
    /**
     * The identifier of the DRM integration.
     */
    integration: VerimatrixIntegrationId;

    integrationParameters: VerimatrixCoreIntegrationParameters;
}
