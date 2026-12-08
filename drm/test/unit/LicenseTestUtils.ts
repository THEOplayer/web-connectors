import type { LicenseRequest, LicenseResponse } from 'theoplayer';

/** Creates a license request with an optional payload. */
export function makeLicenseRequest(body: Uint8Array | null = null): LicenseRequest {
    return {
        body,
        fairplaySkdUrl: undefined,
        headers: { 'X-Test': 'preserved' },
        method: 'POST',
        url: 'https://initial.example/license',
        useCredentials: false
    };
}

/** Creates a successful license response with the given payload. */
export function makeLicenseResponse(body: Uint8Array): LicenseResponse {
    const request = makeLicenseRequest();
    return { request, body, headers: {}, status: 200, statusText: 'OK', url: request.url };
}
