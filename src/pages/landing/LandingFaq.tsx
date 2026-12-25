import { useEffect } from 'react'
import { Plus } from 'lucide-react'

const questions = [
  {
    question: 'Who is Mandren for?',
    answer: 'Mandren is built for manufacturers and distributors that manage physical goods. It brings purchasing, stock, production, quality, dispatch, and accounting into one system.',
  },
  {
    question: 'Can we start with just the modules we need?',
    answer: 'Yes. Start with the workflows you use today, such as purchasing and inventory, and enable more modules as your team is ready.',
  },
  {
    question: 'Can we track stock across multiple warehouses?',
    answer: 'Yes. See what is on hand, reserved, and available by warehouse and bin. You can also track lots, serial numbers, and expiry dates.',
  },
  {
    question: 'Can operators work when the shop-floor connection drops?',
    answer: 'The shop-floor kiosk can queue supported barcode and production updates on the device and sync them once the connection returns.',
  },
  {
    question: 'Does Mandren support Indian GST?',
    answer: 'Yes. Mandren supports GST invoicing and GSTR-1 and GSTR-3B exports, alongside supplier bills, payments, and double-entry accounting.',
  },
  {
    question: 'How can I get a demo or pricing?',
    answer: 'Contact sales and tell us which workflows, locations, and teams you want to bring into Mandren. We can discuss your setup and walk through the relevant modules.',
  },
]

export function LandingFaq() {
  useEffect(() => {
    if (window.location.hash === '#faq') {
      document.getElementById('faq')?.scrollIntoView()
    }
  }, [])

  return (
    <section id="faq" aria-labelledby="faq-heading" className="mx-auto max-w-[1280px] scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
        <div>
          <h2 id="faq-heading" className="max-w-[440px] text-[clamp(2.15rem,4.2vw,3.4rem)] leading-[1.03] tracking-[-0.05em] text-ink">
            Frequently asked questions
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-subtle">
            Still have a question?{' '}
            <a href="/contact-sales" className="font-medium text-primary underline underline-offset-4 hover:text-primary-hover">
              Contact sales
            </a>
          </p>
        </div>

        <div className="divide-y divide-hairline rounded-[14px] border border-hairline bg-surface-2 px-5 sm:px-7">
          {questions.map(({ question, answer }) => (
            <details key={question} name="landing-faq" className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-[4px] py-5 text-[16px] leading-snug font-medium text-ink hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
                {question}
                <Plus className="size-4 shrink-0 text-ink-subtle group-open:rotate-45" aria-hidden="true" />
              </summary>
              <p className="max-w-[60ch] pb-5 pr-5 text-[15px] leading-relaxed text-ink-subtle">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
