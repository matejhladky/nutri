"use client";
import { useMemo, useState } from "react";
import type { ChoiceExercise, ExplainExercise, NumericExercise, RevealExercise } from "@/content/schema";
import { fmt, instantiate } from "@/content/formulas";
import { evaluate } from "@/engine/evaluate";
import type { Evaluation } from "@/engine/types";
import { topicsById } from "@/lib/content";
import { plural } from "@/lib/format";
import { recallFirst } from "@/lib/recall";
import { tutorAnswer, wantsCorrection, type TutorAnswer } from "@/lib/tutor";
import { ActionBar, Button, CardMeta } from "../ui";
import { FeedbackFooter, MetaLine, Reading, useKeys, VerdictBadge } from "./shared";
import { AskButton, Correction, useTutorChat } from "./Tutor";
import { FormulaNote, GuessToggle, HintButton, KeyPointResult, KeyPointReview, NumberInput, OptionList, Prompt, useRecorder, useShuffled, Worked, type ExerciseProps as Props } from "./parts";
import { CaseView } from "./CaseView";

export type { AnswerRecord } from "./parts";

export function ExerciseCard(props: Props) {
  const { point, exercise, reason } = props;
  const isCase = exercise.type === "case";
  const badge = isCase ? "Modelový případ" : reason === "new" ? "Nové" : reason === "practice" ? "Procvičení" : undefined;
  return (
    <div className="flex flex-col gap-6 animate-rise" key={`${point.id}/${exercise.id}/${props.seed}`}>
      <CardMeta badge={badge}>{isCase ? point.title : topicsById.get(point.topicId)?.title}</CardMeta>
      {exercise.type === "reveal" && <RevealView {...props} exercise={exercise} />}
      {exercise.type === "choice" && <ChoiceView {...props} exercise={exercise} />}
      {exercise.type === "numeric" && <NumericView {...props} exercise={exercise} />}
      {exercise.type === "explain" && <ExplainView {...props} exercise={exercise} />}
      {exercise.type === "case" && <CaseView {...props} exercise={exercise} />}
    </div>
  );
}

// ---------- reveal ----------

function RevealView(props: Props & { exercise: RevealExercise }) {
  const { exercise, point, onNext } = props;
  const { record, hintUsed, setHintUsed, response, live } = useRecorder(props);
  const [phase, setPhase] = useState<"think" | "revealed" | "dontKnow" | "done">(() =>
    !props.restored ? "think" : props.restored.response.type === "dontKnow" ? "dontKnow" : "done",
  );
  const [text, setText] = useState("");

  const grade = (selfGrade: "again" | "hard" | "good") => {
    record({ type: "reveal", selfGrade, text: text.trim() || undefined });
    onNext();
  };
  const dontKnow = () => {
    record({ type: "dontKnow" });
    setPhase("dontKnow");
  };
  useKeys({ Space: () => setPhase("revealed"), Enter: () => setPhase("revealed") }, phase === "think", ENTER);
  useKeys({ "1": () => grade("again"), "2": () => grade("hard"), "3": () => grade("good") }, phase === "revealed");

  return (
    <>
      <Prompt>{exercise.prompt}</Prompt>
      {phase === "think" && (
        <>
          <OwnWords value={text} onChange={setText} />
          <HintButton hint={exercise.hint} shown={hintUsed} onShow={() => setHintUsed(true)} />
          <ActionBar>
            <Button variant="ghost" size="lg" onClick={dontKnow}>
              Nevím
            </Button>
            <Button size="lg" className="flex-1 md:flex-none md:min-w-48" onClick={() => setPhase("revealed")} kbd="␣" autoFocus>
              Ukázat odpověď
            </Button>
          </ActionBar>
        </>
      )}
      {phase === "revealed" && text.trim() && <Mine text={text} />}
      {phase !== "think" && <Reading className="rounded-2xl bg-sage-50 px-5 py-4 text-ink animate-rise">{exercise.answer}</Reading>}
      {phase === "revealed" && (
        <Revealed props={props} live={live} answer={{ type: "reveal", ...(text.trim() ? { text: text.trim() } : {}) }}>
          {props.reason === "new" && <Reading>{point.explanation}</Reading>}
        </Revealed>
      )}
      {phase === "revealed" && (
        <>
          <MetaLine point={point} exerciseId={exercise.id} />
          <p className="-mb-3 font-medium text-muted md:mb-0 md:text-right">Jak to šlo?</p>
          <ActionBar className="md:!mt-0">
            <Button variant="secondary" className="flex-1 !px-2 text-clay-600 md:flex-none md:!px-5" onClick={() => grade("again")} kbd="1">
              Nevěděla
            </Button>
            <Button variant="secondary" className="flex-1 !px-2 text-amber-700 md:flex-none md:!px-5" onClick={() => grade("hard")} kbd="2">
              S námahou
            </Button>
            <Button variant="secondary" className="flex-1 !px-2 text-sage-600 md:flex-none md:!px-5" onClick={() => grade("good")} kbd="3">
              Věděla
            </Button>
          </ActionBar>
        </>
      )}
      {(phase === "dontKnow" || phase === "done") && (
        <FeedbackFooter point={point} exerciseId={exercise.id} answer={tutorAnswer(response)} correct={live && phase === "dontKnow"} onNext={onNext} />
      )}
    </>
  );
}

