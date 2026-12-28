'use client';

import React, { useEffect, useRef, useState } from 'react';
import { fileUrl } from '../data/documents';
import { useLanguage } from '../context/LanguageContext';

// Silent looping product video for a card. The files are linked straight from Firebase Storage, so they
// use none of the web host's bandwidth. The still shows first; the video is only downloaded when the card
// comes near the screen, and pauses when it leaves. Visitors who prefer reduced motion or have data saver
// switched on keep the still.
export default function CardVideo({ name, alt }) {
  const { t } = useLanguage();
  const media = `video:${name}`;
  const own = t(media) === media ? null : t(media); // a video uploaded in the admin
  const still = `/assets/img/${name}-poster.webp`;
  const ref = useRef(null);
  const [near, setNear] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return undefined;
    const box = ref.current;
    const load = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setNear(true); load.disconnect(); }
    }, { rootMargin: '250px' });
    load.observe(box);
    return () => load.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return undefined;
    const video = ref.current.querySelector('video');
    video.muted = true; // React does not write the attribute, and phones only autoplay muted video
    const watch = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) video.play().catch(() => {});
      else video.pause();
    }, { threshold: 0.15 });
    watch.observe(video);
    return () => watch.disconnect();
  }, [near, own]);

  return (
    <span className={`cardvid ${playing ? 'is-playing' : ''}`} ref={ref} data-media={media}>
      <img src={t(still) === still ? fileUrl(still.slice(1)) : t(still)} alt={alt} loading="lazy" width="854" height="480" />
      {near && (
        <video key={own || name} muted loop playsInline preload="auto" aria-hidden="true" tabIndex={-1} onPlaying={() => setPlaying(true)}>
          {own ? <source src={own} /> : (
            <>
              <source src={fileUrl(`assets/video/${name}.webm`)} type="video/webm" />
              <source src={fileUrl(`assets/video/${name}.mp4`)} type="video/mp4" />
            </>
          )}
        </video>
      )}
    </span>
  );
}
