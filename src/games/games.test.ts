import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { GAMES, gamesForGroup, getGame, getLoadedGame, loadGame } from './registry';
import { pairFor } from './duell/index';
import { useApp } from '../store/app';
import { encodeState, decodeState } from '../features/party/PartyContext';
import type { GameAction, GamePlayer } from './types';
import type { CardGameState } from './card-engine/createCardGame';
import { cardFromIndex } from './shared/deck';

// Die Module kommen als eigene Chunks – für die Verhaltenstests alle laden.
const DEFS = await Promise.all(GAMES.map((g) => loadGame(g.id)));

const players = (n: number): GamePlayer[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    name: `Spieler ${i}`,
    color: 'indigo',
    online: true,
    isHost: i === 0,
  }));

const act = (type: string, by = 'p0', extra: Record<string, unknown> = {}): GameAction => ({
  type,
  by,
  at: Date.now(),
  ...extra,
});

/**
 * Alle Aktionstypen, die in den Spielen vorkommen – aus dem Quelltext gelesen,
 * nicht von Hand gepflegt.
 *
 * Eine Handliste war der blinde Fleck der ersten Fassung: die Maexchen-
 * Aktionen fehlten darin, und genau dort lag eine Sackgasse. Spaeter fielen
 * `arm`, `go`, `nextSpeaker` und `seen` auf, waehrend `reveal` gelistet war,
 * obwohl es die Aktion gar nicht gibt.
 *
 * BLINDER FLECK, der bleibt: erkannt wird nur das Muster `case '<name>'` in
 * den Reducern. Ein Reducer, der Aktionen anders verzweigt, faellt durch.
 */
function readActionTypes(): string[] {
  const root = `${process.cwd()}/src/games`;
  const namen = new Set<string>();
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.tsx?$/.test(entry.name) || entry.name.includes('.test.')) continue;
      for (const m of readFileSync(full, 'utf8').matchAll(/case '([a-zA-Z]+)'/g)) {
        namen.add(m[1]);
      }
    }
  };
  walk(root);
  return [...namen].sort();
}

const ACTION_TYPES = readActionTypes();

/**
 * Parametervarianten. Eine Aktion kann mit dem einen Wert abgelehnt und mit
 * dem anderen angenommen werden – ohne Varianten haette der Test die
 * Maexchen-Sackgasse nicht gesehen, weil `announce` nur mit einem einzigen
 * Rang probiert worden waere.
 *
 * Welche Felder es geben MUSS, prueft der Test „deckt jedes Feld ab" weiter
 * unten – er liest sie aus den Reducern und meldet jede Luecke. Vorher war
 * diese Liste handgepflegt und damit selbst der blinde Fleck: als Top Ten
 * `action.id` zu lesen begann, fand der Sackgassen-Test keinen Ausweg mehr
 * und meldete einen Fehler, den es nicht gab.
 *
 * BLINDER FLECK, der bleibt: die WERTE sind geraten, nur die NAMEN sind
 * abgeleitet. Ein
 * Reducer, der einen Wert ausserhalb dieser Auswahl verlangt, wird nur
 * unvollstaendig geprueft. Ein leerer Ausweg faellt dann als Sackgasse auf –
 * dann gehoert der Wert hierher, nicht die Pruefung entschaerft.
 */
const VARIANTS: Record<string, unknown>[] = [
  {
    text: 'Antwort', target: 'p1', mode: 'wahrheit', heat: 1, answer: 'rot',
    order: ['p1', 'p0'], winner: 'p1', value: 42, index: 0, side: 'left',
    lie: 0, statements: ['a', 'b', 'c'], id: 'p1', word: 'a', who: 'p1',
    counts: { p1: 1 }, guesses: { p1: 0 }, slot: 0,
  },
  {
    text: 'Zweite', target: 'p2', mode: 'pflicht', heat: 3, answer: 'hoch',
    order: ['p0', 'p1'], winner: 'p2', value: 7, index: 1, side: 'right',
    lie: 1, statements: ['x', 'y', 'z'], id: 'p2', word: 'b', who: 'p2',
    counts: { p2: 2 }, guesses: { p2: 1 }, slot: 31,
  },
  // Spielerbezuege ueber den GANZEN Kader, nicht nur p1/p2: Top Ten deckt
  // nacheinander jede Person auf und blieb mit zwei IDs nach zwei Schritten
  // stehen – der Sackgassen-Test meldete dann ein Spiel als kaputt, das es
  // nicht war.
  { id: 'p0', target: 'p0', winner: 'p0', who: 'p0', index: 0 },
  { id: 'p3', target: 'p3', winner: 'p3', who: 'p3', index: 3 },
  { id: 'p4', target: 'p4', winner: 'p4', who: 'p4', index: 4 },
  { rank: 0, value: 1, index: 2, answer: 'innen' },
  { rank: 14, value: 100, answer: 'tief' },
  { rank: 20, answer: '1' },
  // Mäxchen: das Urteil nach dem Aufdecken. Ich hab noch nie: die eigene Antwort.
  { lied: true, answer: 'yes' },
  { lied: false, answer: 'no' },
  { outcome: 'refused' },
  // Card-engine actions carry the originating turn to reject delayed taps.
  { turnKey: '1:0' },
  // Nur der NAME. Eine gueltige Handkarte ist ein Index in einen gemischten
  // Stapel von 600 – den trifft kein fester Wert. Die echten Werte liefert
  // `handVariants()` aus dem Zustand. `card` ist dasselbe fuer die einzelne
  // Karte, die im Busfahrer auf die Pyramide gelegt wird.
  { cards: [], card: -1, to: '' },
  // Lückenfüller: Text zu einer Blankokarte.
  { texts: ['frei geschrieben'] },
  // Ring of Fire: der Finger waehlt einen Platz im Kranz. 51 prueft den Rand,
  // 200 einen Platz, den es gar nicht gibt.
  { slot: 51 },
  { slot: 200 },
  { heat: 2, answer: 'aussen', value: 0 },
  // Wer bin ich: die Kategorie würfeln oder aus der Liste nehmen, dazu die Stufe.
  { random: true, level: 'schwer' },
  { cat: 0, level: 'leicht' },
  { cat: -1, random: false, level: 'brutal' },
  // Stichmagie: Einrichten (Sonderkarte, Voreinstellung, Regel, Länge) und
  // die Wahl beim Ausspielen (Farbe, Gestalt). `take` ist wie `card` eine
  // Kartennummer – die echten Werte liefert `turnVariants()` aus dem Zustand.
  { special: 'bombe', preset: 'alle', rule: 'noEvenBids', on: true, length: 'kurz', suit: 0 },
  { special: 'hexe', preset: 'klassisch', rule: 'forehead', on: false, length: 'voll', suit: -1 },
  { suit: 2, shape: 'magier', take: -1, value: -1 },
  // UNO: die Farbe, die zu einer schwarzen Karte gesagt wird. -1 ist keine
  // Farbe – der Reducer faellt dann auf die haeufigste Farbe der Resthand zurueck.
  { color: 0 },
  { color: 3 },
  { color: -1 },
  // Meme-Duell: Texte fürs Meme, Bastelzeit und ein Modus, den es dort gibt.
  // Die Stimme selbst hängt am gerade gezeigten Meme – die liefert
  // `memeVariants()` aus dem Zustand.
  { texts: ['Oben', 'Unten'], seconds: 60, mode: 'gleich', kind: 'lachen', rounds: 3, count: 8, scope: 'round' },
  { texts: ['', 'Nur unten'], seconds: 45, mode: 'themen', kind: 'herz', rounds: 0, count: 0, scope: 'game' },
  // Runde und Vorlage binden neue Editor-Aktionen an den Entwurf. Die
  // tatsächlich passenden Werte liefert `memeVariants()` aus dem Zustand.
  { round: 1, template: 'drake' },
];