/** A revealed answer, before she rates herself: the correction of what she wrote, the explanation, the tutor. */
function Revealed({ props, live, answer, children }: { props: Props & { exercise: RevealExercise }; live: boolean; answer: TutorAnswer; children: React.ReactNode }) {
  const { point, exercise } = props;
  const context = { pointId: point.id, place: "exercise" as const, exerciseId: exercise.id, answer };
  const chat = useTutorChat(context, live && wantsCorrection(answer));
  const ask = <AskButton context={context} title={point.title} chat={chat} />;
  return (
    <>
      {chat.correcting && <Correction chat={chat} ask={ask} />}
      {children}
      {!chat.correcting && ask}
    </>
  );
}

/** Keys that work while she types her own words: Enter shows the answer or the options (Shift+Enter: a new line). */
const ENTER = ["Enter"];

/** Her answer from memory, in her own words (optional: she may only think it). */
function OwnWords({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <textarea
      rows={2}
      value={value}
      maxLength={1000}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.shiftKey) e.stopPropagation();
      }}
      aria-label="Tvoje odpověď"
      placeholder="Tvoje odpověď…"
      className="rounded-2xl border border-line-strong bg-card px-4 py-3 text-[16px] leading-relaxed outline-none focus:border-sage-600"
    />
  );
}

/** What she wrote from memory, kept in sight once the answer or the options show. */
function Mine({ text }: { text: string }) {
  return <p className="rounded-2xl bg-card px-4 py-3 text-[15px] whitespace-pre-line text-muted ring-1 ring-line animate-rise">{text.trim()}</p>;
}

// ---------- choice ----------

