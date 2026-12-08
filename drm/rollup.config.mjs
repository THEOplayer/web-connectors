import { readFileSync } from 'node:fs';
import typescript from '@rollup/plugin-typescript';
import { defineConfig } from 'rollup';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const globalName = 'THEOplayerDrmConnector';
const vendorNames = {
    axinom: 'Axinom',
    azure: 'Azure',
    castlabs: 'CastLabs',
    comcast: 'Comcast',
    ezdrm: 'EZDRM',
    irdeto: 'Irdeto',
    keyos: 'KeyOS',
    nagra: 'Nagra',
    titanium: 'Titanium',
    verimatrix: 'Verimatrix',
    vudrm: 'VuDRM'
};
const entries = {
    'drm-connector': 'src/index.ts',
    ...Object.fromEntries(Object.keys(vendorNames).map((vendor) => [vendor, `src/${vendor}/index.ts`]))
};
const banner = `
/**
 * THEOplayer DRM Connectors v${version}
 */`.trim();

const external = ['theoplayer'];
const output = {
    dir: 'dist',
    indent: false,
    banner,
    sourcemap: true,
    interop: 'auto'
};

export default defineConfig([
    // Build ESM entries together so they can share chunks. Emit declarations only here.
    {
        input: entries,
        external,
        plugins: [typescript({ tsconfig: 'tsconfig.json' })],
        output: {
            ...output,
            format: 'esm',
            entryFileNames: '[name].esm.js',
            chunkFileNames: 'chunks/[name]-[hash].js'
        }
    },
    // UMD scripts must work independently and preserve the namespace of any earlier script.
    ...Object.entries(entries).map(([entry, input]) => ({
        input,
        external,
        plugins: [typescript({ tsconfig: 'tsconfig.json', declaration: false, declarationDir: undefined })],
        output: {
            ...output,
            format: 'umd',
            entryFileNames: `${entry}.umd.js`,
            name: entry in vendorNames ? `${globalName}.${vendorNames[entry]}` : globalName,
            extend: true,
            globals: { theoplayer: 'THEOplayer' }
        }
    }))
]);
