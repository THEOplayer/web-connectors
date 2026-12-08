import { describe, expect, it } from 'vitest';
import { AxinomDrmWidevineContentProtectionIntegration } from '../../../src/axinomdrm/AxinomDrmWidevineContentProtectionIntegration';
import { makeLicenseRequest } from '../LicenseTestUtils';

describe('Axinom Widevine', () => {
    it('uses the configured license URL and adds the token without removing existing headers', async () => {
        const licenseAcquisitionURL = 'https://axinom.example/license';
        const connector = new AxinomDrmWidevineContentProtectionIntegration({
            integration: 'axinom',
            integrationParameters: { token: 'axinom-token' },
            widevine: { licenseAcquisitionURL }
        });

        expect(await connector.onLicenseRequest(makeLicenseRequest())).toMatchObject({
            url: licenseAcquisitionURL,
            headers: { 'X-Test': 'preserved', 'X-AxDRM-Message': 'axinom-token' }
        });
    });
});