function ChoiceView(props: Props & { exercise: ChoiceExercise }) {
  const { exercise, point, seed, onNext } = props;
  const { record, hintUsed, setHintUsed, response, live } = useRecorder(props);
  const order = useShuffled(exercise.options.length, seed);
  const prev = props.restored?.response.type === "choice" ? props.restored.response : null;
  const [selected, setSelected] = useState<number[]>(prev?.selected ?? []);
  const [guessed, setGuessed] = useState(prev?.guessed ?? false);
  const [result, setResult] = useState<Evaluation | null>(props.restored?.evaluation ?? null);
  /** Recall first (lib/recall.ts): the question alone, her answer from memory, then the options. */
  const [recalling, setRecalling] = useState(() => !props.restored && !props.review && recallFirst(exercise));
  const [recall, setRecall] = useState(prev?.recall ?? "");

  const toggle = (orig: number) => {
    if (result) return;
    setSelected((s) => (exercise.multiple ? (s.includes(orig) ? s.filter((x) => x !== orig) : [...s, orig]) : [orig]));
  };
  const submit = () => {
    if (result || !selected.length) return;
    setResult(record({ type: "choice", selected, guessed, recall: recall.trim() || undefined }));
  };
  const dontKnow = () => {
    if (result) return;
    setRecalling(false);
    setResult(record({ type: "dontKnow" }));
  };
  const keys: Record<string, () => void> = { Enter: submit };
  order.forEach((orig, i) => (keys[String(i + 1)] = () => toggle(orig)));
  useKeys(keys, !result && !recalling);
  useKeys({ Space: () => setRecalling(false), Enter: () => setRecalling(false) }, recalling, ENTER);

  if (recalling)
    return (
      <>
        <Prompt>{exercise.prompt}</Prompt>
        <OwnWords value={recall} onChange={setRecall} />
        <ActionBar>
          <Button variant="ghost" size="lg" onClick={dontKnow}>
            Nevím
          </Button>
          <Button size="lg" className="flex-1 md:flex-none md:min-w-48" onClick={() => setRecalling(false)} kbd="↵">
            Ukázat možnosti
          </Button>
        </ActionBar>
      </>
    );

  return (
    <>
      <div className="flex flex-col gap-2">
        <Prompt>{exercise.prompt}</Prompt>
        {exercise.multiple && !result && <p className="text-[15px] text-muted">Vyber všechny správné.</p>}
      </div>
      {recall.trim() && <Mine text={recall} />}
      <OptionList options={exercise.options} order={order} selected={selected} multiple={exercise.multiple} revealed={!!result} onToggle={toggle} />
      {!result && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <GuessToggle checked={guessed} onChange={setGuessed} />
            <HintButton hint={exercise.hint} shown={hintUsed} onShow={() => setHintUsed(true)} />
          </div>
          <ActionBar>
            <Button variant="ghost" size="lg" onClick={dontKnow}>
              Nevím
            </Button>
            <Button size="lg" className="flex-1 md:flex-none md:min-w-40" onClick={submit} disabled={!selected.length} kbd="↵">
              Potvrdit
            </Button>
          </ActionBar>
        </>
      )}
      {result && (
        <FeedbackFooter
          point={point}
          exerciseId={exercise.id}
          answer={tutorAnswer(response)}
          correct={live && wantsCorrection(tutorAnswer(response), result.outcome)}
          onNext={onNext}
          showExplanation={props.reason === "new" || result.outcome !== "correct" || guessed}
        >
          <VerdictBadge verdict={result.outcome}>{result.outcome === "correct" && guessed ? "tip vyšel, zopakujeme to" : null}</VerdictBadge>
          {exercise.explanation && <p className="-mt-2 text-[15.5px] text-muted">{exercise.explanation}</p>}
        </FeedbackFooter>
      )}
    </>
  );
}

// ---------- numeric ----------

function NumericView(props: Props & { exercise: NumericExercise }) {
  const { exercise, point, seed, onNext } = props;
  const { record, hintUsed, setHintUsed } = useRecorder(props);
  const inst = useMemo(() => instantiate(exercise, seed), [exercise, seed]);
  const [value, setValue] = useState(props.restored?.response.type === "numeric" ? props.restored.response.value : "");
  const [result, setResult] = useState<Evaluation | null>(props.restored?.evaluation ?? null);
  const [skipped, setSkipped] = useState(!!props.restored?.skipped);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (result || !value.trim()) return;
    setResult(record({ type: "numeric", value, seed }));
  };
  // No penalty: she sees the worked solution, and this calculation (its type) is done — a skip, not a wrong answer.
  const showWorked = () => {
    if (result) return;
    const ev = { ...evaluate(exercise, { type: "dontKnow" }), expected: inst.answer, steps: inst.steps };
    record({ type: "dontKnow" }, ev, { skipped: true });
    setSkipped(true);
    setResult(ev);
  };

  return (
    <>
      <Prompt>{inst.prompt}</Prompt>
      {!result && <FormulaNote text={exercise.formulaText} />}
      {!result && (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <NumberInput value={value} onChange={setValue} unit={exercise.unit} />
          <HintButton hint={exercise.hint} shown={hintUsed} onShow={() => setHintUsed(true)} />
          <ActionBar>
            <Button variant="ghost" size="lg" onClick={showWorked}>
              Ukaž výpočet
            </Button>
            <Button size="lg" type="submit" className="flex-1 md:flex-none md:min-w-40" disabled={!value.trim()} kbd="↵">
              Zkontrolovat
            </Button>
          </ActionBar>
        </form>
      )}
      {result && (
        <FeedbackFooter
          point={point}
          exerciseId={exercise.id}
          onNext={onNext}
          showExplanation={!skipped && (props.reason === "new" || result.outcome !== "correct")}
        >
          {skipped ? (
            <p className="text-[15.5px] text-muted">Tady je výpočet. Počítat ho už nemusíš – znova ti nepřijde.</p>
          ) : (
            <VerdictBadge verdict={result.outcome} />
          )}
          <Worked
            answer={`${fmt(result.expected ?? inst.answer, exercise.decimals)} ${exercise.unit}`}
            mine={!skipped && result.outcome !== "unknown" ? value : null}
            steps={result.steps ?? inst.steps}
          />
        </FeedbackFooter>
      )}
    </>
  );
}

