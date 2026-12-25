import { cn } from '../../lib/cn'

export type TidyClusterShape =
  | 'hero-left'
  | 'hero-right'
  | 'small-left'
  | 'small-right'
  | 'footer-left'
  | 'footer-right'

const SHAPE_CLIP: Record<TidyClusterShape, string> = {
  // Exact 3-tier right-protruding block from tidydesign.co (.y8VTmG_cloudLeft)
  'hero-left':
    'polygon(0 0, 56% 0, 56% 24%, 88% 24%, 88% 76%, 56% 76%, 56% 100%, 0 100%)',
  // Exact tall block with clean bottom-left step-out (.y8VTmG_cloudRight)
  'hero-right':
    'polygon(0 0, 100% 0, 100% 100%, 34% 100%, 34% 82%, 0 82%)',
  // Subtle lower-left accent flanking the product frame (.y8VTmG_cloudSmallLeft)
  'small-left':
    'polygon(0 0, 72% 0, 72% 38%, 100% 38%, 100% 100%, 0 100%)',
  // Subtle lower-right accent flanking the product frame (.y8VTmG_cloudSmallRight)
  'small-right':
    'polygon(28% 0, 100% 0, 100% 100%, 0 100%, 0 42%, 28% 42%)',
  // Bold stepped block in footer left (.s95ZFq_blockLeft)
  'footer-left':
    'polygon(0 0, 58% 0, 58% 26%, 100% 26%, 100% 74%, 58% 74%, 58% 100%, 0 100%)',
  // Bold stepped block in footer right (.s95ZFq_blockRight)
  'footer-right':
    'polygon(28% 0, 100% 0, 100% 100%, 0 100%, 0 28%, 28% 28%)',
}

const SHAPE_ART: Record<TidyClusterShape, string> = {
  'hero-left': '/landing/tidy-pigment-left.jpg',
  'hero-right': '/landing/tidy-pigment-right.jpg',
  'small-left': '/landing/tidy-pigment-right.jpg',
  'small-right': '/landing/tidy-pigment-left.jpg',
  'footer-left': '/landing/tidy-pigment-left.jpg',
  'footer-right': '/landing/tidy-pigment-right.jpg',
}

/**
 * Pixel-matched stepped watercolor edge blocks inspired by tidydesign.co,
 * rendered with bespoke cotton-paper pigment artworks in /public/landing/.
 */
export function TidyPaintCluster({
  shape,
  className,
}: {
  shape: TidyClusterShape
  className?: string
}) {
  const isLeft = shape.endsWith('left')
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute overflow-hidden select-none',
        isLeft ? 'left-0' : 'right-0',
        className,
      )}
      style={{ clipPath: SHAPE_CLIP[shape] }}
    >
      <img
        src={SHAPE_ART[shape]}
        alt=""
        className="block size-full scale-[1.06] object-cover"
        loading="eager"
      />
    </div>
  )
}

/**
 * Monochrome editorial cloudscape horizon inspired by tidydesign.co,
 * using our bespoke fine-art cumulus backdrop (/public/landing/tidy-clouds.jpg).
 */
export function TidyMistWash({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 overflow-hidden bg-canvas', className)}
    >
      <img
        src="/landing/tidy-clouds.jpg"
        alt=""
        className="block size-full object-cover object-bottom opacity-95"
        loading="eager"
      />
      <div className="absolute inset-x-0 top-0 h-[34%] bg-gradient-to-b from-canvas via-canvas/70 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-canvas/85 to-transparent" />
    </div>
  )
}
