import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
    return res.status(410).json({
        error: 'This legacy endpoint has been retired. Public RSVP submissions and notifications are handled by /api/public/rsvp.',
    });
}
