/**
 * Die Pegellatte: das E-Muster, das an jedem deutschen Fluss im Wasser steht.
 * Zehn Felder zu zehn Einheiten, abwechselnd links und rechts.
 */
export function Staff({ numbers = true }: { numbers?: boolean }) {
  return (
    <div className="staff" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => 9 - i).map((ten) => (
        <div key={ten} className="staff__ten">
          <svg viewBox="0 0 30 100" preserveAspectRatio="none">
            <path d="M0 50h7v-50h-7zM7 0h13v10h-13zM7 20h13v10h-13zM7 40h13v10h-13zM17 60h13v10h-13zM17 80h13v10h-13z" />
          </svg>
          {numbers && <span>{(ten + 1) * 10}</span>}
        </div>
      ))}
    </div>
  );
}