/**
 * Gibt es aus diesem Zustand einen Weg WEITERZUSPIELEN?
 *
 * `restart` zaehlt bewusst nicht: es kann jeden Zustand verlassen und wuerde
 * jede Sackgasse zudecken. Genau daran ist eine erste Fassung dieses Tests
 * gescheitert – sie blieb gruen, obwohl die Maexchen-Sackgasse offen war.
 */
const ESCAPE_HATCHES = new Set(['restart']);

/**
 * Welche Felder die Reducer aus `action` lesen – aus der Quelle, nicht
 * gepflegt. `by`, `at` und `type` traegt jede Aktion ohnehin.
 */
function readActionFields(): string[] {
  const root = `${process.cwd()}/src/games`;
  const namen = new Set<string>();
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.tsx?$/.test(entry.name) || entry.name.includes('.test.')) continue;
      for (const m of readFileSync(full, 'utf8').matchAll(/action\.([a-zA-Z]+)/g)) {
        if (!['by', 'at', 'type'].includes(m[1])) namen.add(m[1]);
      }
    }
  };
  walk(root);
  return [...namen].sort();
}

/**
 * Personenbezuege aus dem KADER erzeugt, nicht geraten: ein Spiel mit neun
 * Personen braucht neun IDs. Eine feste Liste `p0`–`p4` liess den
 * Sackgassen-Test bei groesseren Runden ein gesundes Spiel als kaputt melden.
 */
function personVariants(roster: GamePlayer[]): Record<string, unknown>[] {
  return roster.map((p) => ({ id: p.id, target: p.id, winner: p.id, who: p.id, to: p.id }));
}

/**
 * Kartenbezuege aus dem ZUSTAND erzeugt, nicht geraten: eine Handkarte ist ein
 * Index in einen gemischten Stapel von 600 Karten. Ein fester Wert trifft ihn
 * praktisch nie, und der Sackgassen-Test meldet dann ein gesundes Spiel als
 * kaputt – genau der Fall, den `personVariants` fuer IDs schon loest.
 */
function handVariants(state: unknown): Record<string, unknown>[] {
  const hands = (state as { hands?: Record<string, number[]> } | null)?.hands;
  if (!hands) return [];
  const out: Record<string, unknown>[] = [];
  for (const cards of Object.values(hands)) {
    if (!Array.isArray(cards) || !cards.length) continue;
    // `cards` fuer Lueckenfueller (eine Abgabe), `card` fuer Busfahrer (eine
    // einzelne Handkarte in der Pyramide). Beide Werte stammen aus dem
    // Zustand, nicht aus einer Liste geratener Zahlen.
    out.push({ cards: cards.slice(0, 1), card: cards[0] });
    if (cards.length > 1) out.push({ cards: cards.slice(0, 2), card: cards[1] });
  }
  return out;
}

/**
 * Züge der Person, die gerade dran ist – aus dem ZUSTAND, nicht geraten.
 *
 * Ein Stichspiel prüft beim Ansagen, WER dran ist (`who`), und beim Legen,
 * ob die Karte gerade erlaubt ist (Farbe bedienen). Die ersten zwei Karten
 * aus `handVariants` sind oft nicht erlaubt; ohne alle Karten der Person am
 * Zug fände der Sackgassen-Test keinen Ausweg und meldete ein gesundes Spiel.
 * Greift nur, wenn es eine Hand zu `state.turn` gibt.
 */
function turnVariants(state: unknown): Record<string, unknown>[] {
  const s = state as {
    turn?: unknown;
    hands?: Record<string, number[]>;
    trick?: { card?: unknown }[];
  } | null;
  if (!s || typeof s.turn !== 'string' || !Array.isArray(s.hands?.[s.turn])) return [];
  const hand = s.hands![s.turn];
  const out: Record<string, unknown>[] = [0, 1, -1].map((value) => ({ who: s.turn, value }));
  for (const card of hand) out.push({ card });
  for (const t of s.trick ?? []) {
    if (typeof t?.card === 'number' && hand.length) out.push({ card: hand[0], take: t.card });
  }
  return out;
}

/**
 * Entwürfe und Stimmen fürs Meme-Duell – aus dem ZUSTAND. Neue Editor-Aktionen
 * sind an Runde und Vorlage gebunden; geraten träfen sie höchstens zufällig.
 * Eine Stimme gilt nur für das
 * Meme, das gerade läuft (`target` = Autor), und nur mit -1, 0 oder 1. Eine
 * geratene Kombination aus Person und Wert trifft das selten.
 */
function memeVariants(state: unknown): Record<string, unknown>[] {
  const s = state as {
    phase?: string; order?: unknown; showing?: unknown;
    round?: unknown; drawn?: Record<string, unknown>;
  } | null;
  if (s?.phase === 'create' && typeof s.round === 'number' && s.drawn) {
    return Object.values(s.drawn)
      .filter((template) => typeof template === 'string')
      .map((template) => ({ round: s.round, template, texts: ['Oben', 'Unten'] }));
  }
  if (s?.phase !== 'vote' || !Array.isArray(s.order) || typeof s.showing !== 'number') return [];
  const target = s.order[s.showing];
  return [1, 0, -1].map((value) => ({ target, value }));
}

const variantsFor = (roster: GamePlayer[], state?: unknown) => [
  ...VARIANTS,
  ...personVariants(roster),
  ...handVariants(state),
  ...turnVariants(state),
  ...memeVariants(state),
];

function hasEscape(
  game: { reduce: (s: unknown, a: GameAction, p: GamePlayer[]) => unknown },
  state: unknown,
  roster: GamePlayer[],
): boolean {
  for (const type of ACTION_TYPES) {
    if (ESCAPE_HATCHES.has(type)) continue;
    for (const extra of variantsFor(roster, state)) {
      for (const by of roster) {
        if (game.reduce(state, act(type, by.id, extra), roster) !== state) return true;
      }
    }
  }
  return false;
}

