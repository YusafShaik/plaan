import { cn } from '../../lib/cn'

export function PlaanMark({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      className={cn('h-5 w-5 shrink-0 fill-current text-black', className)}
      aria-hidden="true"
    >
      <path d="M8 8h28l23.5 23.5-14 14L8 8zm84 0v28L68.5 59.5l-14-14L92 8zm0 84H64L40.5 68.5l14-14L92 92zM8 92V64l23.5-23.5 14 14L8 92z" />
    </svg>
  )
}

export function PlaanLogo({
  className,
  markClassName,
  textClassName,
}: {
  className?: string
  markClassName?: string
  textClassName?: string
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <PlaanMark className={cn('h-7 w-7', markClassName)} />
      <span
        className={cn(
          'font-sans text-[26px] font-medium uppercase tracking-[-0.04em] text-black leading-none',
          textClassName
        )}
      >
        plaan
      </span>
    </span>
  )
}
