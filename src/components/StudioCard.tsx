import type React from 'react';
import { Link } from 'react-router-dom';
import { STUDIO_ART, type StudioKey } from '../data/studioArt';

/** Home art sizing, measured against chole-ref/home-ref.png: subject ≈42% of card width, so the 208×176 art
 *  renders at ~full card height; `r` bleeds the transparent watercolor margin off the right edge so the
 *  subject clears the 8-character description lines. */
const HOME_ART: Record<StudioKey, { h: string; r: string }> = {
  imagery: { h: '100%', r: '-6px' },
  encoding: { h: '88%', r: '-23px' },
  association: { h: '90%', r: '-19px' },
  palace: { h: '100%', r: '-4px' },
};

interface Props {
  studio: StudioKey;
  to: string;
  title: string;
  /** Rendered one per line */
  lines: string[];
  /** home: art 50% wide, full height, faded left edge (see HOME_ART) · methods: 100 tall, art 96×80 (methods.png) */
  size?: 'home' | 'methods';
}

/** 2×2 illustrated studio card (home 练习台, reused on /methods in #4). */
export function StudioCard({ studio, to, title, lines, size = 'home' }: Props) {
  const art = STUDIO_ART[studio];
  const [w, h] = size === 'methods' ? [96, 80] : [64, 54];
  return (
    <Link
      to={to}
      className={`card studio-card studio-card--${size} press`}
      style={{ background: `linear-gradient(180deg, #FFFCF8, ${art.tint})` }}
    >
      {size === 'home' ? (
        <span className="studio-card-art" aria-hidden="true">
          <img
            className="studio-card-art-img"
            src={art.x1}
            srcSet={`${art.x1} 1x, ${art.x2} 2x`}
            width={104}
            height={88}
            alt=""
            loading="lazy"
            decoding="async"
            style={{ '--art-h': HOME_ART[studio].h, '--art-r': HOME_ART[studio].r } as React.CSSProperties}
          />
        </span>
      ) : (
        <img
          className="studio-card-art"
          src={art.x1}
          srcSet={`${art.x1} 1x, ${art.x2} 2x`}
          width={w}
          height={h}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
        />
      )}
      <span className="studio-card-title serif">{title}</span>
      <span className="studio-card-sub">
        {lines.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </span>
      <svg className="studio-card-chev" width="7" height="12" viewBox="0 0 7 12" aria-hidden="true">
        <path d="M1 1l5 5-5 5" fill="none" stroke="#5A3A2C" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <style>{`
        .studio-card {
          position: relative;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          height: 100px;
          padding: 11px 0 0 14px;
          min-width: 0;
        }
        .studio-card--methods { height: 100px; }
        .studio-card-art {
          position: absolute;
          right: -4px;
          bottom: 0;
          object-fit: contain;
        }
        .studio-card-title {
          position: relative;
          font-size: var(--font-studio-title);
          line-height: 1.2;
          white-space: nowrap;
        }
        .studio-card-sub {
          position: relative;
          display: flex;
          flex-direction: column;
          margin-top: 5px;
          font-size: var(--font-caption);
          line-height: 1.45;
          color: var(--color-text-secondary);
          max-width: 78%;
          /* cream halo keeps captions readable where they overlap the art (as in the reference) */
          text-shadow: 0 0 3px #FFF9F2, 0 0 3px #FFF9F2, 0 0 6px #FFF9F2;
        }
        .studio-card-sub > span { white-space: nowrap; }
        .studio-card-chev { position: absolute; left: 14px; bottom: 10px; }
        /* home (v3, 项目总管): illustration ≈50% of card width, full card height, anchored right/bottom,
           left edge fades into the card. Text column = left half; it may run onto the faded edge only. */
        .studio-card--home { height: auto; min-height: 104px; padding: 11px 0 30px 12px; }
        .studio-card--home .studio-card-title { font-size: var(--font-card-title); }
        .studio-card--home .studio-card-sub { text-shadow: none; font-size: 11px; line-height: 16px; letter-spacing: -0.3px; max-width: none; }
        .studio-card--home .studio-card-sub > span { white-space: nowrap; }
        .studio-card--home .studio-card-chev { left: 12px; }
        .studio-card--home .studio-card-art {
          top: 0; right: 0; bottom: 0;
          width: 50%; max-width: 100px; height: 100%;
          overflow: hidden;
          -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 34%);
          mask-image: linear-gradient(90deg, transparent 0, #000 34%);
        }
        .studio-card-art-img {
          position: absolute;
          bottom: 0;
          right: var(--art-r, 0);
          height: var(--art-h, 100%);
          max-height: 112px; /* wide screens: never stretch past the reference size */
          width: auto;
          max-width: none;
        }
        @media (max-width: 359px) {
          /* 320 (UI): whole illustration visible — contain, right/bottom, no bleed; fade only over the
             transparent watercolor edge (left 15%). The art gets smaller rather than cropped. */
          .studio-card--home .studio-card-art {
            width: 42%;
            -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 15%);
            mask-image: linear-gradient(90deg, transparent 0, #000 15%);
          }
          .studio-card--home .studio-card-art-img {
            inset: 0; right: 0; width: 100%; height: 100%; max-height: none;
            object-fit: contain; object-position: right bottom;
          }
          /* 7 characters per line max → wraps only at the ZWSP phrase breaks, ≤3 lines */
          .studio-card--home .studio-card-sub { max-width: 76px; }
          .studio-card--home .studio-card-sub > span { white-space: normal; word-break: keep-all; }
        }
        @media (max-width: 359px) {
          .studio-card--methods .studio-card-art { width: 80px; height: 66px; }
          .studio-card--methods .studio-card-sub { font-size: 11px; }
        }
      `}</style>
    </Link>
  );
}
