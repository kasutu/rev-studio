// Browser preview for development. The gauges need Skia's WebAssembly loaded before anything draws.
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { registerRootComponent } from 'expo';

LoadSkiaWeb({ locateFile: () => '/canvaskit.wasm' }).then(async () => registerRootComponent((await import('./App')).default));
