import { useQuery } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useAction, useBackend, useList } from '@/lib/data'
import { friendlyError } from '@/lib/errors'
import { billName, capital } from '@/lib/format'
import type { BillImage, Purchase } from '@/lib/types'
import { useConfirm, useToast } from './feedback'
import { Button, Dialog, ErrorBox } from './ui'

export function BillPhotos({ purchase, onClose }: { purchase: Purchase; onClose: () => void }) {
  const backend = useBackend()
  const confirm = useConfirm()
  const toast = useToast()
  const { busy, run } = useAction()
  const images = useList<BillImage>('bill_images', { filters: [{ col: 'purchase_id', op: 'eq', value: purchase.id }], order: [['created_at', 'asc']] })
  const [open, setOpen] = useState(true)
  const close = () => { setOpen(false); setTimeout(onClose, 200) } // after the closing movement
  const paths = images.data?.map((i) => i.storage_path) ?? []
  const urls = useQuery({ queryKey: ['urls', paths], queryFn: () => backend.imageUrls(paths), enabled: paths.length > 0, staleTime: 30 * 60_000 })
  const error = images.error ?? urls.error

  const remove = async (img: BillImage) => {
    if (!(await confirm({ title: 'Delete this photo?', body: 'The bill itself is kept. A deleted photo cannot be brought back.', confirm: 'Delete photo' }))) return
    const failed = await run(async () => { await backend.remove('bill_images', img.id); await backend.removeImages([img.storage_path]) }, 'Photo deleted')
    if (failed) toast(failed)
  }
  return (
    <Dialog open={open} onClose={close} title={capital(billName(purchase))} description={purchase.agency_name}>
      {error ? <ErrorBox onRetry={() => { void images.refetch(); void urls.refetch() }}>{friendlyError(error)}</ErrorBox>
        : images.isPending || (paths.length > 0 && urls.isPending) ? <div role="status" aria-label="Loading photos" className="skeleton h-64" />
        : (
          <div className="space-y-6">
            {images.data!.map((img, i) => (
              <div key={img.id}>
                <a href={urls.data?.[i]} target="_blank" rel="noreferrer"><img src={urls.data?.[i]} alt={`Photo ${i + 1} of ${billName(purchase)}`} width={600} height={800} className="w-full rounded-input" /></a>
                <Button className="mt-2" disabled={busy} onClick={() => void remove(img)}><Trash2 size={18} aria-hidden />Delete photo</Button>
              </div>
            ))}
            {!images.data!.length && <p className="text-ink-2">No photos for this bill. Use Edit on the bill to add one.</p>}
          </div>
        )}
    </Dialog>
  )
}
