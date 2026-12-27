import { relay } from '@/lib/pcRelay';

export const maxDuration = 60;

type Ctx = { params: Promise<{ path: string[] }> };
const go = async (request: Request, { params }: Ctx) => relay(request, (await params).path.join('/'));

export { go as GET, go as POST };