/** Eine beendete Partie DARF stillstehen – dort ist „Noch eine Runde" der Weg. */
function isFinished(state: unknown): boolean {
  const s = state as { phase?: string; over?: boolean };
  return s.over === true || s.phase === 'over' || s.phase === 'final';
}

describe('Modulgrenzen', () => {
  /**
   * Aus `src/games/` darf statisch nur `features/party/` importiert werden.
   *
   * `features/party` haengt am App-Root und ist ausgewertet, lange bevor ein
   * Spiel-Chunk laedt – diese Kante traegt seit jeher. Jede andere Kante nach
   * `features/` ist eine Falle: `features/bac` etwa zieht ueber
   * `nightSummary` die Spiele-Registry, und die laedt ihrerseits die
   * Spiel-Chunks. Als statischer Import entsteht daraus ein Zyklus, in dem
   * `PartyCtx` noch nicht ausgewertet ist – jedes Kartenspiel stirbt dann
   * beim Start mit „useParty muss innerhalb von PartyProvider benutzt
   * werden", und zwar in einer Datei, die niemand angefasst hat.
   *
   * Erlaubt bleibt der dynamische Import (`import(...)` in `lazy`), denn der
   * erzeugt keine statische Abhaengigkeit.
   */
  const ERLAUBT = ['features/party/'];

  it('greift aus games/ nur nach features/party/', () => {
    // process.cwd() ist unter vitest das Projektwurzelverzeichnis.
    const root = `${process.cwd()}/src/games`;
    const treffer: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = `${dir}/${entry.name}`;
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.tsx?$/.test(entry.name) || entry.name.endsWith('.test.tsx')) continue;
        if (entry.name.endsWith('.test.ts')) continue;
        for (const line of readFileSync(full, 'utf8').split('\n')) {
          // Statisch heisst: eine import-Anweisung am Zeilenanfang. `lazy(() =>
          // import('...'))` steht nie am Zeilenanfang und ist erlaubt.
          const m = line.match(/^\s*import\s[^(]*from\s+['"][^'"]*(features\/[\w-]+\/)/);
          if (m && !ERLAUBT.includes(m[1])) {
            treffer.push(`${full.replace(`${process.cwd()}/`, '')}: ${line.trim()}`);
          }
        }
      }
    };
    walk(root);
    expect(
      treffer,
      `verbotene statische Importe (erlaubt: ${ERLAUBT.join(', ')}):\n${treffer.join('\n')}`,
    ).toEqual([]);
  });
});

describe('Kein Spiel laeuft in eine Sackgasse', () => {
  /**
   * Stichprobe, kein Beweis: der Lauf nimmt in jedem Schritt die erste
   * Aktion mit dem ersten Parametersatz, die den Zustand wirklich veraendert,
   * und kommt so tief ins Spiel statt an abgelehnten Aktionen haengenzubleiben.
   * Mehrere Startrotationen fahren unterschiedliche Wege ab.
   *
   * Verifiziert: nimmt man den Maexchen-Fix zurueck, meldet dieser Test
   * „maexchen / Lauf 0, Schritt 13". Ohne die Parameterrotation tat er das
   * NICHT – er lief an dem Zustand vorbei, in dem die Sackgasse lag.
   *
   * BLINDER FLECK: Was die Aktionsliste oder die Parametervarianten nicht
   * hergeben, sieht auch dieser Test nicht. Der gezielte Maexchen-Test
   * darunter deckt den bekannten Fall unabhaengig davon ab.
   */
  it('laesst aus jedem erreichbaren Zustand mindestens eine Aktion zu', () => {
    // Auch am Minimum und bei grosser Runde: eine Sackgasse, die nur bei genau
    // drei Personen oder erst ab neun entsteht (etwa ein Modulo ueber
    // `order.length`), saehe ein Lauf mit fester Funferbesetzung strukturell nie.
    for (const g of DEFS) {
      // Zwei nur fuer die Spiele, die zu zweit ueberhaupt erlaubt sind – die
      // uebrigen sind dort gesperrt, eine Sackgasse bei n=2 waere fuer sie
      // kein Befund, sondern ein falsch rotes Ergebnis.
      const groessen = g.minPlayers <= 2 ? [2, 3, 5, 9] : [3, 5, 9];
      for (const groesse of groessen) {
        const rot = groesse % VARIANTS.length;
        const roster = players(groesse);
        let state: unknown = g.createState(roster);
        expect(hasEscape(g, state, roster), `${g.id} / Start mit ${groesse}`).toBe(true);
        for (let i = 0; i < 120; i++) {
          let moved = false;
          for (let k = 0; k < ACTION_TYPES.length && !moved; k++) {
            const type = ACTION_TYPES[(i + k + rot) % ACTION_TYPES.length];
            if (ESCAPE_HATCHES.has(type)) continue;
            // Auch die Parameter durchrotieren: sonst wird `announce` immer
            // mit demselben Rang probiert und der Lauf erreicht nie den
            // Zustand „Maexchen steht", in dem die Sackgasse lag.
            const alle = variantsFor(roster, state);
            for (let v = 0; v < alle.length && !moved; v++) {
              const extra = alle[(i + rot + v) % alle.length];
              const by = roster[(i + k) % roster.length].id;
              const next = g.reduce(state, act(type, by, extra), roster);
              if (next !== state) {
                state = next;
                moved = true;
              }
            }
          }
          if (!moved || isFinished(state)) break;
          expect(hasEscape(g, state, roster), `${g.id} / ${groesse} Spieler, Schritt ${i}`).toBe(true);
        }
      }
    }
    // Eigenes Zeitlimit: 18 Spiele mal bis zu vier Rundengroessen mal 120
    // Schritte mal alle Parametervarianten. Isoliert sind das rund 3 s, unter
    // der vollen Suite auf dieser Maschine ueber 5 – und 5 s ist der
    // Standardwert von Vitest. Ohne das Limit wird der Test flakig, sobald
    // eine Gruppengroesse dazukommt.
  }, 30_000);

  it('deckt jedes Feld ab, das ein Reducer aus der Aktion liest', () => {
    // Ohne diesen Test faellt eine fehlende Parametervariante als
    // „Sackgasse" auf – an einem Spiel, das gar keine hat. Genau das ist bei
    // Top Ten passiert, als es `action.id` zu lesen begann.
    const gelesen = readActionFields();
    // Nahe an der echten Zahl (heute 18): eine Regression, die die Haelfte der
    // Felder verliert - etwa weil ein Reducer kuenftig destrukturiert statt
    // `action.feld` zu schreiben -, bliebe bei einer Schranke von 8 gruen.
    expect(gelesen.length, 'zu wenige Aktionsfelder gefunden').toBeGreaterThan(15);
    const abgedeckt = new Set(VARIANTS.flatMap((v) => Object.keys(v)));
    const fehlend = gelesen.filter((f) => !abgedeckt.has(f));
    expect(fehlend, `Parametervarianten kennen diese Felder nicht: ${fehlend.join(', ')}`).toEqual(
      [],
    );
  });

  it('beendet die Runde, wenn jemand ein Maexchen glaubt', () => {
    // Der konkrete Fall, an dem die Runde einmal starb: Maexchen angesagt,
    // der Naechste glaubt – dann hatte niemand mehr einen Knopf. Heute
    // verliert, wer es glaubt, und die naechste Runde ist erreichbar.
    const g = getLoadedGame('maexchen')!;
    const roster = players(3);
    let s = g.createState(roster);
    s = g.reduce(s, act('roll', s.order[0]), roster);
    s = g.reduce(s, act('pass', s.order[0]), roster);
    s = g.reduce(s, act('believeMaexchen', s.order[1]), roster);
    expect(s.phase).toBe('reveal');
    expect(hasEscape(g, s, roster), 'maexchen nach geglaubtem Maexchen').toBe(true);
    expect(g.reduce(s, act('nextRound', 'p0'), roster).phase).toBe('roll');
  });
});

