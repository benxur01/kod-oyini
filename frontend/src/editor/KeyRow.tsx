const KEYS = [[':', 'Ikki nuqta'], ['(', 'Ochuvchi qavs'], [')', 'Yopuvchi qavs'], ['=', 'Teng'], ['"', "Qo'shtirnoq"]] as const;

/** Telefon klaviaturasida ikki-uch bosishda topiladigan belgilar. */
export function KeyRow({ onKey }: { onKey(text: string): void }) {
  return (
    <div className="keyrow" role="group" aria-label="Belgilar qatori">
      {KEYS.map(([text, name]) => (
        // mousedown to'xtatilmasa fokus tugmaga o'tadi va telefon klaviaturasi yopilib qoladi
        <button key={text} type="button" className="key" aria-label={name}
          onMouseDown={event => event.preventDefault()} onClick={() => onKey(text)}>{text}</button>
      ))}
    </div>
  );
}
