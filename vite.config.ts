import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';

/**
 * cubejs wraps each file in `(function () { … }).call(this)` and looks for `this.Cube`.
 * Bundled as an ES module (the browser's scramble worker) `this` is undefined there, so
 * hand it the global object instead.
 */
const cubejsThis = (): Plugin => ({
	name: 'plus2:cubejs-this',
	transform(code, id) {
		if (!/[\\/]cubejs[\\/]lib[\\/]/.test(id)) return;
		return { code: code.replaceAll('}).call(this);', '}).call(globalThis);'), map: null };
	}
});

export default defineConfig({
	plugins: [
		cubejsThis(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			adapter: adapter()
		})
	],
	// the scramble worker (src/lib/scramble.worker.ts) is a module worker
	worker: { format: 'es', plugins: () => [cubejsThis()] }
});
