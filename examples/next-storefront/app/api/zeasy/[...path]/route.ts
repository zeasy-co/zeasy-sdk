import { createBff } from '@zeasy-co/sdk/bff';
import { zeasyConfig } from '../../../../lib/zeasy';

export const dynamic = 'force-dynamic';

const handler = createBff({ ...zeasyConfig, basePath: '/api/zeasy' });

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