// ---------- explain ----------

function ExplainView(props: Props & { exercise: ExplainExercise }) {
  const { exercise, point, onNext } = props;
  const { record, response, live } = useRecorder(props);
  const prev = props.restored?.response.type === "explain" ? props.restored.response : null;
  const [phase, setPhase] = useState<"answer" | "check" | "dontKnow" | "done">(() =>
    !props.restored ? "answer" : props.restored.response.type === "dontKnow" ? "dontKnow" : "done",
  );
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState(prev?.text ?? "");
  const [covered, setCovered] = useState<number[]>(prev?.covered ?? []);
  const [result, setResult] = useState<Evaluation | null>(props.restored?.evaluation ?? null);
  const n = exercise.keyPoints.length;

  const finish = (c: number[]) => {
    setCovered(c);
    setResult(record({ type: "explain", covered: c, text: text.trim() || undefined }));
    setPhase("done");
  };
  const dontKnow = () => {
    record({ type: "dontKnow" });
    setPhase("dontKnow");
  };
  useKeys({ Space: () => setPhase("check") }, phase === "answer" && !writing);

  return (
    <>
      <Prompt>{exercise.prompt}</Prompt>
      {phase === "answer" && (
        <>
          <p className="text-[15.5px] text-muted">
            Zkus zmínit {plural(n, "hlavní bod", "hlavní body", "hlavních bodů")}. Odpověz nahlas, nebo{" "}
            {writing ? (
              "napiš odpověď."
            ) : (
              <>
                <button type="button" onClick={() => setWriting(true)} className="font-medium text-sage-600 underline underline-offset-4">
                  napiš odpověď
                </button>
                .
              </>
            )}
          </p>
          {writing && (
            <textarea
              rows={5}
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="rounded-2xl border border-line-strong bg-card px-4 py-3 text-[16px] leading-relaxed outline-none focus:border-sage-600"
              placeholder="Tvoje odpověď…"
            />
          )}
          <ActionBar>
            <Button variant="ghost" size="lg" onClick={dontKnow}>
              Nevím
            </Button>
            <Button size="lg" className="flex-1 md:flex-none" onClick={() => setPhase("check")} kbd={writing ? undefined : "␣"} autoFocus={!writing}>
              Mám hotovo — porovnat
            </Button>
          </ActionBar>
        </>
      )}
      {phase === "check" && (
        <div className="flex flex-col gap-5 animate-rise">
          {text.trim() && <p className="rounded-2xl bg-card px-4 py-3 text-[15px] whitespace-pre-line text-muted ring-1 ring-line">{text}</p>}
          <KeyPointReview keyPoints={exercise.keyPoints} onDone={finish} />
        </div>
      )}
      {phase === "done" && result && (
        <FeedbackFooter
          point={point}
          exerciseId={exercise.id}
          answer={tutorAnswer(response)}
          correct={live && wantsCorrection(tutorAnswer(response), result.outcome)}
          onNext={onNext}
          showExplanation={result.outcome !== "correct"}
        >
          <VerdictBadge verdict={result.outcome}>
            {covered.length} z {n} bodů
          </VerdictBadge>
          <KeyPointResult keyPoints={exercise.keyPoints} covered={covered} modelAnswer={exercise.modelAnswer} />
        </FeedbackFooter>
      )}
      {phase === "dontKnow" && (
        <FeedbackFooter point={point} exerciseId={exercise.id} answer={tutorAnswer(response)} correct={live} onNext={onNext} showExplanation={false}>
          <VerdictBadge verdict="unknown" />
          <Reading>{exercise.modelAnswer}</Reading>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-[15.5px] text-muted">
            {exercise.keyPoints.map((kp, i) => (
              <li key={i}>{kp}</li>
            ))}
          </ul>
        </FeedbackFooter>
      )}
    </>
  );
}
