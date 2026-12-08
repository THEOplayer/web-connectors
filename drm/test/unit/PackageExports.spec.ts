// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const packageName = '@theoplayer/drm-connector-web';
const root = new URL('../../', import.meta.url);
const dist = new URL('dist/', root);
const vendorNamespaces = {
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

describe('DRM package exports', () => {
    it('resolves the root and each vendor to their ESM, UMD, and declaration files', () => {
        const entries = [
            { name: packageName, fileName: 'drm-connector', types: 'types/index.d.ts' },
            ...Object.keys(vendorNamespaces).map((vendor) => ({
                name: `${packageName}/${vendor}`,
                fileName: vendor,
                types: `types/${vendor}/index.d.ts`
            }))
        ];

        // Use Node's resolver instead of Vite's resolver for the package export conditions.
        const esmPaths: string[] = JSON.parse(
            execFileSync(
                process.execPath,
                [
                    '--input-type=module',
                    '--eval',
                    'console.log(JSON.stringify(process.argv.slice(1).map((name) => import.meta.resolve(name))))',
                    ...entries.map(({ name }) => name)
                ],
                { cwd: fileURLToPath(root), encoding: 'utf8' }
            )
        );
        const require = createRequire(new URL('package.json', root));
        for (const [index, { name, fileName, types }] of entries.entries()) {
            const esm = new URL(`${fileName}.esm.js`, dist);
            const umd = new URL(`${fileName}.umd.js`, dist);
            const declarations = new URL(types, dist);
            const resolved = ts.resolveModuleName(
                name,
                fileURLToPath(import.meta.url),
                { moduleResolution: ts.ModuleResolutionKind.Bundler },
                ts.sys
            );

            expect(esmPaths[index]).toBe(esm.href);
            expect(require.resolve(name)).toBe(fileURLToPath(umd));
            expect(resolved.resolvedModule?.resolvedFileName).toBe(fileURLToPath(declarations));
            for (const file of [esm, umd, declarations]) {
                expect(existsSync(file)).toBe(true);
            }
        }
    });

    it('exports the integration IDs used by each vendor configuration', () => {
        const vendors = [
            ['axinom', 'AxinomIntegrationId', 'AxinomDrmConfiguration', 'axinom'],
            ['azure', 'AzureIntegrationId', 'AzureDrmConfiguration', 'azure'],
            ['castlabs', 'CastLabsIntegrationId', 'CastLabsDrmConfiguration', 'drmtoday'],
            ['comcast', 'ComcastIntegrationId', 'ComcastDrmConfiguration', 'comcast'],
            ['ezdrm', 'EzdrmIntegrationId', 'EzdrmDrmConfiguration', 'ezdrm'],
            ['irdeto', 'IrdetoIntegrationId', 'IrdetoControlConfiguration', 'irdeto'],
            ['keyos', 'KeyOSIntegrationId', 'KeyOSDrmConfiguration', 'keyos'],
            ['nagra', 'NagraIntegrationId', 'NagraDrmConfiguration', 'nagra'],
            ['titanium', 'TitaniumIntegrationId', 'TitaniumDrmConfiguration', 'titanium'],
            ['verimatrix', 'VerimatrixIntegrationId', 'VerimatrixCoreDrmConfiguration', 'verimatrix'],
            ['vudrm', 'VudrmIntegrationId', 'VudrmDrmConfiguration', 'vudrm']
        ].map(([vendor, alias, config, id]) => ({
            path: fileURLToPath(new URL(`types/${vendor}/index.d.ts`, dist)),
            alias,
            config,
            id
        }));
        const program = ts.createProgram(
            vendors.map(({ path }) => path),
            { moduleResolution: ts.ModuleResolutionKind.Bundler, types: [] }
        );
        const checker = program.getTypeChecker();
        for (const { path, alias, config, id } of vendors) {
            const module = checker.getSymbolAtLocation(program.getSourceFile(path)!);
            const exports = checker.getExportsOfModule(module!);
            const idType = checker.getDeclaredTypeOfSymbol(exports.find(({ name }) => name === alias)!);
            const configType = checker.getDeclaredTypeOfSymbol(exports.find(({ name }) => name === config)!);
            expect(idType.isStringLiteral() && idType.value, alias).toBe(id);
            const integration = configType.getProperty('integration')!;
            expect(checker.getTypeOfSymbolAtLocation(integration, integration.valueDeclaration!), config).toBe(idType);
        }
    });

    it.each(['TypeUtils.ts', 'FairplayUtils.ts'])('emits %s in one shared ESM chunk', (source) => {
        const sourceMaps = readdirSync(dist, { encoding: 'utf8', recursive: true })
            .filter((file) => file.endsWith('.js.map') && !file.endsWith('.umd.js.map'))
            .map((file) => ({
                file,
                sources: JSON.parse(readFileSync(new URL(file, dist), 'utf8')).sources as string[]
            }));
        const emittedCopies = sourceMaps.filter(({ sources }) =>
            sources.some((path) => path.endsWith(`/utils/${source}`))
        );

        expect(emittedCopies.map(({ file }) => file)).toEqual([expect.stringMatching(/^chunks[/\\]/)]);
    });

    it('loads vendor UMD scripts independently into the same browser namespace', () => {
        const context = { THEOplayer: {}, THEOplayerDrmConnector: {} as Record<string, unknown> };
        for (const [vendor, namespace] of Object.entries(vendorNamespaces)) {
            runInNewContext(readFileSync(new URL(`${vendor}.umd.js`, dist), 'utf8'), context);
            expect(Object.keys(context.THEOplayerDrmConnector[namespace] as object)).not.toHaveLength(0);
        }

        runInNewContext(readFileSync(new URL('drm-connector.umd.js', dist), 'utf8'), context);
        expect(context.THEOplayerDrmConnector).toHaveProperty('AxinomDrmWidevineContentProtectionIntegrationFactory');
        for (const namespace of Object.values(vendorNamespaces)) {
            expect(context.THEOplayerDrmConnector).toHaveProperty(namespace);
        }
    });
});
