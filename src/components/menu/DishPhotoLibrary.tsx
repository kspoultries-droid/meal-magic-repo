import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ImageIcon, Check } from "lucide-react";
import { tr } from "@/lib/i18n/tr";
import { suggestDishPhotos } from "@/lib/dishPhotoLibrary";

type Props = { dishName: string; value: string; onPick: (url: string) => void; disabled?: boolean };

/** One-tap professional sample photo; the owner can still upload the restaurant's own photo. */
export default function DishPhotoLibrary({ dishName, value, onPick, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const photos = suggestDishPhotos(dishName);
  return (
    <>
      <Button type="button" variant="outline" size="sm" className="w-full" disabled={disabled} onClick={() => setOpen(true)}>
        <ImageIcon className="me-2 size-4" />{tr("Choose from photo library", "فوٹو لائبریری سے منتخب کریں")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>{tr("Dish photo library", "ڈش فوٹو لائبریری")}</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">{tr("Sample photos for presentation. Upload your own photo for the exact dish.", "یہ نمونے کی تصاویر ہیں؛ اصل ڈش کے لیے اپنی تصویر بھی لگا سکتے ہیں۔")}</p>
          <div className="grid grid-cols-3 gap-2">
            {photos.map((p) => (
              <button key={p.id} type="button" aria-label={tr(p.en, p.ur)} onClick={() => { onPick(p.url); setOpen(false); }}
                className={`relative overflow-hidden rounded-lg border-2 text-start ${value === p.url ? "border-primary" : "border-transparent"}`}>
                <img src={p.url} alt={tr(p.en, p.ur)} loading="lazy" className="aspect-square w-full object-cover" />
                <span className="block truncate bg-background px-1 py-0.5 text-[11px]">{tr(p.en, p.ur)}</span>
                {value === p.url && <Check className="absolute end-1 top-1 size-5 rounded-full bg-primary p-0.5 text-primary-foreground" />}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
