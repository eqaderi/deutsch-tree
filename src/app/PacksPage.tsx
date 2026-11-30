import { type ChangeEvent, startTransition, use, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { addBook, type BookProblem } from '../book-store/index.ts'
import type { PackDescription } from '../content-model/pack.ts'
import { useLanguage } from '../language/index.tsx'
import { findPacks, findPhoneAddress, packsChanged } from '../pack-loader/index.ts'
import { German } from './German.tsx'
import { BackToTree } from './NotFound.tsx'
import { PageTitle } from './PageTitle.tsx'

/** The address of one module of one exam of a pack, in the private exam view. */
export function packModuleAddress(packId: string, exam: number, module: string): string {
  return `/packs/${packId}/${exam}/${module}`
}

/**
 * The learner's own exam books: the books added in this browser (and the
 * packs found in the private folder), each exam with its modules. Above
 * them, the page says how a book is added, and adds one from a zip; with
 * no book, that is all it says. When a start file runs the app, the page
 * also gives the address a phone on the same Wi-Fi opens.
 */
export function PacksPage() {
  const { strings } = useLanguage()
  const [, setRead] = useState(0)
  const packs = use(findPacks())
  const phone = use(findPhoneAddress())

  function bookAdded() {
    packsChanged()
    // The list stays on screen while the books are read again.
    startTransition(() => setRead((times) => times + 1))
  }

  return (
    <main className="wrap">
      <PageTitle title={strings.packsTitle} />
      <BackToTree />
      <header className="page-head">
        <h1>{strings.packsTitle}</h1>
        <p>{strings.packsIntro}</p>
      </header>

      <AddBook onAdded={bookAdded} />
      {packs.map((pack) =>
        'description' in pack ? (
          <PackCard key={pack.id} pack={pack.description} />
        ) : (
          <section key={pack.id} className="panel message" role="alert">
            <p>{strings.packUnreadable(pack.id)}</p>
          </section>
        ),
      )}
      {phone && <PhoneAddress address={phone} />}
    </main>
  )
}

/** The address of the app on the home network, for a phone or tablet. */
function PhoneAddress({ address }: { address: string }) {
  const { strings } = useLanguage()
  const id = useId()
  return (
    <section className="panel message" aria-labelledby={id}>
      <h2 id={id} className="cap">
        {strings.phoneTitle}
      </h2>
      <p>{strings.phoneIntro}</p>
      <p className="phone-address">
        <bdi dir="ltr">{address}</bdi>
      </p>
      <p className="secondary">{strings.phoneProgress}</p>
    </section>
  )
}

type Adding =
  | { step: 'adding'; percent: number }
  | { step: 'added'; name: string }
  | { step: 'refused'; problems: BookProblem[] }
  | undefined

/** How a book is added, and the button that adds one from a zip, with its progress and outcome. */
function AddBook({ onAdded }: { onAdded: () => void }) {
  const { strings } = useLanguage()
  const fileInput = useRef<HTMLInputElement>(null)
  const [adding, setAdding] = useState<Adding>()

  async function fileChosen(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    // Empty again, so that choosing the same file a second time is noticed.
    input.value = ''
    if (!file) return
    setAdding({ step: 'adding', percent: 0 })
    const result = await addBook(file, {
      onProgress: ({ copied, total }) => {
        const percent = total > 0 ? Math.floor((copied / total) * 100) : 100
        setAdding((before) =>
          before?.step === 'adding' && before.percent === percent ? before : { step: 'adding', percent },
        )
      },
    })
    if ('book' in result) {
      onAdded()
      setAdding({ step: 'added', name: result.book.description.name })
    } else {
      setAdding({ step: 'refused', problems: result.problems })
    }
  }

  return (
    <section className="panel message">
      {strings.booksHowTo.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <button
        type="button"
        className="btn btn-main"
        disabled={adding?.step === 'adding'}
        onClick={() => fileInput.current?.click()}
      >
        {strings.addBook}
      </button>
      <input ref={fileInput} type="file" accept=".zip,application/zip" hidden tabIndex={-1} onChange={fileChosen} />
      {adding?.step === 'adding' && (
        <div className="adding-book">
          <progress max={100} value={adding.percent} aria-label={strings.addingBook} />
          <p role="status" className="secondary">
            {strings.addingBookProgress(adding.percent)}
          </p>
        </div>
      )}
      {adding?.step === 'added' && <p role="status">{strings.bookAdded(adding.name)}</p>}
      {adding?.step === 'refused' && <p role="alert">{strings.bookNotAdded}</p>}
    </section>
  )
}

function PackCard({ pack }: { pack: PackDescription }) {
  const { strings } = useLanguage()
  const id = useId()
  return (
    <section className="panel" aria-labelledby={id}>
      <h2 id={id} className="pack-name">
        <bdi>{pack.name}</bdi>
      </h2>
      <p className="secondary">{strings.examCount(pack.exams.length)}</p>
      <ul className="pack-exams">
        {pack.exams.map((exam) => (
          <li key={exam.number} className="pack-exam">
            <span className="pack-exam-name">{strings.packExam(exam.number)}</span>
            <span className="pack-modules">
              {exam.modules.map((module) => (
                <Link key={module.id} to={packModuleAddress(pack.id, exam.number, module.id)} className="pill">
                  <German>{module.title}</German>
                </Link>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
