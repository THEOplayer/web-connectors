# drm-connector-web

A collection of DRM connectors for the THEOplayer Web SDK:
- Axinom DRM
- Microsoft Azure DRM
- CastLabs DRMtoday
- Comcast DRM
- EZDRM (only for Fairplay, as Widevine and PlayReady can use the default implementation)
- Irdeto Control
- BuyDRM KeyOS
- Nagra DRM
- Vualto VuDRM
- Verimatrix MultiDRM Core DRM
- Arris Titanium DRM

## Prerequisites

The connector requires THEOplayer Web SDK 7, 8, 9, 10, or 11 and an account with the DRM provider you use.

## Installation

Install using your favorite package manager for Node (such as `npm` or `yarn`):

### Install via npm

```bash
npm install @theoplayer/drm-connector-web
```

### Install via yarn

```bash
yarn add @theoplayer/drm-connector-web
```

## Usage
Register the connector for your DRM provider and key system before assigning the player source.
This example uses Axinom Widevine:

* Add as a regular script

```html
<script type="text/javascript" src="path/to/drm-connector.umd.js"></script>
<script type="text/javascript">
    // This registers the Widevine connector for Axinom DRM.
    THEOplayer.registerContentProtectionIntegration(
        'axinom',
        'widevine',
        new THEOplayerDrmConnector.AxinomDrmWidevineContentProtectionIntegrationFactory()
    );
</script>
```

* Add as an ES2015 module

```html
<script type="module">
    import { AxinomDrmWidevineContentProtectionIntegrationFactory } from "path/to/drm-connector.esm.js";
    THEOplayer.registerContentProtectionIntegration(
        'axinom',
        'widevine',
        new AxinomDrmWidevineContentProtectionIntegrationFactory()
    );
</script>
```

Set the integration ID and parameters for your source:

```javascript
player.source = {
    sources: [
        {
            src: '<insert-your-stream-here>',
            contentProtection: {
                integration: 'axinom',
                integrationParameters: {
                    // This is specific for Axinom.
                    token: '<insert-your-axinom-token-here>'
                },
                widevine: { ... },
                playready: { ... },
                fairplay: { ... }
            }
        }
    ]
};
```

## Demo pages

From the repository root, run `npm run build --workspace drm` and `npm run serve --workspace drm`.
Open a demo from `drm/test/<provider>/` and use a compatible browser, a THEOplayer license,
and a working stream and license configuration for that provider and key system.
