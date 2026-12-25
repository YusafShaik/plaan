import { cn } from '../../lib/cn'

export function MandrenMark({ className, alt = 'Mandren' }: { className?: string; alt?: string }) {
  return (
    <img
      src="/brand/mark-black.svg"
      alt={alt}
      width="165"
      height="115"
      className={cn('mandren-mark h-5 w-auto shrink-0', className)}
    />
  )
}

export function MandrenLogo({
  className,
  compact = false,
  subtitle,
}: {
  className?: string
  compact?: boolean
  subtitle?: string
}) {
  return (
    <span className={cn('mandren-wordmark inline-flex min-w-0 items-baseline gap-[0.34em] select-none', compact ? 'text-[22px]' : 'text-[34px]', className)}>
      <MandrenMark alt="" />
      <span className="flex min-w-0 flex-col">
        <span>Mandren</span>
        {subtitle && <span className="mt-1 truncate text-[11px] leading-none font-normal tracking-normal text-ink-subtle">{subtitle}</span>}
      </span>
    </span>
  )
}
