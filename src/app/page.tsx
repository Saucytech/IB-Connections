"use client";

import Image from "next/image";
import type { KeyboardEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createBlankRound,
  difficultyOrder,
  type Difficulty,
  type Round,
} from "@/lib/rounds";
import styles from "./page.module.css";
import { useConfetti } from "./useConfetti";
import {
  addLeaderboardEntry,
  formatTime,
  getLeaderboard,
  type LeaderboardEntry,
} from "./leaderboard";

type Tile = {
  term: string;
  groupTitle: string;
  difficulty: Difficulty;
};

const requiredSelectionCount = 4;
const mistakeLimit = 4;

function seededShuffle(items: Tile[], roundIndex: number, resetCount: number) {
  return [...items].sort((a, b) => {
    const aScore = scoreTerm(a.term, roundIndex, resetCount);
    const bScore = scoreTerm(b.term, roundIndex, resetCount);
    return aScore - bScore;
  });
}

function scoreTerm(term: string, roundIndex: number, resetCount: number) {
  let score = (roundIndex + 3) * 101 + resetCount * 43;
  for (let index = 0; index < term.length; index += 1) {
    score = (score * 31 + term.charCodeAt(index) * (index + 7)) % 1000003;
  }
  return score;
}

function getTiles(round: Round, roundIndex: number, resetCount: number) {
  const tiles = round.groups.flatMap((group) =>
    group.terms.map((term) => ({
      term,
      groupTitle: group.title,
      difficulty: group.difficulty,
    })),
  );
  return seededShuffle(tiles, roundIndex, resetCount);
}

// ─── Timer hook ────────────────────────────────────────────────────────────────
function useTimer(running: boolean) {
  const [elapsed, setElapsed] = useState(0);
  const startRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      return;
    }
    if (startRef.current === null) startRef.current = Date.now() - elapsed;
    const tick = () => {
      setElapsed(Date.now() - (startRef.current ?? Date.now()));
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = useCallback(() => {
    startRef.current = null;
    setElapsed(0);
  }, []);

  const snapshot = useCallback(() => {
    return Date.now() - (startRef.current ?? Date.now());
  }, []);

  return { elapsed, reset, snapshot };
}

// ─── Screens ───────────────────────────────────────────────────────────────────
type Screen = "home" | "game" | "leaderboard" | "teacher";

