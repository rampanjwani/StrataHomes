import { warmRenderer } from './renderChannel'

// Begin WebGL initialization before parsing the UI bundle. Keep the matching
// still in the HTML until React mounts, even on the local-renderer path.
warmRenderer()
void import('./main')
