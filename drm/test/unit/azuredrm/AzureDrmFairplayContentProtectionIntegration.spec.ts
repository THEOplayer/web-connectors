import { describe, expect, it } from 'vitest';
import { AzureDrmFairplayContentProtectionIntegration } from '../../../src/azuredrm/AzureDrmFairplayContentProtectionIntegration';
import { makeLicenseRequest, makeLicenseResponse } from '../LicenseTestUtils';

describe('Azure FairPlay', () => {
    const licenseAcquisitionURL = 'https://azure.example/license';
    const configuration = {
        integration: 'azure' as const,
        integrationParameters: { token: 'azure-token' },
        fairplay: { licenseAcquisitionURL, certificateURL: 'https://azure.example/certificate' }
    };

    it('encodes the challenge and asset ID as form fields', async () => {
        const connector = new AzureDrmFairplayContentProtectionIntegration(configuration);
        connector.extractFairplayContentId('skd://asset?asset /&');

        expect(await connector.onLicenseRequest(makeLicenseRequest(Uint8Array.of(0xfb, 0xff)))).toMatchObject({
            url: licenseAcquisitionURL,
            headers: { 'X-Test': 'preserved', Authorization: 'Bearer azure-token' },
            body: new TextEncoder().encode('spc=%2B%2F8%3D&assetId=asset%20%2F%26')
        });
    });

    it.each([' AAH/\n', ' <ckc>AAH/</ckc>\n'])('decodes the CKC response %j', async (response) => {
        const connector = new AzureDrmFairplayContentProtectionIntegration(configuration);
        const result = await connector.onLicenseResponse!(makeLicenseResponse(new TextEncoder().encode(response)));

        expect(result).toEqual(Uint8Array.of(0, 1, 255));
    });
});
