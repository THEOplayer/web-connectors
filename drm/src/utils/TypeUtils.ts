import { utils } from 'theoplayer';

/** Serializes an object as UTF-8 JSON bytes. */
export function fromObjectToUint8Array(obj: { [key: string]: any }): Uint8Array {
    return new TextEncoder().encode(JSON.stringify(obj));
}

/** Serializes an object as Base64-encoded JSON. */
export function fromObjectToBase64String(obj: { [key: string]: any }): string {
    return fromStringToBase64String(JSON.stringify(obj));
}

/** Encodes a string as UTF-8 bytes. */
export function fromStringToUint8Array(str: string): Uint8Array {
    return new TextEncoder().encode(str);
}

/** Encodes a binary string as Base64. */
export function fromStringToBase64String(str: string): string {
    return btoa(str);
}

/** Decodes a Base64 string into a binary string. */
export function fromBase64StringToString(str: string): string {
    return atob(str);
}

/** Decodes a Base64 string into an ArrayBuffer. */
export function fromBase64StringToArrayBuffer(str: string): ArrayBuffer {
    return Uint8Array.from(fromBase64StringToString(str), (c) => c.charCodeAt(0)).buffer;
}

/** Converts a byte array to a plain array of numbers. */
export function fromUint8ArrayToNumberArray(array: Uint8Array): number[] {
    return Array.from(new Uint8Array(array));
}

/** Encodes a byte array as Base64. */
export function fromUint8ArrayToBase64String(array: Uint8Array): string {
    return utils.base64.encode(new Uint8Array(array));
}

/** Decodes a Base64 string into an ArrayBuffer-backed byte array. */
export function fromBase64StringToUint8Array(str: string): Uint8Array<ArrayBuffer> {
    return new Uint8Array(utils.base64.decode(str));
}

/** Decodes a byte array as UTF-8. */
export function fromUint8ArrayToString(array: Uint8Array): string {
    return new TextDecoder().decode(array);
}

/** Parses UTF-8 JSON bytes as an object. */
export function fromUint8ArrayToObject(array: Uint8Array): { [key: string]: any } {
    return JSON.parse(new TextDecoder().decode(array));
}

/** Decodes UTF-8 bytes as a string. */
export function fromUint8ArrayToUtf8String(array: Uint8Array): string {
    return new TextDecoder('utf-8').decode(array);
}
