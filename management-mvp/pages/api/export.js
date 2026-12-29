import handler from '../../api/export';
export default handler;
export const config = { api: { responseLimit: false, bodyParser: { sizeLimit: '1mb' } }, maxDuration: 120 };