export default function Home() {
  const [screen, setScreen] = useState<Screen>("home");
  const [rounds, setRounds] = useState<Round[]>([]);
  const [roundsLoading, setRoundsLoading] = useState(true);
  const [roundsError, setRoundsError] = useState("");
  const [competitionMode, setCompetitionMode] = useState(false);
  const [playerName, setPlayerName] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [teacherPassword, setTeacherPassword] = useState("");
  const [teacherError, setTeacherError] = useState("");
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  // round times recorded per round in competition mode
  const [roundTimes, setRoundTimes] = useState<number[]>([]);
  const [totalMistakes, setTotalMistakes] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);

  const fireConfetti = useConfetti();

  const loadRounds = useCallback(async () => {
    setRoundsLoading(true);
    setRoundsError("");

    try {
      const response = await fetch("/api/rounds", { cache: "no-store" });
      const data = (await response.json()) as { rounds?: Round[]; error?: string };

      if (!response.ok || !data.rounds) {
        throw new Error(data.error ?? "Unable to load rounds.");
      }

      setRounds(data.rounds);
    } catch (error) {
      setRoundsError(error instanceof Error ? error.message : "Unable to load rounds.");
    } finally {
      setRoundsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Rounds are server-owned and must be fetched when the client app mounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadRounds();
  }, [loadRounds]);

  function startFreePlay() {
    if (rounds.length === 0) return;
    setCompetitionMode(false);
    setScreen("game");
  }

  function startCompetition() {
    const name = nameInput.trim();
    if (!name || rounds.length === 0) return;
    setPlayerName(name);
    setCompetitionMode(true);
    setRoundTimes([]);
    setTotalMistakes(0);
    setScreen("game");
  }

  function handleGameComplete(times: number[], mistakes: number, completed: number) {
    if (competitionMode) {
      const totalMs = times.reduce((a, b) => a + b, 0);
      const isWin = completed === rounds.length;
      if (isWin) {
        const entry: LeaderboardEntry = {
          name: playerName,
          totalMs,
          roundMs: times,
          mistakes,
          date: new Date().toLocaleDateString(),
        };
        addLeaderboardEntry(entry);
      }
      setRoundTimes(times);
      setTotalMistakes(mistakes);
      setCompletedCount(completed);
      setLeaderboard(getLeaderboard());
      setTimeout(() => setScreen("leaderboard"), 1200);
    }
  }

  function showLeaderboard() {
    setLeaderboard(getLeaderboard());
    setScreen("leaderboard");
  }

  async function handleTeacherLogin() {
    setTeacherError("");

    try {
      const response = await fetch("/api/teacher/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: teacherPassword }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };

      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? "Invalid password.");
      }

      setScreen("teacher");
    } catch (error) {
      setTeacherError(error instanceof Error ? error.message : "Invalid password.");
    }
  }

  if (screen === "leaderboard") {
    return (
      <LeaderboardScreen
        board={leaderboard}
        playerName={playerName}
        roundTimes={roundTimes}
        totalMistakes={totalMistakes}
        completedCount={completedCount}
        totalRounds={rounds.length}
        onPlayAgain={() => {
          setNameInput(playerName);
          setScreen("home");
        }}
      />
    );
  }

  if (screen === "game") {
    return (
      <GameScreen
        rounds={rounds}
        competitionMode={competitionMode}
        playerName={playerName}
        onComplete={handleGameComplete}
        onExit={() => setScreen("home")}
        fireConfetti={fireConfetti}
      />
    );
  }

  if (screen === "teacher") {
    return (
      <TeacherScreen
        rounds={rounds}
        password={teacherPassword}
        onBack={() => setScreen("home")}
        onSaved={(nextRounds) => {
          setRounds(nextRounds);
          setScreen("home");
        }}
      />
    );
  }

  return (
    <HomeScreen
      roundsLoading={roundsLoading}
      roundsError={roundsError}
      roundsCount={rounds.length}
      nameInput={nameInput}
      onNameChange={setNameInput}
      onFreePlay={startFreePlay}
      onCompete={startCompetition}
      onShowLeaderboard={showLeaderboard}
      teacherPassword={teacherPassword}
      teacherError={teacherError}
      onTeacherPasswordChange={setTeacherPassword}
      onTeacherLogin={handleTeacherLogin}
      leaderboard={getLeaderboard()}
    />
  );
}

// ─── Home screen ───────────────────────────────────────────────────────────────
function HomeScreen({
  roundsLoading,
  roundsError,
  roundsCount,
  nameInput,
  onNameChange,
  onFreePlay,
  onCompete,
  onShowLeaderboard,
  teacherPassword,
  teacherError,
  onTeacherPasswordChange,
  onTeacherLogin,
  leaderboard,
}: {
  roundsLoading: boolean;
  roundsError: string;
  roundsCount: number;
  nameInput: string;
  onNameChange: (v: string) => void;
  onFreePlay: () => void;
  onCompete: () => void;
  onShowLeaderboard: () => void;
  teacherPassword: string;
  teacherError: string;
  onTeacherPasswordChange: (v: string) => void;
  onTeacherLogin: () => void;
  leaderboard: LeaderboardEntry[];
}) {
  const playDisabled = roundsLoading || roundsCount === 0;

  return (
    <main className={styles.homePage}>
      <div className={styles.homeCard}>
        <Image
          src="/history-map.svg"
          alt=""
          width={360}
          height={210}
          priority
          className={styles.homeMap}
        />
        <div className={styles.homeBrand}>
          <h1>IB History Connections</h1>
          <span>Draft content. Playable now.</span>
        </div>

        <div className={styles.homeActions}>
          {roundsError && <p className={styles.errorText}>{roundsError}</p>}
          <button className={styles.primaryBtn} disabled={playDisabled} onClick={onFreePlay} type="button">
            {roundsLoading ? "Loading Rounds" : "Free Play"}
          </button>

          <div className={styles.divider}><span>or compete</span></div>

          <div className={styles.competeRow}>
            <input
              className={styles.nameInput}
              maxLength={32}
              onKeyDown={(e) => e.key === "Enter" && onCompete()}
              placeholder="Your name"
              type="text"
              value={nameInput}
              onChange={(e) => onNameChange(e.target.value)}
            />
            <button
              className={styles.competeBtn}
              disabled={!nameInput.trim() || playDisabled}
              onClick={onCompete}
              type="button"
            >
              Start Timed Run
            </button>
          </div>

          {leaderboard.length > 0 && (
            <button className={styles.ghostBtn} onClick={onShowLeaderboard} type="button">
              View Leaderboard ({leaderboard.length})
            </button>
          )}

          <div className={styles.divider}><span>teacher mode</span></div>

          <div className={styles.competeRow}>
            <input
              className={styles.nameInput}
              onKeyDown={(e) => e.key === "Enter" && onTeacherLogin()}
              placeholder="Teacher password"
              type="password"
              value={teacherPassword}
              onChange={(e) => onTeacherPasswordChange(e.target.value)}
            />
            <button
              className={styles.competeBtn}
              disabled={!teacherPassword.trim()}
              onClick={onTeacherLogin}
              type="button"
            >
              Teacher Tools
            </button>
          </div>
          {teacherError && <p className={styles.errorText}>{teacherError}</p>}
        </div>
      </div>
    </main>
  );
}

