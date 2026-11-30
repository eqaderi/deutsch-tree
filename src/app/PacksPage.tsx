import {
  type ChangeEvent,
  type Dispatch,
  type SetStateAction,
  startTransition,
  use,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { Link } from 'react-router'
import { addBook, type BookProblem, removeBook } from '../book-store/index.ts'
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
 * packs found in the private folder), each exam with its modules, and
 * Remove. Above them, the page says how a book is added, and adds one from
 * a zip; with no book, that is all it says, and it adds that a browser may
 * have cleared a book added before. Replacing and removing a book ask first,
 * in the page. When a start file runs the app, the page also gives the
 * address a phone on the same Wi-Fi opens.
 */
export function PacksPage() {
  const { strings } = useLanguage()
  const [, setRead] = useState(0)
  const [step, setStep] = useState<BookStep>()
  const packs = use(findPacks())
  const phone = use(findPhoneAddress())

  function booksChanged() {
    packsChanged()
    // The list stays on screen while the books are read again.
    startTransition(() => setRead((times) => times + 1))
  }

  function bookRemoved(name: string) {
    booksChanged()
    setStep({ step: 'removed', name })
  }

  return (
    <main className="wrap">
      <PageTitle title={strings.packsTitle} />
      <BackToTree />
      <header className="page-head">
        <h1>{strings.packsTitle}</h1>
        <p>{strings.packsIntro}</p>
      </header>

      <AddBook step={step} onStep={setStep} onAdded={booksChanged} noBook={packs.length === 0} />
      {packs.map((pack) =>
        'description' in pack ? (
          <PackCard key={pack.id} pack={pack.description} onRemoved={bookRemoved} />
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

/** Where adding, replacing or removing a book has come, as the panel above the books says. */
type BookStep =
  | { step: 'adding'; percent: number }
  | { step: 'replace?'; file: File; name: string }
  | { step: 'added'; name: string; replaced: boolean }
  | { step: 'refused'; problems: BookProblem[] }
  | { step: 'removed'; name: string }
  | undefined

interface AddBookProps {
  step: BookStep
  onStep: Dispatch<SetStateAction<BookStep>>
  onAdded: () => void
  /** No book is added: the panel says so first. */
  noBook: boolean
}

/**
 * How a book is added, and the button that adds one from a zip, with its
 * progress and outcome: the book added, why it was not, or the question
 * before a book with the same id is replaced.
 */
function AddBook({ step, onStep, onAdded, noBook }: AddBookProps) {
  const { strings } = useLanguage()
  const fileInput = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  // A removed book's card is gone, and the focus with it.
  useEffect(() => {
    if (step?.step === 'removed') button.current?.focus()
  }, [step])

  async function add(file: File, replace: boolean) {
    onStep({ step: 'adding', percent: 0 })
    const result = await addBook(file, {
      replace,
      onProgress: ({ copied, total }) => {
        const percent = total > 0 ? Math.floor((copied / total) * 100) : 100
        onStep((before) =>
          before?.step === 'adding' && before.percent === percent ? before : { step: 'adding', percent },
        )
      },
    })
    if ('book' in result) {
      onAdded()
      onStep({ step: 'added', name: result.book.description.name, replaced: replace })
      return
    }
    const already = result.problems.find((problem) => problem.kind === 'already-added')
    onStep(already ? { step: 'replace?', file, name: already.name } : { step: 'refused', problems: result.problems })
  }

  function fileChosen(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    // Empty again, so that choosing the same file a second time is noticed.
    input.value = ''
    if (file) void add(file, false)
  }

  return (
    <section className="panel message">
      {noBook && <p>{strings.booksNone}</p>}
      {strings.booksHowTo.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <button
        ref={button}
        type="button"
        className="btn btn-main"
        disabled={step?.step === 'adding'}
        onClick={() => fileInput.current?.click()}
      >
        {strings.addBook}
      </button>
      <input ref={fileInput} type="file" accept=".zip,application/zip" hidden tabIndex={-1} onChange={fileChosen} />
      {step?.step === 'adding' && (
        <div className="adding-book">
          <progress max={100} value={step.percent} aria-label={strings.addingBook} />
          <p role="status" className="secondary">
            {strings.addingBookProgress(step.percent)}
          </p>
        </div>
      )}
      {step?.step === 'replace?' && (
        <Question
          title={strings.bookAlreadyAdded(step.name)}
          text={strings.bookReplaceText}
          yes={strings.replaceBook}
          no={strings.keepBook}
          onYes={() => void add(step.file, true)}
          onNo={() => {
            onStep(undefined)
            button.current?.focus()
          }}
        />
      )}
      {step?.step === 'added' && (
        <p role="status">{step.replaced ? strings.bookReplaced(step.name) : strings.bookAdded(step.name)}</p>
      )}
      {step?.step === 'removed' && <p role="status">{strings.bookRemoved(step.name)}</p>}
      {step?.step === 'refused' && <NotAdded problems={step.problems} />}
    </section>
  )
}

/** Why a zip was not added: one message for each kind of problem, with the files concerned under it. */
function NotAdded({ problems }: { problems: BookProblem[] }) {
  const { strings } = useLanguage()
  const kinds = new Map<keyof typeof strings.bookProblems, string[]>()
  for (const problem of problems) {
    // A book that is already there is asked about, not refused.
    if (problem.kind === 'already-added') continue
    const files = kinds.get(problem.kind) ?? []
    if ('file' in problem && problem.file !== undefined && !files.includes(problem.file)) files.push(problem.file)
    kinds.set(problem.kind, files)
  }
  return (
    <div role="alert" className="book-problems">
      <p>{strings.bookNotAdded}</p>
      <ul>
        {[...kinds].map(([kind, files]) => (
          <li key={kind}>
            {strings.bookProblems[kind]}
            {files.length > 0 && (
              <ul className="book-files">
                {files.map((file) => (
                  <li key={file}>
                    <bdi dir="ltr">{file}</bdi>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

interface QuestionProps {
  title: string
  text: string
  yes: string
  no: string
  onYes: () => void
  onNo: () => void
  /** While the answer is carried out, neither button can be pressed. */
  busy?: boolean
}

/** A yes or no asked in the page, never in a browser dialog. The safe answer gets the keyboard. */
function Question({ title, text, yes, no, onYes, onNo, busy = false }: QuestionProps) {
  const id = useId()
  const safe = useRef<HTMLButtonElement>(null)
  useEffect(() => safe.current?.focus(), [])

  return (
    <div role="alertdialog" className="replace" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`}>
      <h3 id={`${id}-title`}>{title}</h3>
      <p id={`${id}-text`}>{text}</p>
      <div className="actions">
        <button type="button" className="btn" disabled={busy} onClick={onYes}>
          {yes}
        </button>
        <button type="button" className="btn btn-quiet" ref={safe} disabled={busy} onClick={onNo}>
          {no}
        </button>
      </div>
    </div>
  )
}

/** A book: its name, Remove (which asks first), and its exams with their modules. */
function PackCard({ pack, onRemoved }: { pack: PackDescription; onRemoved: (name: string) => void }) {
  const { strings } = useLanguage()
  const id = useId()
  const [removing, setRemoving] = useState<'asking' | 'removing' | 'kept'>()
  const removeButton = useRef<HTMLButtonElement>(null)

  // Kept after all: the keyboard goes back to Remove.
  useEffect(() => {
    if (removing === 'kept') removeButton.current?.focus()
  }, [removing])

  async function remove() {
    setRemoving('removing')
    await removeBook(pack.id)
    onRemoved(pack.name)
  }

  const asking = removing === 'asking' || removing === 'removing'
  return (
    <section className="panel" aria-labelledby={id}>
      <div className="pack-head">
        <h2 id={id} className="pack-name">
          <bdi>{pack.name}</bdi>
        </h2>
        {!asking && (
          <button
            ref={removeButton}
            type="button"
            className="btn btn-quiet btn-small"
            onClick={() => setRemoving('asking')}
          >
            {strings.removeBook}
          </button>
        )}
      </div>
      {asking && (
        <Question
          title={strings.removeBookQuestion(pack.name)}
          text={strings.removeBookText}
          yes={strings.removeBookConfirm}
          no={strings.keepIt}
          busy={removing === 'removing'}
          onYes={() => void remove()}
          onNo={() => setRemoving('kept')}
        />
      )}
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
