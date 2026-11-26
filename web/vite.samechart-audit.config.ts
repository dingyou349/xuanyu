import { mergeConfig } from 'vite';
import base from './vite.config';

// Dedicated read-only audit server: concurrent edits must not navigate its page.
export default mergeConfig(base, { server: { hmr: false, watch: { ignored: ['**'] } } });