// ─── Game screen ───────────────────────────────────────────────────────────────
function GameScreen({
  rounds,
  competitionMode,
  playerName,
  onComplete,
  onExit,
  fireConfetti,
}: {
  rounds: Round[];
  competitionMode: boolean;
  playerName: string;
  onComplete: (times: number[], mistakes: number, completedCount: number) => void;
  onExit: () => void;
  fireConfetti: (big?: boolean) => void;
}) {
  const [roundIndex, setRoundIndex] = useState(0);
  const [selectionState, setSelectionState] = useState({
    selected: [] as string[],
    message: "Select four connected terms.",
  });
  const [solved, setSolved] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [resetCount, setResetCount] = useState(0);
  const [showTeacherNotes, setShowTeacherNotes] = useState(false);
  const [completedRounds, setCompletedRounds] = useState<Set<number>>(new Set());
  const [roundTimes, setRoundTimes] = useState<number[]>([]);
  const [cumulativeMistakes, setCumulativeMistakes] = useState(0);
  const [gameComplete, setGameComplete] = useState(false);

  const { elapsed, reset: resetTimer, snapshot } = useTimer(
    competitionMode && !gameComplete,
  );

  const { selected, message } = selectionState;
  const totalRounds = rounds.length;
  const noRounds = totalRounds === 0;
  const round = rounds[roundIndex] ?? createBlankRound(1);
  const tiles = useMemo(
    () => getTiles(round, roundIndex, resetCount),
    [round, roundIndex, resetCount],
  );
  const solvedGroups = round.groups
    .filter((group) => solved.includes(group.title))
    .sort(
      (a, b) =>
        difficultyOrder.indexOf(a.difficulty) -
        difficultyOrder.indexOf(b.difficulty),
    );
  const unsolvedTiles = tiles.filter((tile) => !solved.includes(tile.groupTitle));
  const isComplete = solved.length === round.groups.length;
  const livesLeft = Math.max(mistakeLimit - (cumulativeMistakes + mistakes), 0);
  const isOutOfMistakes = livesLeft <= 0;
  const isLocked = isComplete || isOutOfMistakes;
  const progressLabel = `${livesLeft} of ${mistakeLimit} lives remaining`;

  function updateSelected(next: string[], msg = selectionState.message) {
    setSelectionState({ selected: next, message: msg });
  }

  function updateMessage(msg: string) {
    setSelectionState((current) => ({ ...current, message: msg }));
  }

  function changeRound(nextIndex: number) {
    if (rounds.length === 0) return;
    setRoundIndex(nextIndex);
    updateSelected([], "Select four connected terms.");
    setSolved([]);
    setResetCount(0);
    setShowTeacherNotes(false);
    if (!competitionMode) resetTimer();
  }

  function handleRoundKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    if (rounds.length === 0) return;
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (currentIndex + direction + rounds.length) % rounds.length;
    changeRound(nextIndex);
  }

  function toggleTile(term: string) {
    if (isLocked) return;
    setSelectionState((current) => {
      const sel = current.selected;
      if (sel.includes(term)) {
        return { selected: sel.filter((item) => item !== term), message: "Select four connected terms." };
      }
      if (sel.length >= requiredSelectionCount) {
        return { ...current, message: "Four terms only. Deselect one first." };
      }
      const next = [...sel, term];
      return {
        selected: next,
        message:
          next.length === requiredSelectionCount
            ? "Four selected. Submit your guess."
            : `Select ${requiredSelectionCount - next.length} more.`,
      };
    });
  }

  function submitGuess() {
    if (isLocked) return;
    if (selected.length !== requiredSelectionCount) {
      const remaining = requiredSelectionCount - selected.length;
      updateMessage(
        selected.length === 0
          ? "Select four terms before submitting."
          : `You need ${remaining} more term${remaining === 1 ? "" : "s"} — select exactly four.`,
      );
      return;
    }

    const selectedTiles = tiles.filter((tile) => selected.includes(tile.term));
    const groupTitle = selectedTiles[0].groupTitle;
    const isMatch = selectedTiles.every((tile) => tile.groupTitle === groupTitle);

    if (isMatch) {
      const newSolved = [...solved, groupTitle];
      const roundDone = newSolved.length === round.groups.length;

      if (roundDone) {
        const cumulativeMs = competitionMode ? snapshot() : 0;
        const priorTotal = roundTimes.reduce((a, b) => a + b, 0);
        const roundMs = competitionMode ? cumulativeMs - priorTotal : 0;
        const newRoundTimes = [...roundTimes, roundMs];
        const newCompletedRounds = new Set(completedRounds).add(roundIndex);
        const newCumulativeMistakes = cumulativeMistakes + mistakes;

        setRoundTimes(newRoundTimes);
        setCompletedRounds(newCompletedRounds);
        setCumulativeMistakes(newCumulativeMistakes);

        const allDone = newCompletedRounds.size === totalRounds;
        if (allDone) {
          setGameComplete(true);
          fireConfetti(true);
          onComplete(newRoundTimes, newCumulativeMistakes, newCompletedRounds.size);
        } else {
          fireConfetti(false);
          const nextIndex = (roundIndex + 1) % rounds.length;
          setTimeout(() => changeRound(nextIndex), 900);
        }
      }

      setSolved(newSolved);
      updateSelected(
        [],
        roundDone && completedRounds.size + 1 === totalRounds
          ? "All rounds complete! Amazing work."
          : roundDone
            ? "Round complete!"
            : "Correct.",
      );
      return;
    }

    const maxSameGroup = Math.max(
      ...round.groups.map(
        (group) => selectedTiles.filter((tile) => tile.groupTitle === group.title).length,
      ),
    );
    const nextMistakes = mistakes + 1;
    const nextLivesLeft = mistakeLimit - (cumulativeMistakes + nextMistakes);
    setMistakes(nextMistakes);
    updateMessage(
      nextLivesLeft <= 0
        ? "Out of lives. Run over."
        : maxSameGroup === 3
          ? "One away."
          : "Not a group.",
    );
    if (nextLivesLeft <= 0) {
      setGameComplete(true);
      onComplete(roundTimes, cumulativeMistakes + nextMistakes, completedRounds.size);
    }
  }

  function clearSelection() { updateSelected([], "Selection cleared."); }
  function resetRound() {
    const confirmed = window.confirm(
      "Reset this round? Solved groups and mistakes will be cleared.",
    );
    if (!confirmed) return;
    updateSelected([], "Round reset and reshuffled.");
    setSolved([]);
    setMistakes(0);
    setResetCount((c) => c + 1);
  }
  function shuffleRemaining() {
    updateSelected([], "Remaining terms reshuffled.");
    setResetCount((c) => c + 1);
  }
  function endRunEarly() {
    if (!competitionMode || gameComplete) return;
    const remaining = totalRounds - completedRounds.size;
    if (remaining === 0) return;
    const ok = window.confirm(
      `End your run now? You've completed ${completedRounds.size} of ${totalRounds} rounds. Your score will be based on what you've finished so far.`,
    );
    if (!ok) return;
    setGameComplete(true);
    onComplete(roundTimes, cumulativeMistakes + mistakes, completedRounds.size);
  }

  if (noRounds) {
    return (
      <main className={styles.page}>
        <div className={styles.gameShell}>
          <section className={styles.boardPanel}>
            <p>No rounds are available yet.</p>
            <button className={styles.exitBtn} onClick={onExit} type="button">
              ← Back to menu
            </button>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.gameShell}>
        {/* Context panel */}
        <aside className={styles.contextPanel}>
          <Image src="/history-map.svg" alt="" width={340} height={200} priority className={styles.mapImage} />
          <div className={styles.brandBlock}>
            <h1>IB History Connections</h1>
            <h2>{round.title}</h2>
            <p>{round.subtitle}</p>
          </div>

          <button className={styles.exitBtn} onClick={onExit} type="button">
            ← Back to menu
          </button>

          {competitionMode && (
            <div className={styles.competitionBadge}>
              <span className={styles.competitionLabel}>Competition</span>
              <strong className={styles.competitionName}>{playerName}</strong>
              <div className={styles.timerDisplay}>{formatTime(elapsed)}</div>
              <div className={styles.roundProgress}>
                Round {roundIndex + 1} / {totalRounds}
                {" · "}
                {completedRounds.size} done
              </div>
              <button
                onClick={endRunEarly}
                type="button"
                style={{
                  marginTop: "0.75rem",
                  padding: "8px 14px",
                  borderRadius: "999px",
                  border: "1px solid rgba(0,0,0,0.35)",
                  background: "transparent",
                  color: "inherit",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                End Run
              </button>
            </div>
          )}
        </aside>

        {/* Board panel */}
        <section
          aria-labelledby={`round-tab-${roundIndex + 1}`}
          className={styles.boardPanel}
          id="history-connections-board"
          role="tabpanel"
        >
          <div className={styles.optionHeader}>
            <h3>Round {roundIndex + 1}</h3>
            <span className={styles.selectedCount}>
              {selected.length}/{requiredSelectionCount} selected
            </span>
            <button
              className={styles.mobileReset}
              onClick={resetRound}
              type="button"
            >
              Reset
            </button>
          </div>


          <div className={styles.solvedGroups}>
            {solvedGroups.map((group) => (
              <section
                className={`${styles.solvedGroup} ${styles[group.difficulty.toLowerCase()]}`}
                key={group.title}
              >
                <h3>{group.title}</h3>
                <p>{group.terms.join(", ")}</p>
              </section>
            ))}
          </div>

          <div
            aria-label="Term options. Select exactly four."
            aria-multiselectable="true"
            className={styles.tileGrid}
            role="listbox"
          >
            {unsolvedTiles.map((tile) => {
              const selectedIndex = selected.indexOf(tile.term);
              const isSelected = selectedIndex >= 0;
              return (
                <button
                  aria-selected={isSelected}
                  className={`${styles.tile} ${isSelected ? styles.selected : ""}`}
                  disabled={isLocked}
                  key={tile.term}
                  onClick={() => toggleTile(tile.term)}
                  role="option"
                  type="button"
                >
                  {isSelected && (
                    <span className={styles.checkmark} aria-hidden="true">
                      {selectedIndex + 1}
                    </span>
                  )}
                  <span className={styles.tileLabel}>{tile.term}</span>
                </button>
              );
            })}
          </div>

          <div
            aria-label={progressLabel}
            role="status"
            style={{
              display: "flex",
              justifyContent: "center",
              gap: "0.75rem",
              margin: "1rem 0",
            }}
          >
            {Array.from({ length: mistakeLimit }).map((_, i) => {
              const alive = i < livesLeft;
              return (
                <span
                  key={i}
                  aria-hidden="true"
                  style={{
                    width: "0.75rem",
                    height: "0.75rem",
                    borderRadius: "50%",
                    background: alive ? "#22c55e" : "rgba(0,0,0,0.25)",
                    boxShadow: alive
                      ? "0 0 8px #22c55e"
                      : "inset 0 0 0 1px rgba(0,0,0,0.7)",
                    transition: "background 200ms ease, box-shadow 200ms ease",
                  }}
                />
              );
            })}
          </div>

          <footer className={styles.controls}>
            <p aria-live="polite">{message}</p>
            <div className={styles.actions}>
              <button onClick={shuffleRemaining} type="button">Shuffle</button>
              <button onClick={clearSelection} type="button">Deselect All</button>
              <button
                className={styles.primaryAction}
                disabled={isLocked}
                onClick={submitGuess}
                type="button"
              >
                Submit
              </button>
            </div>
          </footer>

          <div className={styles.roundPicker} role="tablist" aria-label="Rounds">
            {rounds.map((item, index) => {
              const isRoundLocked = index > 0 && !completedRounds.has(index - 1);
              const isDone = completedRounds.has(index);
              return (
                <button
                  aria-controls="history-connections-board"
                  aria-selected={index === roundIndex}
                  className={`${index === roundIndex ? styles.activeRound : ""} ${isRoundLocked ? styles.lockedRound : ""} ${isDone ? styles.doneRound : ""}`}
                  disabled={isRoundLocked}
                  id={`round-tab-${index + 1}`}
                  key={item.title}
                  onClick={() => changeRound(index)}
                  onKeyDown={(event) => handleRoundKeyDown(event, index)}
                  role="tab"
                  tabIndex={index === roundIndex ? 0 : -1}
                  title={isRoundLocked ? "Complete the previous round to unlock" : undefined}
                  type="button"
                >
                  <span>Round {index + 1}{isDone ? " ✓" : ""}</span>
                  {isRoundLocked ? "Locked" : item.title}
                </button>
              );
            })}
          </div>

          <section className={styles.teacherNotes}>
            <div className={styles.teacherNotesHeader}>
              <div>
                <p>Answer Key</p>
                <h3>Teacher Notes</h3>
              </div>
              <button
                aria-expanded={showTeacherNotes}
                onClick={() => setShowTeacherNotes((c) => !c)}
                type="button"
              >
                {showTeacherNotes ? "Hide" : "Reveal"}
              </button>
            </div>
            {showTeacherNotes && (
              <div className={styles.teacherNotesGrid}>
                {round.groups.map((group) => (
                  <article key={group.title}>
                    <span>{group.difficulty}</span>
                    <strong>{group.title}</strong>
                    <p>{group.rationale}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}

// ─── Leaderboard screen ────────────────────────────────────────────────────────
function TeacherScreen({
  rounds,
  password,
  onBack,
  onSaved,
}: {
  rounds: Round[];
  password: string;
  onBack: () => void;
  onSaved: (rounds: Round[]) => void;
}) {
  const [draftRounds, setDraftRounds] = useState<Round[]>(rounds);
  const [selectedRound, setSelectedRound] = useState(0);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const round = draftRounds[selectedRound] ?? createBlankRound(1);

  function updateRound(patch: Partial<Round>) {
    setDraftRounds((current) =>
      current.map((item, index) => (index === selectedRound ? { ...item, ...patch } : item)),
    );
  }

  function updateGroup(groupIndex: number, patch: Partial<Round["groups"][number]>) {
    updateRound({
      groups: round.groups.map((group, index) =>
        index === groupIndex ? { ...group, ...patch } : group,
      ),
    });
  }

  function updateTerm(groupIndex: number, termIndex: number, value: string) {
    updateGroup(groupIndex, {
      terms: round.groups[groupIndex].terms.map((term, index) =>
        index === termIndex ? value : term,
      ),
    });
  }

  function addRound() {
    setDraftRounds((current) => {
      const next = [...current, createBlankRound(current.length + 1)];
      setSelectedRound(next.length - 1);
      return next;
    });
  }

  function removeCurrentRound() {
    if (draftRounds.length <= 1) return;
    const confirmed = window.confirm(`Delete "${round.title || "Untitled round"}"?`);
    if (!confirmed) return;
    setDraftRounds((current) => current.filter((_, index) => index !== selectedRound));
    setSelectedRound((current) => Math.max(0, current - 1));
  }

  async function saveRounds() {
    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/teacher/rounds", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-teacher-password": password,
        },
        body: JSON.stringify({ rounds: draftRounds }),
      });
      const data = (await response.json()) as { rounds?: Round[]; error?: string };

      if (!response.ok || !data.rounds) {
        throw new Error(data.error ?? "Unable to save rounds.");
      }

      setMessage("Saved.");
      onSaved(data.rounds);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save rounds.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className={styles.teacherPage}>
      <section className={styles.teacherShell}>
        <header className={styles.teacherTopbar}>
          <div>
            <p>Teacher Mode</p>
            <h1>Round Editor</h1>
          </div>
          <div className={styles.teacherTopActions}>
            <button onClick={addRound} type="button">Add Round</button>
            <button disabled={draftRounds.length <= 1} onClick={removeCurrentRound} type="button">
              Delete Round
            </button>
            <button onClick={onBack} type="button">Back</button>
            <button className={styles.primaryAction} disabled={saving} onClick={saveRounds} type="button">
              {saving ? "Saving" : "Save All"}
            </button>
          </div>
        </header>

        {message && <p className={styles.teacherMessage}>{message}</p>}

        <div className={styles.teacherLayout}>
          <nav className={styles.teacherRoundList} aria-label="Editable rounds">
            {draftRounds.map((item, index) => (
              <button
                className={index === selectedRound ? styles.activeRound : ""}
                key={`${item.title}-${index}`}
                onClick={() => setSelectedRound(index)}
                type="button"
              >
                <span>Round {index + 1}</span>
                {item.title || "Untitled round"}
              </button>
            ))}
          </nav>

          <section className={styles.teacherEditor}>
            <label>
              Round name
              <input
                value={round.title}
                onChange={(event) => updateRound({ title: event.target.value })}
              />
            </label>
            <label>
              Round description
              <input
                value={round.subtitle}
                onChange={(event) => updateRound({ subtitle: event.target.value })}
              />
            </label>

            <div className={styles.groupEditorGrid}>
              {round.groups.map((group, groupIndex) => (
                <article className={styles.groupEditor} key={group.difficulty}>
                  <div className={styles.groupEditorHeader}>
                    <span>{group.difficulty}</span>
                    <input
                      value={group.title}
                      onChange={(event) => updateGroup(groupIndex, { title: event.target.value })}
                    />
                  </div>

                  <div className={styles.termEditorGrid}>
                    {group.terms.map((term, termIndex) => (
                      <label key={termIndex}>
                        Term {termIndex + 1}
                        <input
                          value={term}
                          onChange={(event) => updateTerm(groupIndex, termIndex, event.target.value)}
                        />
                      </label>
                    ))}
                  </div>

                  <label>
                    Answer note
                    <textarea
                      value={group.rationale}
                      onChange={(event) => updateGroup(groupIndex, { rationale: event.target.value })}
                    />
                  </label>
                </article>
              ))}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}

function LeaderboardScreen({
  board,
  playerName,
  roundTimes,
  totalMistakes,
  completedCount,
  totalRounds,
  onPlayAgain,
}: {
  board: LeaderboardEntry[];
  playerName: string;
  roundTimes: number[];
  totalMistakes: number;
  completedCount: number;
  totalRounds: number;
  onPlayAgain: () => void;
}) {
  const totalMs = roundTimes.reduce((a, b) => a + b, 0);
  const isWin = completedCount === totalRounds;
  const totalSeconds = Math.max(1, Math.round(totalMs / 1000));
  const score = Math.max(
    0,
    completedCount * 1000 - totalSeconds - totalMistakes * 25,
  );

  return (
    <main className={styles.leaderboardPage}>
      <div className={styles.leaderboardCard}>
        <div className={styles.leaderboardHeader}>
          <p>IB History Connections</p>
          <h1>Leaderboard</h1>
        </div>

        {(roundTimes.length > 0 || completedCount >= 0) && (
          <div className={styles.myResult}>
            <p className={styles.myResultLabel}>
              Your run — {playerName} —{" "}
              <strong style={{ color: isWin ? "#22c55e" : "#dc2626" }}>
                {isWin ? "WIN" : "DID NOT FINISH"}
              </strong>
            </p>
            <div className={styles.myResultStats}>
              <div>
                <span>Score</span>
                <strong>{score}</strong>
              </div>
              <div>
                <span>Rounds completed</span>
                <strong>{completedCount} / {totalRounds}</strong>
              </div>
              <div>
                <span>Total time</span>
                <strong>{formatTime(totalMs)}</strong>
              </div>
              <div>
                <span>Mistakes</span>
                <strong>{totalMistakes}</strong>
              </div>
              {roundTimes.map((t, i) => (
                <div key={i}>
                  <span>Round {i + 1}</span>
                  <strong>{formatTime(t)}</strong>
                </div>
              ))}
            </div>
          </div>
        )}

        <table className={styles.leaderTable}>
          <thead>
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Total</th>
              <th>Mistakes</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {board.map((entry, i) => (
              <tr
                key={`${entry.name}-${i}`}
                className={entry.name === playerName && entry.totalMs === totalMs ? styles.myRow : ""}
              >
                <td>{i + 1}</td>
                <td>{entry.name}</td>
                <td>{formatTime(entry.totalMs)}</td>
                <td>{entry.mistakes}</td>
                <td>{entry.date}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className={styles.leaderActions}>
          <button className={styles.primaryBtn} onClick={onPlayAgain} type="button">
            Play Again
          </button>
        </div>
      </div>
    </main>
  );
}
