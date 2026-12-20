import { ArrowUpRight } from 'lucide-react'
import { isSafeUrl } from '../../shared/widgets.ts'
import type { WidgetProps } from './WidgetBody.tsx'

export function Link({ config }: WidgetProps<'link'>) {
  // Şema zaten denetliyor; href'e yazmadan önce bir kez daha bakılır.
  if (!isSafeUrl(config.url)) return <p className="quiet">Bu adres güvenli görünmüyor, açılamaz.</p>
  const host = new URL(config.url).hostname.replace(/^www\./, '')
  return (
    <a className="link" href={config.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={`${config.title}, ${host} (yeni sekmede açılır)`}>
      <span className="link-host">{host}<ArrowUpRight size={18} aria-hidden="true" /></span>
      <span className="link-about">{config.description || config.url}</span>
    </a>
  )
}
