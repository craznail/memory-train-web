import imagery1x from '../assets/illustrations/studio-imagery@1x.webp';
import imagery2x from '../assets/illustrations/studio-imagery@2x.webp';
import encoding1x from '../assets/illustrations/studio-encoding@1x.webp';
import encoding2x from '../assets/illustrations/studio-encoding@2x.webp';
import association1x from '../assets/illustrations/studio-association@1x.webp';
import association2x from '../assets/illustrations/studio-association@2x.webp';
import palace1x from '../assets/illustrations/studio-palace@1x.webp';
import palace2x from '../assets/illustrations/studio-palace@2x.webp';

export type StudioKey = 'imagery' | 'encoding' | 'association' | 'palace';

export const STUDIO_ART: Record<StudioKey, { x1: string; x2: string; tint: string }> = {
  imagery: { x1: imagery1x, x2: imagery2x, tint: '#FEF6EC' },
  encoding: { x1: encoding1x, x2: encoding2x, tint: '#FBF2F6' },
  association: { x1: association1x, x2: association2x, tint: '#FEF6EA' },
  palace: { x1: palace1x, x2: palace2x, tint: '#FCF6EC' },
};
