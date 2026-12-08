import type { LicenseRequest, LicenseResponse } from 'theoplayer';
import { describe, expect, it } from 'vitest';
import { AxinomDrmWidevineContentProtectionIntegration } from '../../src/axinomdrm/AxinomDrmWidevineContentProtectionIntegration';
import { AzureDrmFairplayContentProtectionIntegration } from '../../src/azuredrm/AzureDrmFairplayContentProtectionIntegration';
import { IrdetoControlFairplayContentProtectionIntegration } from '../../src/irdetocontrol/IrdetoControlFairplayContentProtectionIntegration';

function makeLicenseRequest(body: Uint8Array | null = null): LicenseRequest {
    return {
        body,
        fairplaySkdUrl: undefined,
        headers: { 'X-Test': 'preserved' },
        method: 'POST',
        url: 'https://initial.example/license',
        useCredentials: false
    };
}

function makeLicenseResponse(body: Uint8Array): LicenseResponse {
    const request = makeLicenseRequest();
    return { request, body, headers: {}, status: 200, statusText: 'OK', url: request.url };
}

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

describe('Irdeto Control FairPlay', () => {
    it('returns the response bytes in an ArrayBuffer-backed view', async () => {
        const connector = new IrdetoControlFairplayContentProtectionIntegration({ integration: 'irdetocontrol' });
        const bytes = new Uint8Array(new SharedArrayBuffer(4));
        bytes.set([0, 7, 9, 0]);

        const result = await connector.onLicenseResponse!(makeLicenseResponse(bytes.subarray(1, 3)));

        expect(result).toEqual(Uint8Array.of(7, 9));
        expect(result).toHaveProperty('buffer', expect.any(ArrayBuffer));
    });
});
