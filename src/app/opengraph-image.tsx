import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';

export const alt = 'QuickWeds wedding website, planner and RSVP dashboard on three phones';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default async function OpenGraphImage() {
  const phones = await readFile(path.join(process.cwd(), 'public/quickweds-phones.png'), 'base64');

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(115deg, #FCE2E7 0%, #FFFCFA 45%, #FFFCFA 55%, #FCE2E7 100%)',
        }}
      >
        {/* Keep the three phones inside the central 630px square for comment previews. */}
        <img src={`data:image/png;base64,${phones}`} width={580} height={580} alt={alt} />
      </div>
    ),
    size,
  );
}
