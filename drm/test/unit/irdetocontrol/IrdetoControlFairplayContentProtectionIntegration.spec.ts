import { describe, expect, it } from 'vitest';
import { IrdetoControlFairplayContentProtectionIntegration } from '../../../src/irdetocontrol/IrdetoControlFairplayContentProtectionIntegration';
import { makeLicenseResponse } from '../LicenseTestUtils';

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
