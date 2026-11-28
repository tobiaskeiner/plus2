import { exportBackup } from '#lib/server/backup.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	const day = new Date().toISOString().slice(0, 10);
	return new Response(JSON.stringify(exportBackup(), null, '\t'), {
		headers: {
			'content-type': 'application/json',
			'content-disposition': `attachment; filename="plus2-backup-${day}.json"`,
			'cache-control': 'no-store'
		}
	});
};
