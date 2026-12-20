import { ClothDrawing } from '../ui/Brand.tsx'

export const EXAMPLES = [
  '15 Ocak 09.00’daki final sınavıma geri sayım koy',
  'Bugün yapacaklarım: rapor, market, spor',
  '25 dakikalık bir pomodoro sayacı ekle',
  'Okuduğum kitap için 320 sayfalık ilerleme kutusu aç',
]

export function EmptyCanvas({ onPick }: { onPick: (text: string) => void }) {
  return (
    <section className="empty" aria-labelledby="empty-title">
      <ClothDrawing />
      <div>
        <h2 id="empty-title">Burası bomboş, <em>bilerek.</em></h2>
        <p>Neye ihtiyacın olduğunu aşağıya yaz. Önce sana göstereceğim, onaylarsan buraya sereceğim.</p>
        <ul aria-label="Örnek istekler">
          {EXAMPLES.map((text) => (
            <li key={text}><button type="button" onClick={() => onPick(text)}>{text}</button></li>
          ))}
        </ul>
      </div>
    </section>
  )
}