describe('Registry', () => {
  it('hat eindeutige IDs', () => {
    const ids = GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('beschreibt jedes Spiel vollstaendig', () => {
    for (const g of GAMES) {
      expect(g.name.length).toBeGreaterThan(2);
      expect(g.tagline.length).toBeGreaterThan(5);
      expect(g.howTo.length).toBeGreaterThanOrEqual(2);
      expect(g.minPlayers).toBeGreaterThanOrEqual(2);
      expect(g.maxPlayers).toBeGreaterThan(g.minPlayers);
      expect(g.tags.length).toBeGreaterThan(0);
      expect(g.accent).toMatch(/^var\(--/);
      expect(g.icon.length).toBeGreaterThan(2);
    }
  });

  it('deckt die Zielgruppe von 2 bis 16 Spielern ab', () => {
    for (let n = 2; n <= 16; n++) {
      expect(gamesForGroup(n, true).length, `${n} Spieler`).toBeGreaterThan(0);
      expect(gamesForGroup(n, false).length, `${n} Spieler ohne Lobby`).toBeGreaterThan(0);
    }
  });

  // Die Untergrenze allein bindet nicht: sobald EIN Spiel auf zwei steht, ist
  // sie wahr. Diese beiden Zeilen halten die getroffene AUSWAHL fest – welche
  // Spiele zu zweit laufen und welche es aus Mechanikgründen nicht tun.
  it('laesst genau die Spiele zu zweit zu, deren Mechanik das traegt', () => {
    const zuZweit = gamesForGroup(2, true).map((g) => g.id).sort();
    expect(zuZweit).toEqual(
      [
        'busfahrer',
        'chaos-roulette',
        'duell',
        'erste-zeile',
        'kategorien',
        'kings-cup',
        'maexchen',
        'most-likely',
        'never-have-i-ever',
        'schaetzfrage',
        'truth-or-dare',
        'uno',
        'wer-bin-ich',
        'wortbombe',
        'zwei-wahrheiten',
      ]
        // Ausgeblendete Spiele tragen die Mechanik weiter, stehen aber in
        // keiner Auswahl.
        .filter((id) => !getGame(id)!.hidden)
        .sort(),
    );
  });

  it('haelt die fuenf Spiele draussen, die mehr Leute brauchen', () => {
    // Undercover braucht Verdaechtige, Meme-Duell und Lueckenfueller eine
    // Jury, Tabu zwei Teams, und Top Ten waere bei zwei Eintraegen immer
    // "perfekt". Sie stehen bewusst hoeher.
    for (const id of ['undercover', 'meme-battle', 'lueckenfueller', 'tabu', 'top-ten']) {
      expect(getGame(id)!.minPlayers, id).toBeGreaterThanOrEqual(3);
    }
  });

  it('findet Spiele ueber getGame', () => {
    expect(getGame('kings-cup')?.name).toBe('Ring of Fire');
    expect(getGame('gibt-es-nicht')).toBeNull();
  });
});

describe('Alle Spiele: Grundverhalten', () => {
  it('erzeugen einen Startzustand, der die Firebase-Runde ueberlebt', () => {
    for (const g of DEFS) {
      const state = g.createState(players(6));
      const roundTrip = decodeState(encodeState(state));
      expect(roundTrip, g.id).toEqual(state);
    }
  });

  it('ignorieren unbekannte Aktionen, statt zu crashen', () => {
    for (const g of DEFS) {
      const state = g.createState(players(5));
      expect(() => g.reduce(state, act('quatsch'), players(5)), g.id).not.toThrow();
    }
  });

  it('ueberstehen zufaellige Aktionsfolgen ohne Ausnahme', () => {
    const types = ACTION_TYPES;
    for (const g of DEFS) {
      const roster = players(5);
      let state = g.createState(roster);
      for (let i = 0; i < 120; i++) {
        const type = types[i % types.length];
        const by = roster[i % roster.length].id;
        expect(() => {
          state = g.reduce(
            state,
            act(type, by, { text: 'Antwort', target: 'p1', mode: 'wahrheit', heat: 2, answer: 'rot', order: ['p1', 'p0'] }),
            roster,
          );
        }, `${g.id} / ${type}`).not.toThrow();
        expect(state, `${g.id} / ${type}`).toBeTruthy();
      }
    }
  });
});

describe('Wahrheit oder Pflicht', () => {
  const game = getLoadedGame('truth-or-dare')!;

  it('startet mit der Modusauswahl', () => {
    const s = game.createState(players(4)) as CardGameState;
    expect(s.phase).toBe('choose');
    expect(s.order).toHaveLength(4);
  });

  it('zieht nach der Modusauswahl eine passende Karte', () => {
    let s = game.createState(players(4)) as CardGameState;
    s = game.reduce(s, act('pickMode', s.order[s.turnIndex], { mode: 'pflicht' }), players(4));
    expect(s.phase).toBe('card');
    expect(s.drawn).not.toBeNull();
  });

  it('gibt den Zug nach next weiter und zaehlt Runden', () => {
    const roster = players(3);
    let s = game.createState(roster) as CardGameState;
    for (let i = 0; i < 3; i++) {
      const by = s.order[s.turnIndex];
      s = game.reduce(s, act('pickMode', by, { mode: 'wahrheit' }), roster);
      s = game.reduce(s, act('resolve', by, { outcome: 'done' }), roster);
      s = game.reduce(s, act('next'), roster);
    }
    expect(s.turnIndex).toBe(0);
    expect(s.round).toBe(2);
  });

  it('nimmt Spieler auf, die spaeter dazukommen', () => {
    const roster = players(3);
    let s = game.createState(roster) as CardGameState;
    s = game.reduce(s, act('pickMode', s.order[s.turnIndex], { mode: 'wahrheit' }), roster);
    s = game.reduce(s, act('resolve', s.order[s.turnIndex]), roster);
    s = game.reduce(s, act('next'), players(5));
    expect(s.order).toHaveLength(5);
  });

  it('entfernt Spieler, die gegangen sind', () => {
    const roster = players(5);
    let s = game.createState(roster) as CardGameState;
    s = game.reduce(s, act('pickMode', s.order[s.turnIndex], { mode: 'wahrheit' }), roster);
    s = game.reduce(s, act('resolve', s.order[s.turnIndex]), roster);
    s = game.reduce(s, act('next'), players(3));
    expect(s.order).toHaveLength(3);
  });

  it('zaehlt nicht zweimal, wenn zwei Geraete gleichzeitig weiterklicken', () => {
    // Online wendet die Inbox Aktionen nacheinander an. Ohne Phasenpruefung
    // sprang der Zaehler um zwei und eine Karte fiel still aus.
    const roster = players(4);
    let s = game.createState(roster) as CardGameState;
    s = game.reduce(s, act('pickMode', s.order[s.turnIndex], { mode: 'wahrheit' }), roster);
    s = game.reduce(s, act('resolve', s.order[s.turnIndex]), roster);
    const eins = game.reduce(s, act('next', 'p0'), roster);
    const zwei = game.reduce(eins, act('next', 'p1'), roster);
    expect(zwei.turnIndex).toBe(eins.turnIndex);
    expect(zwei.round).toBe(eins.round);
  });

  it('filtert Karten nach Haertegrad', () => {
    let s = game.createState(players(4)) as CardGameState;
    s = game.reduce(s, act('setHeat', 'p0', { heat: 1 }), players(4));
    expect(s.heat).toBe(1);
    expect(s.deck.length).toBeGreaterThan(0);
  });

  it('prüft online bei jeder Kartenaktion Phase und fragenden oder eigenen Zug', () => {
    const roster = players(4);
    roster[3].online = false;
    const choose: CardGameState = {
      order: ['p0', 'p1', 'p2', 'p3'], turnIndex: 0, round: 1, heat: 2, deck: [],
      drawn: null, mode: null, phase: 'choose', outcome: null, winner: null, goal: null,
    };
    const card: CardGameState = {
      ...choose, phase: 'card', mode: 'wahrheit', drawn: { text: 'Erste Karte' }, deck: [{ text: 'Zweite Karte' }],
    };
    for (const action of [act('resolve'), act('resolve', 'p0', { outcome: 'refused' }), act('skip')]) {
      expect(game.reduce(choose, action, roster)).toBe(choose);
      expect(game.reduce(card, { ...action, by: 'p1' }, roster)).toBe(card);
      expect(game.reduce(card, { ...action, by: 'p3' }, roster)).toBe(card);
      for (const by of ['p0', 'p2']) {
        const accepted = game.reduce(card, { ...action, by }, roster);
        expect(accepted).not.toBe(card);
        expect(accepted.phase).toBe(action.type === 'skip' ? 'card' : 'resolved');
      }
    }
    expect(game.reduce(card, act('next', 'p1'), roster)).toBe(card);
    expect(game.reduce(choose, act('pickMode', 'p1', { mode: 'pflicht' }), roster)).toBe(choose);
    expect(game.reduce(card, act('pickMode', 'p0', { mode: 'pflicht' }), roster)).toBe(card);
    expect(game.reduce(card, act('draw', 'p1'), roster)).toBe(card);
  });
});

describe('Ring of Fire', () => {
  const game = getLoadedGame('kings-cup')!;
  const deck = () => Array.from({ length: 52 }, (_, index) => index);

  it('zaehlt Koenige und meldet den vierten', () => {
    const roster = players(4);
    let s = { ...game.createState(roster), deck: deck() };
    let kingsSeen = 0;
    for (let i = 0; i < 60 && kingsSeen < 4; i++) {
      s = game.reduce(s, act('draw', s.order[s.turnIndex]), roster);
      if (s.drawn != null && cardFromIndex(s.drawn).rank === 12) kingsSeen++;
      if (kingsSeen < 4) s = game.reduce(s, act('next'), roster);
    }
    expect(kingsSeen).toBe(4);
    expect(s.finalKing).toBe(true);
    expect(s.kings).toBe(4);
  });

  it('mischt neu, wenn das Deck leer ist', () => {
    // Nur „ohne Ende" zieht ueber den vierten Koenig hinaus weiter. Mit
    // Ziellinie ist dort Schluss, die Karte bleibt liegen und es wird bewusst
    // nicht mehr gezogen - der Test war ohne diese Unterscheidung flakig und
    // fiel genau dann, wenn der vierte Koenig spaet kam.
    const vorher = useApp.getState().gameLength;
    useApp.setState({ gameLength: 'endlos' });
    const roster = players(4);
    let s = { ...game.createState(roster), deck: deck() };
    useApp.setState({ gameLength: vorher });
    expect(s.endless, 'Partie laeuft nicht ohne Ende').toBe(true);
    for (let i = 0; i < 60; i++) {
      s = game.reduce(s, act('draw', s.order[s.turnIndex]), roster);
      s = game.reduce(s, act('next'), roster);
    }
    // NICHT `deck.length`: der Kranz hat fest 52 Plaetze, die
    // Laenge ist konstant und die Zusicherung waere trivial wahr - sie haette
    // den Neumisch-Pfad nicht mehr geprueft, egal was der Reducer tut.
    expect(s.deck.some((c: number | null) => c != null), 'Kranz leer statt neu gemischt').toBe(
      true,
    );
  });

  it('hört mit Ziellinie beim vierten König auf zu ziehen', () => {
    // Gegenstueck zum Test darueber: hier MUSS es stehenbleiben.
    const vorher = useApp.getState().gameLength;
    useApp.setState({ gameLength: 'mittel' });
    const roster = players(4);
    let s = { ...game.createState(roster), deck: deck() };
    useApp.setState({ gameLength: vorher });
    for (let i = 0; i < 60; i++) {
      s = game.reduce(s, act('draw', s.order[s.turnIndex]), roster);
      s = game.reduce(s, act('next'), roster);
    }
    expect(s.over, 'Partie endete nicht am vierten Koenig').toBe(true);
    expect(s.kings).toBe(4);
  });
});

describe('Busfahrer', () => {
  const game = getLoadedGame('busfahrer')!;

  it('durchlaeuft Fragerunde und Pyramide und bestimmt dann den Fahrer', () => {
    const roster = players(3);
    let s = game.createState(roster);
    for (let p = 0; p < 3; p++) {
      for (let q = 0; q < 4; q++) {
        s = game.reduce(s, act('answer', s.order[p], { answer: 'rot' }), roster);
        expect(s.lastResult).not.toBeNull();
        s = game.reduce(s, act('continue'), roster);
      }
    }
    expect(s.phase, 'nach den Fragen kommt die Pyramide').toBe('pyramid');
    for (const id of roster.map((r) => r.id)) {
      expect(s.hands[id], `${id} behaelt seine vier Karten`).toHaveLength(4);
    }
    // Zehn Karten aufdecken, ohne dass jemand ablegt.
    for (let i = 0; i < 10; i++) {
      s = game.reduce(s, act('pyFlip'), roster);
      s = game.reduce(s, act('pyPass'), roster);
    }
    expect(s.phase).toBe('bus');
    expect(s.driverId).toBeTruthy();
    expect(roster.map((r) => r.id)).toContain(s.driverId);
  });

  it('schickt den Fahrer bei Bildkarten zurueck an den Start', () => {
    const roster = players(3);
    let s = game.createState(roster);
    s = { ...s, phase: 'bus', driverId: 'p0', busDeck: [12], busPos: 0, busAttempts: 1 }; // Koenig Pik
    s = game.reduce(s, act('flip'), roster);
    expect(s.busPenalty).toBeGreaterThan(0);
    s = game.reduce(s, act('restartBus'), roster);
    expect(s.busPos).toBe(0);
    expect(s.busAttempts).toBe(2);
  });

  it('beendet die Fahrt nach fuenf harmlosen Karten', () => {
    const roster = players(3);
    let s = game.createState(roster);
    s = { ...s, phase: 'bus', driverId: 'p0', busDeck: [1, 2, 3, 4, 5], busPos: 0 };
    for (let i = 0; i < 5; i++) s = game.reduce(s, act('flip'), roster);
    expect(s.phase).toBe('done');
  });
});

// Meme-Duell: eigene Tests in meme-battle/meme-battle.test.ts.

describe('Top Ten', () => {
  const game = getLoadedGame('top-ten')!;

  beforeEach(() => vi.spyOn(Math, 'random').mockReturnValue(0.999));
  afterEach(() => vi.restoreAllMocks());

  it('vergibt eindeutige Zahlen zwischen 1 und 10', () => {
    const roster = players(8);
    const s = game.createState(roster);
    const nums = roster.map((p) => s.numbers[p.id]);
    expect(new Set(nums).size).toBe(8);
    for (const n of nums) {
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(10);
    }
  });

  it('geht nach allen Online-Antworten ins Vorlesen und erst auf Kapitänsaktion ins Aufdecken', () => {
    const roster = players(4);
    let s = game.createState(roster);
    for (const p of roster) s = game.reduce(s, act('submit', p.id, { text: 'x' }), roster);
    expect(s.phase).toBe('reading');
    const captain = s.order[s.captainIndex];
    const guest = roster.find((p) => p.id !== captain)!;
    expect(game.reduce(s, act('startSorting', guest.id), roster)).toBe(s);
    s = game.reduce(s, act('startSorting', captain), roster);
    expect(s.phase).toBe('revealing');
    expect(s.revealed).toEqual([]);
  });

  it('wechselt den Kapitaen in der naechsten Runde', () => {
    const roster = players(4);
    let s = game.createState(roster);
    const first = s.captainIndex;
    const captain = s.order[first];
    // Bis zur Auflösung spielen – vorher nimmt der Reducer kein 'next' an.
    for (const p of roster) s = game.reduce(s, act('submit', p.id, { text: 'x' }), roster);
    s = game.reduce(s, act('startSorting', captain), roster);
    const sorted: string[] = [...s.order].sort((a, b) => s.numbers[a] - s.numbers[b]);
    for (const id of sorted) s = game.reduce(s, act('reveal', captain, { id }), roster);
    expect(s.phase).toBe('results');
    s = game.reduce(s, act('next'), roster);
    expect(s.captainIndex).toBe((first + 1) % 4);
  });
});

describe('Tabu Rush', () => {
  const game = getLoadedGame('tabu')!;

  it('teilt die Spieler in zwei Teams', () => {
    const s = game.createState(players(6));
    expect(s.teams.A.length + s.teams.B.length).toBe(6);
    expect(Math.abs(s.teams.A.length - s.teams.B.length)).toBeLessThanOrEqual(1);
  });

  it('zaehlt Treffer und schreibt sie dem Team gut', () => {
    const roster = players(4);
    let s = game.createState(roster);
    s = game.reduce(s, act('start'), roster);
    s = game.reduce(s, act('hit'), roster);
    s = game.reduce(s, act('hit'), roster);
    s = game.reduce(s, act('foul'), roster);
    expect(s.hits).toBe(2);
    expect(s.fouls).toBe(1);
    s = game.reduce(s, act('timeUp'), roster);
    expect(s.score.A).toBe(2);
    expect(s.phase).toBe('result');
  });

  it('endet nach sechs Runden', () => {
    const roster = players(4);
    let s = game.createState(roster);
    for (let i = 0; i < 6; i++) {
      s = game.reduce(s, act('start'), roster);
      s = game.reduce(s, act('timeUp'), roster);
      s = game.reduce(s, act('next'), roster);
    }
    expect(s.phase).toBe('final');
  });

  it('setzt eine laufende Runde durch einen zweiten Start nicht zurück', () => {
    const roster = players(4);
    let s = game.reduce(game.createState(roster), act('start'), roster);
    s = game.reduce(s, act('hit'), roster);
    const uhr = s.endsAt;
    const nochmal = game.reduce(s, act('start'), roster);
    expect(nochmal.hits).toBe(1);
    expect(nochmal.endsAt).toBe(uhr);
  });

  it('startet aus der Auswertung heraus keine Runde am anderen Team vorbei', () => {
    const roster = players(4);
    let s = game.reduce(game.createState(roster), act('start'), roster);
    s = game.reduce(s, act('timeUp'), roster);
    expect(s.phase).toBe('result');
    expect(game.reduce(s, act('start'), roster).phase).toBe('result');
  });
});

describe('Wortbombe', () => {
  const game = getLoadedGame('wortbombe')!;

  it('zuendet zwischen 22 und 75 Sekunden', () => {
    const roster = players(4);
    const s = game.reduce(game.createState(roster), act('start'), roster);
    const left = s.explodesAt - Date.now();
    expect(left).toBeGreaterThan(21_000);
    expect(left).toBeLessThan(76_000);
  });

  it('reicht die Bombe reihum weiter', () => {
    const roster = players(4);
    let s = game.reduce(game.createState(roster), act('start'), roster);
    s = game.reduce(s, act('pass'), roster);
    expect(s.holderIndex).toBe(1);
  });

  it('trifft beim Boom genau den Halter', () => {
    const roster = players(4);
    let s = game.reduce(game.createState(roster), act('start'), roster);
    s = game.reduce(s, act('pass'), roster);
    const holder = s.order[s.holderIndex];
    s = game.reduce(s, act('boom'), roster);
    expect(s.phase).toBe('boom');
    expect(s.losses[holder]).toBe(1);
  });

  it('reagiert nicht auf pass, solange die Bombe nicht scharf ist', () => {
    const roster = players(4);
    const s = game.createState(roster);
    expect(game.reduce(s, act('pass'), roster).holderIndex).toBe(0);
  });
});

describe('Wer aus der Runde', () => {
  const game = getLoadedGame('most-likely')!;

  it('deckt erst auf, wenn alle gewählt haben', () => {
    const roster = players(4);
    let s = game.createState(roster);
    s = game.reduce(s, act('vote', 'p0', { target: 'p1' }), roster);
    s = game.reduce(s, act('vote', 'p1', { target: 'p1' }), roster);
    expect(s.phase).toBe('vote');
    s = game.reduce(s, act('vote', 'p2', { target: 'p3' }), roster);
    s = game.reduce(s, act('vote', 'p3', { target: 'p1' }), roster);
    expect(s.phase).toBe('result');
    expect(Object.keys(s.votes)).toHaveLength(4);
  });

  it('zieht für die nächste Runde eine neue Frage', () => {
    const roster = players(4);
    let s = game.createState(roster);
    // Erst abstimmen, dann weiter – 'next' aus der Abstimmung heraus lehnt
    // der Reducer ab, sonst zaehlen zwei gleichzeitige Taps zwei Runden.
    for (const p of roster) s = game.reduce(s, act('vote', p.id, { target: 'p0' }), roster);
    expect(s.phase).toBe('result');
    const next = game.reduce(s, act('next'), roster);
    expect(next.votes).toEqual({});
    expect(next.round).toBe(2);
  });
});

describe('Undercover', () => {
  const game = getLoadedGame('undercover')!;

  it('gibt genau einer Person das abweichende Wort', () => {
    const roster = players(6);
    const s = game.createState(roster);
    expect(s.undercoverIds).toHaveLength(1);
    expect(roster.map((p) => p.id)).toContain(s.undercoverIds[0]);
    expect(s.hint).not.toBe(s.word);
  });

  it('startet die Beschreibungsrunde, wenn alle ihr Wort gesehen haben', () => {
    const roster = players(4);
    let s = game.createState(roster);
    for (const p of roster) s = game.reduce(s, act('seen', p.id), roster);
    expect(s.phase).toBe('describe');
  });

  it('gibt dem enttarnten Undercover einen letzten Rateversuch', () => {
    // Frueher war mit dem Rauswurf sofort Schluss. Trifft er jetzt das Wort
    // der Gruppe, dreht die Runde noch – der Moment, den das Vorbild hat.
    const roster = players(5);
    let s = game.createState(roster);
    for (const p of roster) s = game.reduce(s, act('seen', p.id, { who: p.id }), roster);
    s = { ...s, phase: 'vote' };
    for (const p of roster) s = game.reduce(s, act('vote', p.id, { target: s.undercoverIds[0] }), roster);
    expect(s.phase).toBe('guess');
    expect(s.eliminated).toContain(s.undercoverIds[0]);
    expect(s.guessOptions).toContain(s.word);

    const daneben = s.guessOptions.find((w: string) => w !== s.word)!;
    s = game.reduce(s, act('guess', s.undercoverIds[0], { word: daneben }), roster);
    expect(s.phase).toBe('over');
    expect(s.winner).toBe('gruppe');
  });

  it('lässt Undercover gewinnen, wenn nur noch zwei übrig sind', () => {
    const roster = players(3);
    let s = game.createState(roster);
    const innocent = roster.find((p) => p.id !== s.undercoverIds[0])!;
    for (const p of roster) s = game.reduce(s, act('seen', p.id), roster);
    s = { ...s, phase: 'vote' };
    for (const p of roster) s = game.reduce(s, act('vote', p.id, { target: innocent.id }), roster);
    expect(s.winner).toBe('undercover');
  });
});

describe('Schätzfrage', () => {
  const game = getLoadedGame('schaetzfrage')!;

  it('nimmt auch die Null als Schätzung an', () => {
    const roster = players(3);
    let s = game.createState(roster);
    s = game.reduce(s, act('guess', 'p0', { value: 0 }), roster);
    expect(s.guesses.p0).toBe(0);
  });

  it('löst erst auf, wenn alle geschätzt haben', () => {
    const roster = players(3);
    let s = game.createState(roster);
    s = game.reduce(s, act('guess', 'p0', { value: 10 }), roster);
    s = game.reduce(s, act('guess', 'p1', { value: 20 }), roster);
    expect(s.phase).toBe('guess');
    s = game.reduce(s, act('guess', 'p2', { value: 30 }), roster);
    expect(s.phase).toBe('result');
  });

  it('ignoriert unsinnige Eingaben', () => {
    const roster = players(3);
    const s = game.createState(roster);
    expect(game.reduce(s, act('guess', 'p0', { value: 'viele' }), roster).guesses).toEqual({});
  });
});

describe('Zwei Wahrheiten, eine Lüge', () => {
  const game = getLoadedGame('zwei-wahrheiten')!;

  it('geht nach den Aussagen erst ins Verhör, nicht sofort ins Raten', () => {
    // Die Luege wird nicht mehr beim Schreiben markiert, sondern erst nach dem
    // Raten vom Autor aufgedeckt. Dadurch muss die App nie ein Geheimnis vor
    // der Runde verbergen – und das Spiel laeuft auf einem Handy.
    const roster = players(3);
    let s = game.createState(roster);
    const author = s.order[0];
    s = game.reduce(s, act('submit', author, { statements: ['wahr A', 'LUEGE', 'wahr B'] }), roster);
    // Zuerst legt sich der Autor unter vier Augen fest – erst danach das
    // Verhoer. Ohne diese Festlegung koennte er die Luege spaeter an die
    // Tipps anpassen und nie verlieren.
    expect(s.phase).toBe('commit');
    s = game.reduce(s, act('markLie', author, { index: 1 }), roster);
    expect(s.phase).toBe('interrogate');
    expect(s.statements).toHaveLength(3);
    for (let i = 0; i < roster.length - 1; i++) {
      s = game.reduce(s, act('nextQuestion', roster[i].id), roster);
    }
    expect(s.phase).toBe('guess');
  });

  it('nimmt keine unvollständigen Aussagen an', () => {
    const roster = players(3);
    const s = game.createState(roster);
    const out = game.reduce(s, act('submit', s.order[0], { statements: ['a', '', 'c'], lie: 0 }), roster);
    expect(out.phase).toBe('write');
  });

  it('lässt den Autor nicht mitraten', () => {
    const roster = players(3);
    let s = game.createState(roster);
    const author = s.order[0];
    s = game.reduce(s, act('submit', author, { statements: ['a', 'b', 'c'], lie: 0 }), roster);
    s = game.reduce(s, act('guess', author, { index: 1 }), roster);
    expect(s.guesses[author]).toBeUndefined();
  });
});

describe('Mäxchen', () => {
  const game = getLoadedGame('maexchen')!;

  /** Bis zum Aufdecken: würfeln, weitergeben, aufdecken. */
  function aufgedeckt(roster: ReturnType<typeof players>) {
    let s = game.createState(roster);
    s = game.reduce(s, act('roll', s.order[0]), roster);
    s = game.reduce(s, act('pass', s.order[0]), roster);
    return game.reduce(s, act('doubt', s.order[1]), roster);
  }

  it('bestraft nach „Gelogen" den Ansager', () => {
    const roster = players(3);
    const s = game.reduce(aufgedeckt(roster), act('judge', 'p0', { lied: true }), roster);
    expect(s.reveal?.loserId).toBe(s.order[0]);
  });

  it('bestraft nach „Stimmt" den Zweifler', () => {
    const roster = players(3);
    const s = game.reduce(aufgedeckt(roster), act('judge', 'p0', { lied: false }), roster);
    expect(s.reveal?.loserId).toBe(s.order[1]);
  });
});

describe('Reaktions-Duell', () => {
  const game = getLoadedGame('duell')!;

  it('wertet einen Fehlstart sofort als Niederlage', () => {
    const roster = players(4);
    let s = game.createState(roster);
    s = game.reduce(s, act('arm'), roster);
    s = game.reduce(s, act('tap', 'p0', { side: 0 }), roster);
    expect(s.falseStart).toBe(true);
    expect(s.loser).toBe(s.order[0]);
  });

  it('kürt beim ersten Tippen nach dem Signal einen Sieger', () => {
    const roster = players(4);
    let s = game.createState(roster);
    s = game.reduce(s, act('arm'), roster);
    s = game.reduce(s, act('go'), roster);
    // Wer antritt, sagt der Spielplan – frueher waren es immer die Nachbarn
    // in `order`, weshalb bei 8 Personen jemand nie drankam.
    const [links, rechts] = pairFor(s.order, s.pairIndex);
    s = game.reduce(s, act('tap', 'p1', { side: 1 }), roster);
    expect(s.phase).toBe('result');
    expect(s.winner).toBe(rechts);
    expect(s.loser).toBe(links);
  });
});

describe('Kartenspiele mit eigenen Karten', () => {
  it('legen den Stapel als Inhalt ab, nicht als Index', () => {
    const game = getLoadedGame('truth-or-dare')!;
    const s = game.createState(players(4));
    expect(Array.isArray(s.deck)).toBe(true);
    expect(typeof s.deck[0].text).toBe('string');
  });

  it('erlauben eigene Karten dort, wo es Sinn ergibt', () => {
    for (const id of ['truth-or-dare', 'never-have-i-ever', 'chaos-roulette', 'kategorien']) {
      expect(getGame(id)?.allowCustomCards, id).toBe(true);
    }
  });
});


describe('Kartenspiele ohne Zugreihenfolge', () => {
  it('legen die erste Karte sofort auf den Tisch', () => {
    for (const id of ['never-have-i-ever', 'kategorien']) {
      const s = getLoadedGame(id)!.createState(players(4));
      expect(s.phase, id).toBe('card');
      expect(s.drawn, id).not.toBeNull();
      expect(typeof s.drawn.text, id).toBe('string');
    }
  });

  it('tauschen die liegende Karte, wenn der Härtegrad wechselt', () => {
    const game = getLoadedGame('never-have-i-ever')!;
    const s = game.createState(players(4));
    const next = game.reduce(s, act('setHeat', 'p0', { heat: 1 }), players(4));
    expect(next.heat).toBe(1);
    expect(next.drawn.heat ?? 1).toBeLessThanOrEqual(1);
  });

  it('lassen eine aufgelöste Karte stehen, an der eine Ansage hängt', () => {
    const game = getLoadedGame('never-have-i-ever')!;
    const s = game.createState(players(4));
    const resolved = game.reduce(s, act('resolve', 'p0', {}), players(4));
    const next = game.reduce(resolved, act('setHeat', 'p0', { heat: 1 }), players(4));
    expect(next.drawn).toEqual(resolved.drawn);
    expect(next.heat).toBe(1);
  });
});

describe('Spicy-Modus', () => {
  const SPICY_GAMES = ['truth-or-dare', 'never-have-i-ever', 'chaos-roulette', 'kategorien'];

  afterEach(() => {
    useApp.setState({ spicy: {} });
  });

  it('ist genau bei den Spielen verfügbar, die dafür Inhalte haben', () => {
    for (const id of SPICY_GAMES) expect(getGame(id)?.allowSpicy, id).toBe(true);
    for (const id of ['kings-cup', 'busfahrer', 'duell', 'maexchen', 'tabu']) {
      expect(getGame(id)?.allowSpicy, id).toBeFalsy();
    }
  });

  it('lässt Spicy-Karten standardmäßig aus dem Stapel', () => {
    for (const id of SPICY_GAMES) {
      const game = getLoadedGame(id)!;
      const s = game.createState(players(4));
      const deck = [...s.deck, s.drawn].filter(Boolean);
      expect(deck.some((c: { spicy?: boolean }) => c.spicy), id).toBe(false);
    }
  });

  it('mischt sie ein, sobald der Schalter an ist – auf jeder Härtestufe', () => {
    // Alle Spicy-Karten tragen heat 3. Haengt Spicy am Haertefilter, sieht
    // niemand sie auf der Start-Haerte, und der Schalter tut sichtbar nichts.
    for (const id of SPICY_GAMES) {
      const game = getLoadedGame(id)!;
      useApp.setState({ spicy: { [id]: true } });
      for (const heat of [1, 2, 3]) {
        const s = game.createState(players(4));
        const withHeat = game.reduce(s, act('setHeat', 'p0', { heat }), players(4));
        const deck = [...withHeat.deck, withHeat.drawn].filter(Boolean);
        expect(deck.some((c: { spicy?: boolean }) => c.spicy), `${id} @ ${heat}`).toBe(true);
      }
      useApp.setState({ spicy: {} });
    }
  });

  it('gilt auch für Spiele mit eigenen Prompt-Listen', () => {
    for (const id of ['most-likely', 'meme-battle', 'top-ten']) {
      expect(getGame(id)?.allowSpicy, id).toBe(true);
      const game = getLoadedGame(id)!;
      // Das Meme-Duell mischt Vorlagen UND Themen – spicy sind nur die Themen.
      const stapel = (s: { deck: unknown[]; topicDeck?: unknown[] }) => s.topicDeck ?? s.deck;
      const plain = game.createState(players(4));
      useApp.setState({ spicy: { [id]: true } });
      const withSpicy = game.createState(players(4));
      // Mit Spicy stehen mehr Karten im Stapel als ohne.
      expect(stapel(withSpicy).length, id).toBeGreaterThan(stapel(plain).length);
      useApp.setState({ spicy: {} });
    }
  });
});
