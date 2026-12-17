'use client';

import { ListVideo, Play } from 'lucide-react';
import { useRef, useState } from 'react';

// Chapter boundaries from the 24 fps tutorial edit.
const chapters = [
  { title: 'First steps', frame: 0 },
  { title: 'Templates', frame: 1274 },
  { title: 'Design & photos', frame: 2286 },
  { title: 'RSVP & schedule', frame: 3770 },
  { title: 'Guest preview', frame: 5026 },
  { title: 'Guest management', frame: 6803 },
  { title: 'Planning tools', frame: 8683 },
  { title: 'Reception', frame: 10623 },
  { title: 'Wedding day', frame: 12359 },
].map(({ title, frame }) => ({ title, start: frame / 24 }));

export default function TutorialPlayer() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState(0);
  const [message, setMessage] = useState('');

  function playFrom(start: number) {
    const video = videoRef.current;
    if (!video) return;

    video.scrollIntoView({ block: 'nearest' });
    video.currentTime = start;
    video.play().catch((error: DOMException) => {
      if (error.name !== 'AbortError' && !video.error) {
        setMessage('Press play in the video to start this chapter.');
      }
    });
  }

  return (
    <section aria-label="QuickWeds video tutorial" className="grid items-center gap-5 rounded-3xl border border-border bg-white p-2 shadow-xl shadow-primary/10 sm:p-5 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-6">
      <div className="relative">
        <video
          ref={videoRef}
          className="aspect-video w-full scroll-mt-4 rounded-2xl bg-foreground"
          aria-label="How to use QuickWeds"
          src="/demo/quickweds-tutorial.mp4"
          poster="/demo/quickweds-tutorial.jpg"
          controls
          playsInline
          preload="metadata"
          onPlaying={() => setMessage('')}
          onError={() => setMessage('The tutorial could not load. Refresh the page to try again.')}
          onTimeUpdate={({ currentTarget }) => {
            setCurrent(chapters.findLastIndex(({ start }) => currentTarget.currentTime >= start));
          }}
        >
          <track kind="captions" srcLang="en" label="English" src="/demo/quickweds-tutorial.vtt" />
        </video>
        {message && <p role="status" className="mt-2 text-center text-sm text-foreground">{message}</p>}
      </div>
      <div className="px-2 pb-2 lg:p-0">
        <h2 className="mb-2 flex items-center gap-2 px-3 text-sm font-bold">
          <ListVideo aria-hidden="true" className="size-5 text-primary" />
          Chapters
        </h2>
        <ol className="grid sm:grid-cols-2 lg:grid-cols-1">
          {chapters.map(({ title, start }, index) => (
            <li key={title}>
              <button
                type="button"
                aria-current={current === index ? 'step' : undefined}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-text-secondary transition hover:bg-neutral aria-[current=step]:bg-secondary/40 aria-[current=step]:text-foreground"
                onClick={() => playFrom(start)}
              >
                {current === index
                  ? <Play aria-hidden="true" className="size-4 fill-primary text-primary" />
                  : <span aria-hidden="true" className="w-4 text-xs tabular-nums">{String(index + 1).padStart(2, '0')}</span>}
                {title}
                <span className="ml-auto text-xs tabular-nums">
                  {Math.floor(start / 60)}:{String(Math.floor(start % 60)).padStart(2, '0')}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
